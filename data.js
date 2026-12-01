
"use strict";

(() => {
  const WB = "https://api.worldbank.org/v2";
  const FX = "https://api.frankfurter.dev/v1";
  const BINANCE = "https://api.binance.com/api/v3";

  const COUNTRIES = [
    ["USA","United States"],["CAN","Canada"],["MEX","Mexico"],
    ["BRA","Brazil"],["ARG","Argentina"],["CHL","Chile"],
    ["GBR","United Kingdom"],["FRA","France"],["DEU","Germany"],
    ["ITA","Italy"],["ESP","Spain"],["NLD","Netherlands"],
    ["CHE","Switzerland"],["POL","Poland"],["CZE","Czechia"],
    ["SWE","Sweden"],["NOR","Norway"],["DNK","Denmark"],
    ["FIN","Finland"],["IRL","Ireland"],["UKR","Ukraine"],
    ["TUR","Turkiye"],["RUS","Russian Federation"],
    ["CHN","China"],["JPN","Japan"],["KOR","Korea, Rep."],
    ["IND","India"],["IDN","Indonesia"],["SGP","Singapore"],
    ["THA","Thailand"],["VNM","Vietnam"],["PHL","Philippines"],
    ["AUS","Australia"],["NZL","New Zealand"],["ZAF","South Africa"],
    ["EGY","Egypt, Arab Rep."],["NGA","Nigeria"],["KEN","Kenya"],
    ["MAR","Morocco"],["SAU","Saudi Arabia"],
    ["ARE","United Arab Emirates"],["ISR","Israel"],
    ["KAZ","Kazakhstan"],["PAK","Pakistan"],["BGD","Bangladesh"],
    ["COL","Colombia"],["PER","Peru"],["PRT","Portugal"],
    ["BEL","Belgium"],["AUT","Austria"],["GRC","Greece"],
    ["ROU","Romania"],["HUN","Hungary"],["BGR","Bulgaria"],
    ["MYS","Malaysia"],["LKA","Sri Lanka"],["NPL","Nepal"],
    ["QAT","Qatar"],["UZB","Uzbekistan"],["GEO","Georgia"],
    ["ARM","Armenia"],["AZE","Azerbaijan"]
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

  // TradingView symbols used by the chart and quote widgets.
  const MARKETS = {
    BTC: "BINANCE:BTCUSDT",
    ETH: "BINANCE:ETHUSDT",
    SP500: "SP:SPX",
    NASDAQ: "NASDAQ:NDX",
    DOW: "DJ:DJI",
    DAX: "XETR:DAX",
    FTSE: "FTSE:UKX",
    CAC: "EURONEXT:PX1",
    GOLD: "OANDA:XAUUSD",
    OIL: "TVC:USOIL",
    FOREX: "FX:EURUSD"
  };

  const PERIODS = {
    "1D": { interval: "60", range: "1D" },
    "1W": { interval: "60", range: "1W" },
    "1M": { interval: "1D", range: "1M" },
    "3M": { interval: "1D", range: "3M" },
    "1Y": { interval: "1W", range: "12M" },
    "ALL": { interval: "1M", range: "ALL" }
  };

  async function getJSON(url, timeout = 18000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        mode: "cors",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });

      if (!response.ok) throw new Error("HTTP " + response.status);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function countryByCode(code) {
    return COUNTRIES.find(item => item[0] === String(code).toUpperCase());
  }

  function cleanName(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");
  }

  function countryByName(name) {
    const aliases = {
      "United States of America": "United States",
      "Türkiye": "Turkiye",
      "Turkey": "Turkiye",
      "South Korea": "Korea, Rep.",
      "Republic of Korea": "Korea, Rep.",
      "Czech Republic": "Czechia",
      "Slovakia": "Slovak Republic",
      "Egypt": "Egypt, Arab Rep.",
      "The Netherlands": "Netherlands",
      "Viet Nam": "Vietnam"
    };

    const normalized = aliases[name] || name;
    return COUNTRIES.find(item => cleanName(item[1]) === cleanName(normalized));
  }

  function fmt(value, digits = 2) {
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

  function compact(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";

    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 2
    }).format(n);
  }

  async function getCrypto() {
    const symbols = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT", "ADAUSDT"];

    const results = await Promise.allSettled(symbols.map(async symbol => {
      const row = await getJSON(
        BINANCE + "/ticker/24hr?symbol=" + encodeURIComponent(symbol)
      );

      return {
        symbol: symbol.replace("USDT", ""),
        price: Number(row.lastPrice),
        change: Number(row.priceChangePercent),
        high: Number(row.highPrice),
        low: Number(row.lowPrice),
        volume: Number(row.quoteVolume),
        source: "Binance"
      };
    }));

    return results
      .filter(item => item.status === "fulfilled")
      .map(item => item.value);
  }

  async function getCryptoHistory(symbol = "BTCUSDT", interval = "1h", limit = 168) {
    if (!/^[A-Z0-9]+$/.test(symbol)) symbol = "BTCUSDT";
    if (!["1m","5m","15m","30m","1h","4h","1d","1w"].includes(interval)) {
      interval = "1h";
    }

    const rows = await getJSON(
      BINANCE + "/klines?symbol=" + symbol +
      "&interval=" + interval +
      "&limit=" + Math.min(Math.max(Number(limit) || 168, 2), 1000)
    );

    return rows.map(row => ({
      time: Number(row[0]),
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5])
    }));
  }

  async function getFX(base = "USD") {
    const data = await getJSON(
      FX + "/latest?base=" + encodeURIComponent(base.toUpperCase())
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
    if (!Number.isFinite(value)) throw new Error("Invalid amount.");

    const data = await getJSON(
      FX + "/latest?amount=" + encodeURIComponent(value) +
      "&from=" + encodeURIComponent(from) +
      "&to=" + encodeURIComponent(to)
    );

    return {
      result: Number(data.rates[to]),
      date: data.date,
      rate: Number(data.rates[to]) / value
    };
  }

  async function getIndicator(country, indicator) {
    const url = WB + "/country/" + encodeURIComponent(country) +
      "/indicator/" + encodeURIComponent(indicator) +
      "?format=json&per_page=30";

    const data = await getJSON(url);
    const rows = Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [];
    const latest = rows.find(row => row.value !== null && row.value !== undefined);

    return latest
      ? { value: Number(latest.value), year: latest.date }
      : { value: null, year: null };
  }

  async function getCountry(code) {
    const item = countryByCode(code);
    if (!item) throw new Error("Country not found in local country catalogue.");

    const results = await Promise.allSettled(
      Object.entries(INDICATORS).map(async ([key, indicator]) => [
        key, await getIndicator(code, indicator)
      ])
    );

    const stats = {};
    results.forEach(result => {
      if (result.status === "fulfilled") {
        stats[result.value[0]] = result.value[1];
      }
    });

    return { code, name: item[1], stats, source: "World Bank" };
  }

  async function getWorld() {
    return getCountry("WLD").catch(async () => {
      const stats = {};
      await Promise.all(Object.entries(INDICATORS).map(async ([key, indicator]) => {
        try {
          stats[key] = await getIndicator("WLD", indicator);
        } catch {
          stats[key] = { value: null, year: null };
        }
      }));
      return { code: "WLD", name: "World", stats, source: "World Bank" };
    });
  }

  async function getTopCountries() {
    const data = await getJSON(
      WB + "/country/all/indicator/" + INDICATORS.gdp +
      "?format=json&per_page=300&date=2019:2025"
    );

    const rows = Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [];
    const latest = new Map();

    rows.forEach(row => {
      if (row.value == null || !row.countryiso3code) return;
      if (row.country?.region?.value === "Aggregates") return;

      const previous = latest.get(row.countryiso3code);
      if (!previous || Number(row.date) > Number(previous.year)) {
        latest.set(row.countryiso3code, {
          code: row.countryiso3code,
          name: row.country?.value || row.countryiso3code,
          value: Number(row.value),
          year: row.date
        });
      }
    });

    return [...latest.values()].sort((a, b) => b.value - a.value).slice(0, 15);
  }

  async function getRegionalData() {
    const regions = [
      ["NAC","North America"],["ECS","Europe & Central Asia"],
      ["EAS","East Asia & Pacific"],["LCN","Latin America & Caribbean"],
      ["MEA","Middle East & North Africa"],["SAS","South Asia"],
      ["SSF","Sub-Saharan Africa"]
    ];

    return Promise.all(regions.map(async ([code, name]) => {
      try {
        const result = await getIndicator(code, INDICATORS.gdp);
        return { code, name, gdp: result.value, year: result.year };
      } catch {
        return { code, name, gdp: null, year: null };
      }
    }));
  }

  window.ArchiveData = {
    countries: COUNTRIES.map(([code, name]) => ({ code, name })),
    indicators: INDICATORS,
    markets: MARKETS,
    periods: PERIODS,
    getJSON, getCrypto, getCryptoHistory, getFX, convertCurrency,
    getCountry, getWorld, getTopCountries, getRegionalData,
    countryByCode, countryByName, fmt, money, compact
  };
})();
