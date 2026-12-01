"use strict";

(() => {
  const config = window.ArchiveConfig;
  const cache = new Map();

  async function getJSON(url, cacheMs = 300000) {
    const cached = cache.get(url);

    if (cached && Date.now() - cached.time < cacheMs) {
      return cached.data;
    }

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      config.requestTimeout
    );

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });

      if (!response.ok) {
        throw new Error(`Request failed: HTTP ${response.status}`);
      }

      const data = await response.json();
      cache.set(url, { data, time: Date.now() });
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function getWorldIndicator(code) {
    const url =
      `${config.sources.worldBank}/country/WLD/indicator/${code}` +
      "?format=json&per_page=10";

    const result = await getJSON(url);
    const observations = result?.[1] || [];
    const latest = observations.find(row => row.value !== null);

    return latest
      ? { value: Number(latest.value), year: latest.date }
      : null;
  }

  async function getWorldEconomy() {
    const definitions = {
      gdp: "NY.GDP.MKTP.CD",
      population: "SP.POP.TOTL",
      inflation: "FP.CPI.TOTL.ZG",
      growth: "NY.GDP.MKTP.KD.ZG",
      trade: "NE.TRD.GNFS.ZS"
    };

    const result = {};

    await Promise.all(Object.entries(definitions).map(async ([key, code]) => {
      try {
        result[key] = await getWorldIndicator(code);
      } catch (error) {
        console.warn(`World Bank ${key}:`, error.message);
        result[key] = null;
      }
    }));

    return result;
  }

  async function getCountriesGDP() {
    const url =
      `${config.sources.worldBank}/country/all/indicator/NY.GDP.MKTP.CD` +
      "?format=json&per_page=1000&date=2022:2025";

    const result = await getJSON(url);
    const observations = result?.[1] || [];
    const countries = new Map();

    for (const row of observations) {
      if (!row.value || !row.country || !row.country.id) continue;

      // Exclude regional aggregates and keep country-level records.
      if (row.country.id.length !== 3) continue;

      const current = countries.get(row.country.id);

      if (!current || Number(row.date) > Number(current.year)) {
        countries.set(row.country.id, {
          code: row.country.id,
          name: row.country.value,
          value: Number(row.value),
          year: row.date
        });
      }
    }

    return [...countries.values()]
      .sort((a, b) => b.value - a.value)
      .slice(0, 40);
  }

  async function getCryptoMarkets() {
    const url =
      `${config.sources.coinGecko}/coins/markets` +
      "?vs_currency=usd&order=market_cap_desc&per_page=20&page=1" +
      "&sparkline=false&price_change_percentage=24h";

    return getJSON(url, 120000);
  }

  async function getExchangeRates(base = "EUR") {
    const safeBase = encodeURIComponent(base.toUpperCase());
    const url = `${config.sources.frankfurter}/latest?from=${safeBase}`;
    return getJSON(url, 600000);
  }

  async function getCryptoHistory(asset = "BTC", days = 30) {
    const symbols = {
      BTC: "BTCUSDT",
      ETH: "ETHUSDT"
    };

    const symbol = symbols[asset];

    if (!symbol) {
      throw new Error("Historical data is not configured for this asset.");
    }

    let interval = "1d";
    let limit = Math.min(days, 365);

    if (days <= 1) {
      interval = "15m";
      limit = 96;
    } else if (days <= 30) {
      interval = "4h";
      limit = Math.min(days * 6, 450);
    }

    const url =
      `${config.sources.binance}/klines?symbol=${symbol}` +
      `&interval=${interval}&limit=${limit}`;

    const rows = await getJSON(url, 60000);

    return rows.map(row => ({
      time: Math.floor(row[0] / 1000),
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5])
    }));
  }

  window.ArchiveData = Object.freeze({
    getWorldEconomy,
    getCountriesGDP,
    getCryptoMarkets,
    getExchangeRates,
    getCryptoHistory
  });
})();
