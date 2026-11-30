
"use strict";

(() => {
  const API = {
    nbp: "https://api.nbp.pl/api",
    coingecko: "https://api.coingecko.com/api/v3",
    worldbank: "https://api.worldbank.org/v2"
  };

  const CURRENCIES = [
    "PLN", "USD", "EUR", "GBP", "CHF", "JPY",
    "CAD", "AUD", "CZK", "SEK", "NOK", "DKK",
    "HUF", "RON", "BGN", "TRY", "CNY", "INR"
  ];

  const COUNTRIES = [
    { code: "PL", name: "Poland", currency: "PLN" },
    { code: "US", name: "United States", currency: "USD" },
    { code: "GB", name: "United Kingdom", currency: "GBP" },
    { code: "DE", name: "Germany", currency: "EUR" },
    { code: "FR", name: "France", currency: "EUR" },
    { code: "CH", name: "Switzerland", currency: "CHF" },
    { code: "JP", name: "Japan", currency: "JPY" },
    { code: "CN", name: "China", currency: "CNY" },
    { code: "CA", name: "Canada", currency: "CAD" },
    { code: "AU", name: "Australia", currency: "AUD" },
    { code: "IN", name: "India", currency: "INR" },
    { code: "BR", name: "Brazil", currency: "BRL" },
    { code: "RU", name: "Russia", currency: "RUB" },
    { code: "IT", name: "Italy", currency: "EUR" },
    { code: "ES", name: "Spain", currency: "EUR" }
  ];

  const cache = {
    fx: null,
    gold: null,
    bitcoin: null,
    history: new Map(),
    economy: new Map()
  };

  const CACHE_TIME = {
    fx: 15 * 60 * 1000,
    gold: 15 * 60 * 1000,
    bitcoin: 60 * 1000,
    history: 5 * 60 * 1000,
    economy: 6 * 60 * 60 * 1000
  };

  async function fetchJSON(url, timeout = 15000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        method: "GET",
        signal: controller.signal,
        headers: { Accept: "application/json" },
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function cacheValid(entry, duration) {
    return entry && Date.now() - entry.time < duration;
  }

  function saveCache(key, value) {
    cache[key] = { time: Date.now(), value };
    return value;
  }

  function saveMapCache(map, key, value) {
    map.set(key, { time: Date.now(), value });
    return value;
  }

  async function getFx(force = false) {
    if (!force && cacheValid(cache.fx, CACHE_TIME.fx)) {
      return cache.fx.value;
    }

    const urls = [
      `${API.nbp}/exchangerates/tables/A/?format=json`,
      `${API.nbp}/exchangerates/tables/B/?format=json`
    ];

    const results = await Promise.allSettled(
      urls.map(url => fetchJSON(url))
    );

    const rates = { PLN: 1 };
    const dates = [];

    for (const result of results) {
      if (result.status !== "fulfilled" || !Array.isArray(result.value)) {
        continue;
      }

      for (const table of result.value) {
        if (table.effectiveDate) dates.push(table.effectiveDate);

        for (const rate of table.rates || []) {
          const code = String(rate.code || "").toUpperCase();
          const value = Number(rate.mid);

          if (code && Number.isFinite(value) && value > 0) {
            rates[code] = value;
          }
        }
      }
    }

    if (Object.keys(rates).length <= 1) {
      throw new Error("NBP currency rates are currently unavailable");
    }

    return saveCache("fx", {
      rates,
      date: dates.sort().at(-1) || null,
      source: "Narodowy Bank Polski",
      updatedAt: Date.now()
    });
  }

  async function getGold(force = false) {
    if (!force && cacheValid(cache.gold, CACHE_TIME.gold)) {
      return cache.gold.value;
    }

    const data = await fetchJSON(
      `${API.nbp}/cenyzlota/last/1/?format=json`
    );

    if (!Array.isArray(data) || !data.length) {
      throw new Error("Gold price is unavailable");
    }

    const latest = data[data.length - 1];
    const price = Number(latest.cena);

    if (!Number.isFinite(price)) {
      throw new Error("Invalid gold price received");
    }

    return saveCache("gold", {
      plnPerGram: price,
      date: latest.data || null,
      source: "Narodowy Bank Polski",
      updatedAt: Date.now()
    });
  }

  async function getGoldHistory(count = 30) {
    const safeCount = Math.max(2, Math.min(93, Number(count) || 30));
    const data = await fetchJSON(
      `${API.nbp}/cenyzlota/last/${safeCount}/?format=json`
    );

    if (!Array.isArray(data)) {
      throw new Error("Gold history is unavailable");
    }

    return data.map(item => ({
      time: new Date(`${item.data}T12:00:00`).getTime(),
      price: Number(item.cena)
    })).filter(item =>
      Number.isFinite(item.time) &&
      Number.isFinite(item.price)
    );
  }

  async function getBitcoin(force = false) {
    if (!force && cacheValid(cache.bitcoin, CACHE_TIME.bitcoin)) {
      return cache.bitcoin.value;
    }

    const url =
      `${API.coingecko}/simple/price` +
      "?ids=bitcoin&vs_currencies=usd,pln,eur" +
      "&include_24hr_change=true" +
      "&include_market_cap=true" +
      "&include_24hr_vol=true";

    const data = await fetchJSON(url);
    const btc = data.bitcoin;

    if (!btc || !Number.isFinite(Number(btc.usd))) {
      throw new Error("Bitcoin price is unavailable");
    }

    return saveCache("bitcoin", {
      usd: Number(btc.usd),
      pln: Number(btc.pln),
      eur: Number(btc.eur),
      change24h: Number(btc.usd_24h_change),
      marketCap: Number(btc.usd_market_cap),
      volume24h: Number(btc.usd_24h_vol),
      source: "CoinGecko",
      updatedAt: Date.now()
    });
  }

  async function getBitcoinHistory(days = 30, force = false) {
    const range = String(days);
    const apiDays = range === "1h" ? "1" : range === "max" ? "365" : range;

    if (!/^\d+$/.test(apiDays)) {
      throw new Error("Unsupported Bitcoin history period");
    }

    const key = range;
    const cached = cache.history.get(key);

    if (!force && cacheValid(cached, CACHE_TIME.history)) {
      return cached.value;
    }

    const url =
      `${API.coingecko}/coins/bitcoin/market_chart` +
      `?vs_currency=usd&days=${encodeURIComponent(apiDays)}`;

    const data = await fetchJSON(url);

    if (!Array.isArray(data.prices)) {
      throw new Error("Bitcoin history data is unavailable");
    }

    let points = data.prices.map(([time, price]) => ({
      time: Number(time),
      price: Number(price)
    })).filter(point =>
      Number.isFinite(point.time) &&
      Number.isFinite(point.price)
    );

    if (range === "1h") {
      const cutoff = Date.now() - 60 * 60 * 1000;
      points = points.filter(point => point.time >= cutoff);
    }

    if (!points.length) {
      throw new Error("No Bitcoin history points received");
    }

    return saveMapCache(cache.history, key, points);
  }

  async function getEconomy(countryCode = "PL", force = false) {
    const code = String(countryCode || "PL").toUpperCase();
    const cached = cache.economy.get(code);

    if (!force && cacheValid(cached, CACHE_TIME.economy)) {
      return cached.value;
    }

    const indicators = {
      gdp: "NY.GDP.MKTP.KD.ZG",
      inflation: "FP.CPI.TOTL.ZG",
      unemployment: "SL.UEM.TOTL.ZS"
    };

    const entries = await Promise.all(
      Object.entries(indicators).map(async ([name, indicator]) => {
        const url =
          `${API.worldbank}/country/${code}/indicator/${indicator}` +
          "?format=json&per_page=15";

        try {
          const response = await fetchJSON(url);
          const rows = Array.isArray(response) ? response[1] : null;
          const latest = Array.isArray(rows)
            ? rows.find(row => row.value !== null && Number.isFinite(Number(row.value)))
            : null;

          return [name, latest ? {
            value: Number(latest.value),
            year: latest.date
          } : null];
        } catch {
          return [name, null];
        }
      })
    );

    const result = {
      country: code,
      gdp: null,
      inflation: null,
      unemployment: null,
      source: "World Bank",
      updatedAt: Date.now()
    };

    for (const [key, value] of entries) {
      result[key] = value;
    }

    if (!result.gdp && !result.inflation && !result.unemployment) {
      throw new Error(`Economic data for ${code} are unavailable`);
    }

    return saveMapCache(cache.economy, code, result);
  }

  function convert(amount, from, to, fx) {
    const value = Number(amount);
    const source = String(from || "").toUpperCase();
    const target = String(to || "").toUpperCase();
    const rates = fx && fx.rates;

    if (!Number.isFinite(value) || !rates) {
      throw new Error("Invalid conversion input");
    }

    if (!rates[source] || !rates[target]) {
      throw new Error(`Exchange rate unavailable: ${source}/${target}`);
    }

    return value * rates[source] / rates[target];
  }

  function format(value, currency = "USD", digits = 2) {
    const number = Number(value);

    if (!Number.isFinite(number)) return "—";

    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
      }).format(number);
    } catch {
      return `${number.toFixed(digits)} ${currency}`;
    }
  }

  function formatNumber(value, digits = 2) {
    const number = Number(value);
    if (!Number.isFinite(number)) return "—";

    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(number);
  }

  window.ArchiveData = Object.freeze({
    currencies: CURRENCIES,
    countries: COUNTRIES,
    getFx,
    getGold,
    getGoldHistory,
    getBitcoin,
    getBitcoinHistory,
    getEconomy,
    convert,
    format,
    formatNumber
  });
})();
