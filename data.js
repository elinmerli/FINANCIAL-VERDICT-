
"use strict";

(() => {
  const BASE = {
    fx: "https://api.frankfurter.dev/v1",
    crypto: "https://api.coinpaprika.com/v1",
    nbp: "https://api.nbp.pl/api",
    wb: "https://api.worldbank.org/v2"
  };

  const memoryCache = new Map();

  async function getJSON(url, timeout = 18000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        cache: "no-store",
        headers: { Accept: "application/json" }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("The data provider timed out.");
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function cached(key, url, lifetime) {
    const old = memoryCache.get(key);
    if (old && Date.now() - old.time < lifetime) return old.value;

    const value = await getJSON(url);
    memoryCache.set(key, { value, time: Date.now() });
    return value;
  }

  const numeric = value => {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };

  async function getCurrencies() {
    const result = await cached(
      "currency-list",
      `${BASE.fx}/currencies`,
      86400000
    );
    if (!result || typeof result !== "object") {
      throw new Error("Currency directory is unavailable.");
    }
    return result;
  }

  async function getRates(base = "USD") {
    const code = String(base).toUpperCase();
    const result = await cached(
      `rates-${code}`,
      `${BASE.fx}/latest?base=${encodeURIComponent(code)}`,
      3600000
    );

    if (!result?.rates || !result.date) {
      throw new Error("Exchange-rate data is incomplete.");
    }

    return {
      base: result.base,
      date: result.date,
      rates: { ...result.rates, [result.base]: 1 },
      source: "Frankfurter"
    };
  }

  function convert(amount, from, to, rates) {
    const value = numeric(amount);
    const a = String(from).toUpperCase();
    const b = String(to).toUpperCase();

    if (value === null || value < 0) {
      throw new Error("Enter a valid amount.");
    }
    if (!rates || !Number.isFinite(rates[a]) || !Number.isFinite(rates[b])) {
      throw new Error("The selected exchange rate is unavailable.");
    }

    return value / rates[a] * rates[b];
  }

  async function getBitcoin() {
    const data = await getJSON(`${BASE.crypto}/tickers/btc-bitcoin`);
    const usd = data?.quotes?.USD;

    if (!usd || numeric(usd.price) === null) {
      throw new Error("Bitcoin quote is unavailable.");
    }

    return {
      price: numeric(usd.price),
      change24h: numeric(usd.percent_change_24h),
      marketCap: numeric(usd.market_cap),
      volume24h: numeric(usd.volume_24h),
      updated: data.last_updated || null,
      source: "CoinPaprika"
    };
  }

  async function getBitcoinHistory(days = 365) {
    const permitted = [7, 30, 90, 365];
    const period = permitted.includes(Number(days)) ? Number(days) : 365;

    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - period);

    const startString = start.toISOString().slice(0, 10);
    const endString = end.toISOString().slice(0, 10);
    const url =
      `${BASE.crypto}/tickers/btc-bitcoin/historical` +
      `?start=${startString}&interval=1d& quote=USD`;

    const data = await cached(
      `btc-history-${period}`,
      url.replace("& quote=USD", ""),
      600000
    );

    if (!Array.isArray(data)) {
      throw new Error("Bitcoin historical observations are unavailable.");
    }

    return data.map(item => ({
      date: item.timestamp,
      price: numeric(item.price)
    })).filter(item => item.date && item.price !== null)
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .filter(item => new Date(item.date) <= end);
  }

  async function getGoldLatest() {
    const data = await cached(
      "nbp-gold-latest",
      `${BASE.nbp}/cenyzlota/?format=json`,
      3600000
    );

    if (!Array.isArray(data) || !data[0]) {
      throw new Error("NBP gold quote is unavailable.");
    }

    return {
      pricePLNPerGram: numeric(data[0].cena),
      date: data[0].data,
      source: "Narodowy Bank Polski"
    };
  }

  async function getGoldHistory(days = 90) {
    const count = Math.max(1, Math.min(365, Number(days) || 90));
    const data = await cached(
      `nbp-gold-${count}`,
      `${BASE.nbp}/cenyzlota/last/${count}/?format=json`,
      3600000
    );

    if (!Array.isArray(data)) {
      throw new Error("NBP gold history is unavailable.");
    }

    return data.map(item => ({
      date: item.data,
      price: numeric(item.cena)
    })).filter(item => item.date && item.price !== null);
  }

  const indicators = {
    inflation: { code: "FP.CPI.TOTL.ZG", label: "Inflation", unit: "%" },
    gdp: { code: "NY.GDP.MKTP.KD.ZG", label: "GDP growth", unit: "%" },
    unemployment: { code: "SL.UEM.TOTL.ZS", label: "Unemployment", unit: "%" },
    gdppc: { code: "NY.GDP.PCAP.CD", label: "GDP per capita", unit: "USD" }
  };

  async function getIndicator(country, key) {
    const definition = indicators[key];
    if (!definition) throw new Error("Unknown World Bank indicator.");

    const code = String(country).toUpperCase();
    const url =
      `${BASE.wb}/country/${encodeURIComponent(code)}` +
      `/indicator/${definition.code}?format=json&per_page=20`;

    const data = await cached(
      `wb-${code}-${key}`,
      url,
      86400000
    );

    const rows = Array.isArray(data?.[1]) ? data[1] : [];
    const row = rows.find(item => item.value !== null);

    return {
      key,
      label: definition.label,
      value: row ? numeric(row.value) : null,
      year: row?.date || null,
      unit: definition.unit
    };
  }

  async function getCountryEconomy(country) {
    const keys = Object.keys(indicators);
    const values = await Promise.all(keys.map(async key => {
      try {
        return await getIndicator(country, key);
      } catch (error) {
        return {
          key,
          label: indicators[key].label,
          value: null,
          year: null,
          unit: indicators[key].unit,
          error: error.message
        };
      }
    }));

    return {
      country: String(country).toUpperCase(),
      indicators: Object.fromEntries(values.map(item => [item.key, item])),
      source: "World Bank Open Data"
    };
  }

  async function getExchanges() {
    const data = await cached(
      "crypto-exchanges",
      `${BASE.crypto}/exchanges`,
      3600000
    );

    if (!Array.isArray(data)) {
      throw new Error("Exchange directory is unavailable.");
    }

    return data.map(item => ({
      id: item.id,
      name: item.name || "Unnamed exchange",
      website: item.website || null,
      volume: numeric(item.adjusted_volume_24h_usd)
    }));
  }

  window.ArchiveData = Object.freeze({
    getCurrencies,
    getRates,
    convert,
    getBitcoin,
    getBitcoinHistory,
    getGoldLatest,
    getGoldHistory,
    getCountryEconomy,
    getExchanges
  });
})();
