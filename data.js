
"use strict";

(() => {
  const API = {
    fx: "https://api.frankfurter.dev/v1",
    bitcoin: "https://api.coinpaprika.com/v1",
    worldBank: "https://api.worldbank.org/v2",
    nbp: "https://api.nbp.pl/api"
  };

  const CACHE = new Map();
  const CACHE_TIME = 5 * 60 * 1000;

  async function request(url, options = {}) {
    const cacheKey = url;
    const cached = CACHE.get(cacheKey);

    if (!options.noCache && cached && Date.now() - cached.time < CACHE_TIME) {
      return cached.data;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(url, {
        method: "GET",
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      CACHE.set(cacheKey, { data, time: Date.now() });
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  function numberOrNull(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function dateString(date) {
    return date.toISOString().slice(0, 10);
  }

  function daysAgo(days) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - days);
    return dateString(date);
  }

  async function getExchangeRates() {
    const [usd, eur] = await Promise.all([
      request(`${API.fx}/latest?base=USD`),
      request(`${API.fx}/latest?base=EUR`)
    ]);

    if (!usd || !usd.rates || !eur || !eur.rates) {
      throw new Error("Exchange-rate data is unavailable.");
    }

    const currencies = new Set([
      ...Object.keys(usd.rates),
      ...Object.keys(eur.rates),
      "USD", "EUR"
    ]);

    const rows = [...currencies].sort().map(code => {
      const usdPerUnit = code === "USD" ? 1 : usd.rates[code];
      const eurPerUnit = code === "EUR" ? 1 : eur.rates[code];

      return {
        code,
        perUSD: numberOrNull(usdPerUnit),
        perEUR: numberOrNull(eurPerUnit)
      };
    }).filter(row => row.perUSD !== null || row.perEUR !== null);

    return {
      baseUSD: usd.base,
      baseEUR: eur.base,
      date: usd.date || eur.date,
      rows
    };
  }

  async function getBitcoinQuote() {
    const data = await request(`${API.bitcoin}/tickers/btc-bitcoin`);
    if (!data || !data.quotes || !data.quotes.USD) {
      throw new Error("Bitcoin quote is unavailable.");
    }

    const usd = data.quotes.USD;
    return {
      price: numberOrNull(usd.price),
      change24h: numberOrNull(usd.percent_change_24h),
      marketCap: numberOrNull(usd.market_cap),
      volume24h: numberOrNull(usd.volume_24h),
      rank: numberOrNull(data.rank),
      symbol: data.symbol,
      name: data.name,
      lastUpdated: data.last_updated
    };
  }

  async function getBitcoinHistory(days = 30) {
    const start = daysAgo(days);
    const url = `${API.bitcoin}/coins/btc-bitcoin/ohlcv/historical?start=${start}&interval=1d`;
    const data = await request(url, { noCache: true });

    if (!Array.isArray(data)) {
      throw new Error("Bitcoin historical series is unavailable.");
    }

    return data.map(item => ({
      date: item.time_open || item.time_close,
      close: numberOrNull(item.close)
    })).filter(item => item.date && item.close !== null);
  }

  async function getGoldLatest() {
    const data = await request(`${API.nbp}/cenyzlota/last/1/?format=json`);

    if (!Array.isArray(data) || !data[0]) {
      throw new Error("Gold price is unavailable.");
    }

    return {
      price: numberOrNull(data[0].cena),
      date: data[0].data
    };
  }

  async function getGoldHistory(days = 30) {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - days);

    const url = `${API.nbp}/cenyzlota/${dateString(start)}/${dateString(end)}?format=json`;
    const data = await request(url, { noCache: true });

    if (!Array.isArray(data)) {
      throw new Error("Gold historical data is unavailable.");
    }

    return data.map(item => ({
      date: item.data,
      price: numberOrNull(item.cena)
    })).filter(item => item.price !== null);
  }

  async function getWorldBankSeries(country, indicator, startYear = 2010, endYear = new Date().getFullYear()) {
    const url = `${API.worldBank}/country/${encodeURIComponent(country)}/indicator/${encodeURIComponent(indicator)}?date=${startYear}:${endYear}&format=json&per_page=100`;
    const data = await request(url);

    if (!Array.isArray(data) || !Array.isArray(data[1])) {
      throw new Error("World Bank data is unavailable.");
    }

    return data[1].map(item => ({
      year: Number(item.date),
      value: numberOrNull(item.value),
      country: item.country && item.country.value ? item.country.value : country
    })).filter(item => Number.isFinite(item.year) && item.value !== null)
      .sort((a, b) => a.year - b.year);
  }

  async function getLatestWorldBankValue(country, indicator) {
    const series = await getWorldBankSeries(country, indicator, 2015, new Date().getFullYear());
    if (!series.length) return null;
    return series[series.length - 1];
  }

  async function getCountryIndicators(country) {
    const indicators = {
      gdp: "NY.GDP.MKTP.KD.ZG",
      inflation: "FP.CPI.TOTL.ZG",
      unemployment: "SL.UEM.TOTL.ZS",
      gdpPerCapita: "NY.GDP.PCAP.CD"
    };

    const entries = await Promise.all(
      Object.entries(indicators).map(async ([key, indicator]) => {
        try {
          return [key, await getLatestWorldBankValue(country, indicator)];
        } catch {
          return [key, null];
        }
      })
    );

    return Object.fromEntries(entries);
  }

  window.ArchiveData = {
    getExchangeRates,
    getBitcoinQuote,
    getBitcoinHistory,
    getGoldLatest,
    getGoldHistory,
    getWorldBankSeries,
    getLatestWorldBankValue,
    getCountryIndicators
  };
})();
