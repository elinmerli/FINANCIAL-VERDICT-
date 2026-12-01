
"use strict";

(() => {
  const WORLD_BANK = "https://api.worldbank.org/v2";
  const FRANKFURTER = "https://api.frankfurter.dev/v1";
  const BINANCE = "https://api.binance.com/api/v3";

  const COUNTRY_LIST = [
    ["USA", "United States"], ["CAN", "Canada"], ["MEX", "Mexico"],
    ["BRA", "Brazil"], ["ARG", "Argentina"], ["CHL", "Chile"],
    ["COL", "Colombia"], ["PER", "Peru"], ["GBR", "United Kingdom"],
    ["FRA", "France"], ["DEU", "Germany"], ["ITA", "Italy"],
    ["ESP", "Spain"], ["PRT", "Portugal"], ["NLD", "Netherlands"],
    ["BEL", "Belgium"], ["CHE", "Switzerland"], ["AUT", "Austria"],
    ["POL", "Poland"], ["CZE", "Czechia"], ["SVK", "Slovak Republic"],
    ["HUN", "Hungary"], ["ROU", "Romania"], ["BGR", "Bulgaria"],
    ["GRC", "Greece"], ["SWE", "Sweden"], ["NOR", "Norway"],
    ["DNK", "Denmark"], ["FIN", "Finland"], ["ISL", "Iceland"],
    ["IRL", "Ireland"], ["UKR", "Ukraine"], ["TUR", "Turkiye"],
    ["RUS", "Russian Federation"], ["CHN", "China"], ["JPN", "Japan"],
    ["KOR", "Korea, Rep."], ["IND", "India"], ["PAK", "Pakistan"],
    ["BGD", "Bangladesh"], ["IDN", "Indonesia"], ["MYS", "Malaysia"],
    ["SGP", "Singapore"], ["THA", "Thailand"], ["VNM", "Vietnam"],
    ["PHL", "Philippines"], ["AUS", "Australia"], ["NZL", "New Zealand"],
    ["ZAF", "South Africa"], ["EGY", "Egypt, Arab Rep."],
    ["NGA", "Nigeria"], ["KEN", "Kenya"], ["MAR", "Morocco"],
    ["SAU", "Saudi Arabia"], ["ARE", "United Arab Emirates"],
    ["ISR", "Israel"], ["QAT", "Qatar"], ["KAZ", "Kazakhstan"],
    ["UZB", "Uzbekistan"], ["GEO", "Georgia"], ["ARM", "Armenia"],
    ["AZE", "Azerbaijan"], ["LKA", "Sri Lanka"], ["NPL", "Nepal"]
  ];

  const INDICATORS = {
    gdp: "NY.GDP.MKTP.CD",
    growth: "NY.GDP.MKTP.KD.ZG",
    inflation: "FP.CPI.TOTL.ZG",
    population: "SP.POP.TOTL",
    unemployment: "SL.UEM.TOTL.ZS",
    trade: "NE.TRD.GNFS.ZS",
    gdpPerCapita: "NY.GDP.PCAP.CD",
    debt: "GC.DOD.TOTL.GD.ZS"
  };

  async function getJSON(url, timeout = 15000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        method: "GET",
        mode: "cors",
        cache: "no-store",
        signal: controller.signal,
        headers: { "Accept": "application/json" }
      });

      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }

      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function number(value, digits = 2) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";

    return new Intl.NumberFormat("en-US", {
      maximumFractionDigits: digits
    }).format(n);
  }

  function money(value, currency = "USD") {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";

    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2
    }).format(n);
  }

  function countryByCode(code) {
    return COUNTRY_LIST.find(item => item[0] === String(code).toUpperCase());
  }

  function countryByName(name) {
    const normalized = normalizeName(name);

    return COUNTRY_LIST.find(item =>
      normalizeName(item[1]) === normalized
    );
  }

  function normalizeName(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");
  }

  async function getCrypto() {
    const symbols = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT", "ADAUSDT"];

    const results = await Promise.allSettled(
      symbols.map(async symbol => {
        const data = await getJSON(
          BINANCE + "/ticker/24hr?symbol=" + symbol
        );

        return {
          symbol: symbol.replace("USDT", ""),
          name: symbol.replace("USDT", ""),
          price: Number(data.lastPrice),
          change: Number(data.priceChangePercent),
          high: Number(data.highPrice),
          low: Number(data.lowPrice),
          volume: Number(data.quoteVolume),
          source: "Binance"
        };
      })
    );

    return results
      .filter(result => result.status === "fulfilled")
      .map(result => result.value);
  }

  async function getCryptoHistory(symbol = "BTCUSDT", interval = "1d", limit = 30) {
    const safeSymbol = /^[A-Z0-9]+$/.test(symbol) ? symbol : "BTCUSDT";
    const safeInterval = ["1h", "4h", "1d", "1w"].includes(interval)
      ? interval : "1d";

    const data = await getJSON(
      BINANCE + "/klines?symbol=" + safeSymbol +
      "&interval=" + safeInterval +
      "&limit=" + Math.min(Math.max(Number(limit) || 30, 2), 500)
    );

    return data.map(item => ({
      time: Number(item[0]),
      close: Number(item[4]),
      volume: Number(item[5])
    }));
  }

  async function getFX(base = "USD") {
    const currency = String(base).toUpperCase();

    const data = await getJSON(
      FRANKFURTER + "/latest?base=" + encodeURIComponent(currency)
    );

    return {
      base: data.base,
      date: data.date,
      rates: data.rates || {},
      source: "Frankfurter / ECB reference rates"
    };
  }

  async function convertCurrency(amount, from, to) {
    const value = Number(amount);

    if (!Number.isFinite(value)) {
      throw new Error("Enter a valid amount.");
    }

    if (from === to) {
      return { result: value, rate: 1, date: new Date().toISOString().slice(0, 10) };
    }

    const data = await getJSON(
      FRANKFURTER + "/latest?amount=" + encodeURIComponent(value) +
      "&from=" + encodeURIComponent(from) +
      "&to=" + encodeURIComponent(to)
    );

    return {
      result: Number(data.rates[to]),
      rate: Number(data.rates[to]) / value,
      date: data.date
    };
  }

  async function getIndicator(countryCode, indicatorCode) {
    const url = WORLD_BANK + "/country/" +
      encodeURIComponent(countryCode) + "/indicator/" +
      encodeURIComponent(indicatorCode) +
      "?format=json&per_page=30";

    const result = await getJSON(url);
    const rows = Array.isArray(result) && Array.isArray(result[1])
      ? result[1] : [];

    const latest = rows.find(row =>
      row.value !== null && row.value !== undefined
    );

    return latest ? {
      value: Number(latest.value),
      year: latest.date
    } : { value: null, year: null };
  }

  async function getCountry(code) {
    const country = countryByCode(code);

    if (!country) {
      throw new Error("Country code is not in the local country list.");
    }

    const entries = Object.entries(INDICATORS);

    const results = await Promise.allSettled(
      entries.map(async ([key, indicator]) => [
        key,
        await getIndicator(code, indicator)
      ])
    );

    const stats = {};

    results.forEach(result => {
      if (result.status === "fulfilled") {
        stats[result.value[0]] = result.value[1];
      }
    });

    return {
      code,
      name: country[1],
      stats,
      source: "World Bank",
      updated: new Date().toISOString()
    };
  }

  async function getWorld() {
    const world = await getCountry("WLD").catch(async () => {
      const indicators = Object.entries(INDICATORS);
      const stats = {};

      await Promise.all(indicators.map(async ([key, indicator]) => {
        try {
          stats[key] = await getIndicator("WLD", indicator);
        } catch {
          stats[key] = { value: null, year: null };
        }
      }));

      return { name: "World", code: "WLD", stats, source: "World Bank" };
    });

    return world;
  }

  async function getTopCountries(indicator = INDICATORS.gdp) {
    const data = await getJSON(
      WORLD_BANK + "/country/all/indicator/" + indicator +
      "?format=json&per_page=300&date=2019:2025"
    );

    const rows = Array.isArray(data) && Array.isArray(data[1])
      ? data[1] : [];

    const latestByCountry = new Map();

    rows.forEach(row => {
      if (!row.value || !row.countryiso3code) return;
      if (row.country && row.country.region &&
          row.country.region.value === "Aggregates") return;

      const existing = latestByCountry.get(row.countryiso3code);

      if (!existing || Number(row.date) > Number(existing.date)) {
        latestByCountry.set(row.countryiso3code, {
          code: row.countryiso3code,
          name: row.country.value,
          value: Number(row.value),
          year: row.date
        });
      }
    });

    return Array.from(latestByCountry.values())
      .sort((a, b) => b.value - a.value)
      .slice(0, 12);
  }

  async function getRegionalData() {
    const regions = [
      ["NAC", "North America"],
      ["ECS", "Europe & Central Asia"],
      ["EAS", "East Asia & Pacific"],
      ["LCN", "Latin America"],
      ["MEA", "Middle East & North Africa"],
      ["SAS", "South Asia"],
      ["SSF", "Sub-Saharan Africa"]
    ];

    const data = await Promise.all(regions.map(async ([code, name]) => {
      try {
        const result = await getIndicator(code, INDICATORS.gdp);
        return { code, name, gdp: result.value, year: result.year };
      } catch {
        return { code, name, gdp: null, year: null };
      }
    }));

    return data;
  }

  async function getNews() {
    // No browser-side request to GDELT: that endpoint was blocked by CORS.
    // Return an empty list rather than presenting invented headlines.
    return {
      articles: [],
      source: "News feed unavailable",
      message: "The news provider is not connected. No headlines are being fabricated."
    };
  }

  window.ArchiveData = {
    countries: COUNTRY_LIST.map(([code, name]) => ({ code, name })),
    indicators: INDICATORS,
    getJSON,
    getCrypto,
    getCryptoHistory,
    getFX,
    convertCurrency,
    getCountry,
    getWorld,
    getTopCountries,
    getRegionalData,
    getNews,
    countryByCode,
    countryByName,
    number,
    money
  };
})();
