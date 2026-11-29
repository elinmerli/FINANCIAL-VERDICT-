
"use strict";

/*
  THE MONETARY ARCHIVE
  data.js — public data providers and data normalization

  Sources:
  - Frankfurter: published reference FX rates
  - CoinPaprika: Bitcoin ticker and history
  - NBP: official gold price in PLN per gram
  - World Bank: annual macroeconomic indicators
*/

(() => {
  const API = {
    fx: "https://api.frankfurter.dev/v1",
    crypto: "https://api.coinpaprika.com/v1",
    nbp: "https://api.nbp.pl/api",
    worldBank: "https://api.worldbank.org/v2"
  };

  const cache = new Map();

  async function request(url, options = {}) {
    const timeout = options.timeout || 16000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
        headers: { "Accept": "application/json" }
      });

      if (!response.ok) {
        throw new Error(`Request failed (${response.status})`);
      }

      return await response.json();
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("The data provider took too long to respond.");
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  function cacheSet(key, value) {
    cache.set(key, { value, savedAt: Date.now() });
  }

  function cacheGet(key, maxAge) {
    const item = cache.get(key);
    if (!item) return null;
    if (Date.now() - item.savedAt > maxAge) return null;
    return item.value;
  }

  function number(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function dateLabel(value) {
    if (!value) return "Date unavailable";
    return String(value);
  }

  async function cachedRequest(key, url, maxAge) {
    const existing = cacheGet(key, maxAge);
    if (existing) return existing;

    const value = await request(url);
    cacheSet(key, value);
    return value;
  }

  /* ---------------- FX RATES ---------------- */

  async function getCurrencies() {
    const key = "fx-currencies";
    const data = await cachedRequest(
      key,
      `${API.fx}/currencies`,
      24 * 60 * 60 * 1000
    );

    return data && typeof data === "object" ? data : {};
  }

  async function getLatestRates(base = "USD") {
    const code = String(base).toUpperCase();
    const key = `fx-latest-${code}`;

    const data = await cachedRequest(
      key,
      `${API.fx}/latest?base=${encodeURIComponent(code)}`,
      60 * 60 * 1000
    );

    if (!data || !data.rates) {
      throw new Error("The exchange-rate provider returned incomplete data.");
    }

    return {
      base: data.base,
      date: data.date,
      rates: { ...data.rates, [data.base]: 1 },
      source: "Frankfurter"
    };
  }

  async function getHistoricalRates(base, startDate, endDate) {
    const url =
      `${API.fx}/${encodeURIComponent(startDate)}..${encodeURIComponent(endDate)}` +
      `?base=${encodeURIComponent(base)}`;

    const data = await request(url);

    if (!data || !data.rates) {
      throw new Error("Historical exchange rates are unavailable.");
    }

    return data;
  }

  function convertCurrency(amount, from, to, ratesFromUSD) {
    const value = number(amount);
    const source = String(from).toUpperCase();
    const target = String(to).toUpperCase();

    if (value === null || value < 0) {
      throw new Error("Enter a valid non-negative amount.");
    }

    if (!ratesFromUSD ||
        !Number.isFinite(ratesFromUSD[source]) ||
        !Number.isFinite(ratesFromUSD[target])) {
      throw new Error("An exchange rate for this currency is unavailable.");
    }

    const result = value / ratesFromUSD[source] * ratesFromUSD[target];

    return {
      amount: value,
      from: source,
      to: target,
      result
    };
  }

  /* ---------------- BITCOIN ---------------- */

  async function getBitcoinTicker() {
    const data = await request(`${API.crypto}/tickers/btc-bitcoin`);

    const quote = data?.quotes?.USD;
    if (!quote || !Number.isFinite(Number(quote.price))) {
      throw new Error("Bitcoin ticker data is incomplete.");
    }

    return {
      id: data.id,
      name: data.name,
      symbol: data.symbol,
      price: number(quote.price),
      change24h: number(quote.percent_change_24h),
      marketCap: number(quote.market_cap),
      volume24h: number(quote.volume_24h),
      lastUpdated: data.last_updated || null,
      source: "CoinPaprika"
    };
  }

  async function getBitcoinHistory(days = 30) {
    const allowed = [1, 7, 30, 90, 365];
    const count = allowed.includes(Number(days)) ? Number(days) : 30;
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - count);

    const startDate = start.toISOString().slice(0, 10);
    const endDate = end.toISOString().slice(0, 10);
    const key = `btc-history-${count}`;

    const data = await cachedRequest(
      key,
      `${API.crypto}/tickers/btc-bitcoin/historical?start=${startDate}&interval=1d`,
      10 * 60 * 1000
    );

    if (!Array.isArray(data)) {
      throw new Error("Bitcoin historical data is unavailable.");
    }

    return data
      .map(item => ({
        date: item.timestamp,
        price: number(item.price)
      }))
      .filter(item => item.date && item.price !== null)
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  }

  /* ---------------- NBP GOLD ---------------- */

  async function getGoldLatest() {
    const data = await cachedRequest(
      "nbp-gold-latest",
      `${API.nbp}/cenyzlota/?format=json`,
      60 * 60 * 1000
    );

    if (!Array.isArray(data) || !data[0]) {
      throw new Error("NBP did not return a current gold publication.");
    }

    return {
      pricePLNPerGram: number(data[0].cena),
      date: dateLabel(data[0].data),
      source: "Narodowy Bank Polski"
    };
  }

  async function getGoldHistory(days = 90) {
    const count = Math.max(1, Math.min(365, Number(days) || 90));
    const key = `nbp-gold-${count}`;

    const data = await cachedRequest(
      key,
      `${API.nbp}/cenyzlota/last/${count}/?format=json`,
      60 * 60 * 1000
    );

    if (!Array.isArray(data)) {
      throw new Error("NBP gold history is unavailable.");
    }

    return data
      .map(item => ({
        date: item.data,
        price: number(item.cena)
      }))
      .filter(item => item.date && item.price !== null)
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  }

  /* ---------------- WORLD BANK ---------------- */

  const INDICATORS = {
    inflation: {
      code: "FP.CPI.TOTL.ZG",
      label: "Inflation",
      unit: "%"
    },
    gdpGrowth: {
      code: "NY.GDP.MKTP.KD.ZG",
      label: "GDP growth",
      unit: "%"
    },
    unemployment: {
      code: "SL.UEM.TOTL.ZS",
      label: "Unemployment",
      unit: "%"
    },
    gdpPerCapita: {
      code: "NY.GDP.PCAP.CD",
      label: "GDP per capita",
      unit: "USD"
    }
  };

  async function getCountryIndicator(country, indicatorKey) {
    const definition = INDICATORS[indicatorKey];
    if (!definition) {
      throw new Error("Unknown economic indicator.");
    }

    const code = String(country).toUpperCase();
    const key = `wb-${code}-${indicatorKey}`;

    const data = await cachedRequest(
      key,
      `${API.worldBank}/country/${encodeURIComponent(code)}/indicator/${definition.code}?format=json&per_page=20`,
      24 * 60 * 60 * 1000
    );

    const rows = Array.isArray(data?.[1]) ? data[1] : [];
    const observation = rows.find(row => row.value !== null && row.value !== undefined);

    if (!observation) {
      return {
        key: indicatorKey,
        label: definition.label,
        value: null,
        year: null,
        unit: definition.unit
      };
    }

    return {
      key: indicatorKey,
      label: definition.label,
      value: number(observation.value),
      year: observation.date,
      unit: definition.unit
    };
  }

  async function getCountryEconomy(country) {
    const keys = Object.keys(INDICATORS);

    const results = await Promise.all(
      keys.map(async key => {
        try {
          return await getCountryIndicator(country, key);
        } catch (error) {
          return {
            key,
            label: INDICATORS[key].label,
            value: null,
            year: null,
            unit: INDICATORS[key].unit,
            error: error.message
          };
        }
      })
    );

    return {
      country: String(country).toUpperCase(),
      indicators: Object.fromEntries(results.map(item => [item.key, item])),
      source: "World Bank Open Data"
    };
  }

  /* ---------------- CRYPTO EXCHANGES DIRECTORY ---------------- */

  async function getExchanges() {
    const data = await cachedRequest(
      "crypto-exchanges",
      `${API.crypto}/exchanges`,
      60 * 60 * 1000
    );

    if (!Array.isArray(data)) {
      throw new Error("Exchange directory is unavailable.");
    }

    return data.map(item => ({
      id: item.id,
      name: item.name || "Unnamed exchange",
      website: item.website || null,
      volume24h: number(item.adjusted_volume_24h_usd),
      active: item.active
    }));
  }

  /* ---------------- PUBLIC INTERFACE ---------------- */

  window.ArchiveData = Object.freeze({
    getCurrencies,
    getLatestRates,
    getHistoricalRates,
    convertCurrency,
    getBitcoinTicker,
    getBitcoinHistory,
    getGoldLatest,
    getGoldHistory,
    getCountryIndicator,
    getCountryEconomy,
    getExchanges,
    indicators: INDICATORS
  });
})();
