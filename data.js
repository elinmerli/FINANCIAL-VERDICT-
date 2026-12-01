"use strict";

(() => {
  const WB = "https://api.worldbank.org/v2";
  const FX = "https://api.frankfurter.dev/v2";
  const BINANCE = "https://api.binance.com/api/v3";
  const GDELT = "https://api.gdeltproject.org/api/v2/doc/doc";

  const cache = new Map();

  const INDICATORS = {
    gdp: "NY.GDP.MKTP.CD",
    population: "SP.POP.TOTL",
    growth: "NY.GDP.MKTP.KD.ZG",
    inflation: "FP.CPI.TOTL.ZG",
    trade: "NE.TRD.GNFS.ZS",
    gdpPerCapita: "NY.GDP.PCAP.CD",
    unemployment: "SL.UEM.TOTL.ZS",
    exports: "NE.EXP.GNFS.CD",
    imports: "NE.IMP.GNFS.CD"
  };

  const COUNTRY_CODES = [
    "USA","CHN","JPN","DEU","IND","GBR","FRA","ITA","CAN","BRA",
    "RUS","KOR","AUS","ESP","MEX","IDN","NLD","SAU","TUR","CHE",
    "POL","SWE","NOR","BEL","ARG","ZAF","THA","VNM","PHL","MYS",
    "SGP","EGY","NGA","PAK","BGD","IRN","ISR","ARE","QAT","KWT",
    "CHL","COL","PER","NZL","IRL","PRT","GRC","AUT","DNK","FIN",
    "CZE","ROU","HUN","UKR"
  ];

  const CURRENCIES = [
    "USD","EUR","GBP","JPY","CHF","PLN","CAD","AUD","CNY","INR",
    "KRW","SGD","SEK","NOK","DKK","NZD","BRL","MXN","ZAR","TRY",
    "AED","SAR","THB","IDR"
  ];

  const CRYPTO_PAIRS = [
    "BTCUSDT","ETHUSDT","BNBUSDT","SOLUSDT","XRPUSDT","DOGEUSDT"
  ];

  async function get(url, ttl = 300000) {
    const cached = cache.get(url);
    if (cached && Date.now() - cached.time < ttl) return cached.value;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const result = await response.json();
      cache.set(url, { time: Date.now(), value: result });
      return result;
    } finally {
      clearTimeout(timeout);
    }
  }

  const num = value => {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };

  const formatMoney = (value, digits = 2) => {
    if (num(value) === null) return "Unavailable";
    return new Intl.NumberFormat("en-US", {
      maximumFractionDigits: digits
    }).format(value);
  };

  function latest(rows) {
    if (!Array.isArray(rows)) return null;
    const valid = rows
      .filter(x => x && x.value !== null && num(x.value) !== null)
      .sort((a, b) => Number(b.date) - Number(a.date));
    if (!valid.length) return null;
    return { value: num(valid[0].value), year: valid[0].date };
  }

  async function indicator(country, code) {
    const url = `${WB}/country/${country}/indicator/${code}?format=json&per_page=20`;
    const data = await get(url, 3600000);
    return latest(data && data[1]);
  }

  async function safeIndicator(country, code) {
    try {
      return await indicator(country, code);
    } catch (error) {
      console.warn("Indicator unavailable:", country, code, error);
      return null;
    }
  }

  async function getWorldEconomy() {
    const entries = await Promise.all(
      Object.entries(INDICATORS).map(async ([key, code]) => [
        key, await safeIndicator("WLD", code)
      ])
    );
    return Object.fromEntries(entries);
  }

  async function getCountries() {
    const data = await get(`${WB}/country?format=json&per_page=400`, 86400000);
    if (!Array.isArray(data?.[1])) throw new Error("Country directory unavailable");

    return data[1]
      .filter(c => c.iso2Code && c.region?.value !== "Aggregates" && c.region?.id !== "NA")
      .map(c => ({
        code: c.id,
        iso2: c.iso2Code,
        name: c.name,
        capital: c.capitalCity || "Not reported",
        region: c.region?.value || "Not reported",
        income: c.incomeLevel?.value || "Not reported",
        latitude: num(c.latitude),
        longitude: num(c.longitude)
      }));
  }

  async function getCountry(code) {
    const c = String(code || "USA").toUpperCase();
    const [countries, values] = await Promise.all([
      getCountries(),
      Promise.all(Object.entries(INDICATORS).map(async ([key, id]) => [
        key, await safeIndicator(c, id)
      ]))
    ]);

    const meta = countries.find(x => x.code === c);
    return {
      ...(meta || { code: c, name: c, capital: "Not reported", region: "Not reported", income: "Not reported" }),
      ...Object.fromEntries(values)
    };
  }

  async function getAllCountryGDP() {
    const data = await get(
      `${WB}/country/all/indicator/${INDICATORS.gdp}?format=json&per_page=400&mrnev=1`,
      3600000
    );
    if (!Array.isArray(data?.[1])) throw new Error("GDP ranking unavailable");

    return data[1]
      .filter(x => x.countryiso3code && x.country?.value && num(x.value) !== null)
      .map(x => ({
        code: x.countryiso3code,
        name: x.country.value,
        gdp: num(x.value),
        year: x.date
      }))
      .sort((a, b) => b.gdp - a.gdp);
  }

  async function getCountryTableData(codes = COUNTRY_CODES) {
    const countries = await Promise.all(codes.map(code => getCountry(code)));
    return countries;
  }

  async function getRegionalStatistics() {
    const codes = ["EAS","ECS","LCN","MEA","NAC","SAS","SSF"];
    const names = [
      "East Asia & Pacific","Europe & Central Asia",
      "Latin America & Caribbean","Middle East & North Africa",
      "North America","South Asia","Sub-Saharan Africa"
    ];

    return Promise.all(codes.map(async (code, i) => {
      const [gdp, population, growth, inflation] = await Promise.all([
        safeIndicator(code, INDICATORS.gdp),
        safeIndicator(code, INDICATORS.population),
        safeIndicator(code, INDICATORS.growth),
        safeIndicator(code, INDICATORS.inflation)
      ]);
      return { code, name: names[i], gdp, population, growth, inflation };
    }));
  }

  async function getCryptoMarkets() {
    const data = await get(`${BINANCE}/ticker/24hr`, 60000);
    const wanted = new Set(CRYPTO_PAIRS);
    return data.filter(x => wanted.has(x.symbol)).map(x => ({
      symbol: x.symbol.replace("USDT", ""),
      price: num(x.lastPrice),
      change: num(x.priceChangePercent),
      high: num(x.highPrice),
      low: num(x.lowPrice),
      volume: num(x.quoteVolume),
      source: "Binance"
    }));
  }

  async function getCryptoHistory(symbol = "BTC", days = 30) {
    const pair = `${String(symbol).toUpperCase()}USDT`;
    const interval = days <= 1 ? "15m" : days <= 7 ? "1h" : days <= 90 ? "4h" : "1d";
    const limit = days <= 1 ? 96 : days <= 7 ? 168 : days <= 90 ? 540 : 365;
    const rows = await get(
      `${BINANCE}/klines?symbol=${pair}&interval=${interval}&limit=${limit}`,
      60000
    );
    return rows.map(x => ({ time: Number(x[0]), value: num(x[4]) }))
      .filter(x => x.value !== null);
  }

  async function getCurrencies(base = "USD") {
    const quotes = CURRENCIES.filter(x => x !== base).join(",");
    const data = await get(`${FX}/rates?base=${base}&quotes=${quotes}`, 3600000);
    const rates = {};
    data.forEach(x => { rates[x.quote] = num(x.rate); });
    return { base, rates, date: data[0]?.date || null };
  }

  async function convertCurrency(amount, from, to) {
    const value = num(amount);
    if (value === null || value < 0) throw new Error("Enter a valid amount");
    if (from === to) return { result: value, rate: 1, date: null };

    const data = await get(`${FX}/rates?base=${from}&quotes=${to}`, 3600000);
    const rate = num(data?.[0]?.rate);
    if (rate === null) throw new Error("Exchange rate unavailable");
    return { result: value * rate, rate, date: data[0].date };
  }

  async function getForexHistory() {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - 30);
    const date = d => d.toISOString().slice(0, 10);
    const rows = await get(
      `${FX}/rates?from=${date(start)}&to=${date(end)}&base=EUR&quotes=USD`,
      3600000
    );
    return rows.map(x => ({ time: new Date(x.date).getTime(), value: num(x.rate) }))
      .filter(x => x.value !== null);
  }

  async function getNews() {
    const params = new URLSearchParams({
      query: "economy OR financial markets OR central bank OR inflation OR GDP",
      mode: "ArtList",
      format: "json",
      sort: "DateDesc",
      maxrecords: "30",
      timespan: "7d"
    });
    const data = await get(`${GDELT}?${params}`, 900000);
    return (data.articles || []).filter(x => x.url).map(x => ({
      title: x.title || "Financial news",
      url: x.url,
      domain: x.domain || "News source",
      date: x.seendate || ""
    }));
  }

  function getIndices() {
    return [
      ["S&P 500","United States","SPX"],
      ["NASDAQ Composite","United States","IXIC"],
      ["Dow Jones","United States","DJI"],
      ["DAX","Germany","DAX"],
      ["FTSE 100","United Kingdom","UKX"],
      ["CAC 40","France","CAC"]
    ].map(x => ({ name:x[0], market:x[1], symbol:x[2], status:"Live quote provider required" }));
  }

  function getCommodities() {
    return [
      { name:"Gold", symbol:"XAU/USD", status:"Live commodity feed required" },
      { name:"Crude Oil WTI", symbol:"WTI/USD", status:"Live commodity feed required" },
      { name:"Brent Crude", symbol:"BRENT/USD", status:"Live commodity feed required" },
      { name:"Silver", symbol:"XAG/USD", status:"Live commodity feed required" }
    ];
  }

  window.ArchiveData = {
    INDICATORS, COUNTRY_CODES, CURRENCIES, formatMoney,
    getWorldEconomy, getCountries, getCountry, getAllCountryGDP,
    getCountryTableData, getRegionalStatistics,
    getCryptoMarkets, getCryptoHistory,
    getCurrencies, convertCurrency, getForexHistory,
    getNews, getIndices, getCommodities
  };
})();
