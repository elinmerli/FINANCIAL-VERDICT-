"use strict";

window.ArchiveData = (() => {
  const WB = "https://api.worldbank.org/v2";
  const BINANCE = "https://api.binance.com/api/v3";
  const FX = "https://api.frankfurter.dev/v1";
  const STOOQ = "https://stooq.com/q/d/l/";

  const COUNTRY_CODES = {
    USA: "US", CHN: "CN", JPN: "JP", DEU: "DE",
    IND: "IN", GBR: "GB", FRA: "FR", POL: "PL",
    BRA: "BR", CAN: "CA", ITA: "IT", KOR: "KR",
    AUS: "AU", RUS: "RU", MEX: "MX", ESP: "ES",
    NLD: "NL", CHE: "CH", SWE: "SE", NOR: "NO",
    TUR: "TR", IDN: "ID", SAU: "SA", ZAF: "ZA",
    ARG: "AR", BEL: "BE", AUT: "AT", DNK: "DK",
    FIN: "FI", IRL: "IE", ISR: "IL", SGP: "SG",
    THA: "TH", VNM: "VN", EGY: "EG", PAK: "PK",
    PRT: "PT", GRC: "GR", CZE: "CZ", HUN: "HU",
    NZL: "NZ", CHL: "CL", COL: "CO", PER: "PE"
  };

  const COUNTRY_NAMES = {
    USA: "United States",
    CHN: "China",
    JPN: "Japan",
    DEU: "Germany",
    IND: "India",
    GBR: "United Kingdom",
    FRA: "France",
    POL: "Poland",
    BRA: "Brazil",
    CAN: "Canada",
    ITA: "Italy",
    KOR: "South Korea",
    AUS: "Australia",
    RUS: "Russia",
    MEX: "Mexico",
    ESP: "Spain",
    NLD: "Netherlands",
    CHE: "Switzerland",
    SWE: "Sweden",
    NOR: "Norway",
    TUR: "Türkiye",
    IDN: "Indonesia",
    SAU: "Saudi Arabia",
    ZAF: "South Africa",
    ARG: "Argentina",
    BEL: "Belgium",
    AUT: "Austria",
    DNK: "Denmark",
    FIN: "Finland",
    IRL: "Ireland",
    ISR: "Israel",
    SGP: "Singapore",
    THA: "Thailand",
    VNM: "Vietnam",
    EGY: "Egypt",
    PAK: "Pakistan",
    PRT: "Portugal",
    GRC: "Greece",
    CZE: "Czechia",
    HUN: "Hungary",
    NZL: "New Zealand",
    CHL: "Chile",
    COL: "Colombia",
    PER: "Peru"
  };

  const INDICATORS = {
    gdp: "NY.GDP.MKTP.CD",
    growth: "NY.GDP.MKTP.KD.ZG",
    inflation: "FP.CPI.TOTL.ZG",
    population: "SP.POP.TOTL",
    trade: "NE.TRD.GNFS.ZS",
    unemployment: "SL.UEM.TOTL.ZS",
    gdpPerCapita: "NY.GDP.PCAP.CD"
  };

  const REGIONS = [
    { name: "North America", codes: ["USA", "CAN", "MEX"] },
    { name: "Europe", codes: ["DEU", "GBR", "FRA", "ITA", "ESP", "POL", "NLD"] },
    { name: "Asia", codes: ["CHN", "JPN", "IND", "KOR", "IDN", "SGP"] },
    { name: "South America", codes: ["BRA", "ARG", "CHL", "COL", "PER"] },
    { name: "Middle East", codes: ["SAU", "ISR", "TUR", "EGY"] },
    { name: "Oceania", codes: ["AUS", "NZL"] }
  ];

  const ASSETS = {
    BTC: {
      name: "Bitcoin",
      symbol: "BTCUSDT",
      pair: "BTC / USD",
      type: "crypto"
    },
    ETH: {
      name: "Ethereum",
      symbol: "ETHUSDT",
      pair: "ETH / USD",
      type: "crypto"
    },
    SP500: {
      name: "S&P 500",
      stooq: "^spx",
      pair: "S&P 500",
      type: "index"
    },
    NASDAQ: {
      name: "NASDAQ Composite",
      stooq: "^ndq",
      pair: "NASDAQ",
      type: "index"
    },
    DOW: {
      name: "Dow Jones",
      stooq: "^dji",
      pair: "DOW JONES",
      type: "index"
    },
    DAX: {
      name: "DAX",
      stooq: "^dax",
      pair: "DAX",
      type: "index"
    },
    FTSE: {
      name: "FTSE 100",
      stooq: "^ukx",
      pair: "FTSE 100",
      type: "index"
    },
    CAC: {
      name: "CAC 40",
      stooq: "^cac",
      pair: "CAC 40",
      type: "index"
    },
    GOLD: {
      name: "Gold",
      stooq: "xauusd",
      pair: "GOLD / USD",
      type: "commodity"
    },
    OIL: {
      name: "Crude Oil",
      stooq: "cl.f",
      pair: "OIL / USD",
      type: "commodity"
    },
    FOREX: {
      name: "EUR/USD",
      pair: "EUR / USD",
      type: "forex"
    }
  };

  const cache = new Map();

  async function fetchJSON(url, timeout = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });

      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }

      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchText(url, timeout = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, { signal: controller.signal });

      if (!response.ok) {
        throw new Error("HTTP " + response.status);
      }

      return await response.text();
    } finally {
      clearTimeout(timer);
    }
  }

  function cached(key, ttl, loader) {
    const old = cache.get(key);

    if (old && Date.now() - old.time < ttl) {
      return old.promise;
    }

    const promise = Promise.resolve().then(loader);
    cache.set(key, { time: Date.now(), promise });

    promise.catch(() => {
      if (cache.get(key)?.promise === promise) {
        cache.delete(key);
      }
    });

    return promise;
  }

  function latestWBValue(rows) {
    if (!Array.isArray(rows)) return null;

    const found = rows.find(row =>
      row && row.value !== null && row.value !== undefined
    );

    return found ? {
      value: Number(found.value),
      year: found.date
    } : null;
  }

  async function getIndicator(country, indicator) {
    const url =
      `${WB}/country/${country}/indicator/${indicator}` +
      "?format=json&per_page=20";

    const json = await fetchJSON(url);
    return latestWBValue(json[1]);
  }

  async function getCountry(code) {
    if (!COUNTRY_CODES[code]) {
      throw new Error("Нет кода страны: " + code);
    }

    return cached("country:" + code, 30 * 60 * 1000, async () => {
      const entries = Object.entries(INDICATORS);

      const results = await Promise.all(
        entries.map(async ([key, indicator]) => {
          try {
            return [key, await getIndicator(code, indicator)];
          } catch {
            return [key, null];
          }
        })
      );

      const data = Object.fromEntries(results);

      return {
        code,
        name: COUNTRY_NAMES[code] || code,
        ...data
      };
    });
  }

  async function getCountries(codes) {
    return Promise.all(
      codes.map(async code => {
        try {
          return await getCountry(code);
        } catch {
          return null;
        }
      })
    ).then(items => items.filter(Boolean));
  }

  async function getWorldEconomy() {
    return cached("world-economy", 60 * 60 * 1000, async () => {
      const country = "WLD";

      const results = await Promise.all(
        Object.entries(INDICATORS).map(async ([key, indicator]) => {
          try {
            return [key, await getIndicator(country, indicator)];
          } catch {
            return [key, null];
          }
        })
      );

      return Object.fromEntries(results);
    });
  }

  async function getAllCountryGDP() {
    return cached("country-gdp-ranking", 60 * 60 * 1000, async () => {
      const url =
        `${WB}/country/all/indicator/${INDICATORS.gdp}` +
        "?format=json&per_page=400&mrnev=1";

      const json = await fetchJSON(url);
      const rows = Array.isArray(json[1]) ? json[1] : [];

      const excluded = new Set([
        "WLD", "HIC", "MIC", "LIC", "LMC", "UMC",
        "EAS", "ECS", "LCN", "MEA", "NAC", "SAS",
        "SSF", "EAP", "ECA", "LAC", "ARB", "CEB"
      ]);

      return rows
        .filter(row =>
          row.value !== null &&
          row.countryiso3code &&
          !excluded.has(row.countryiso3code)
        )
        .map(row => ({
          code: row.countryiso3code,
          name: row.country?.value || row.countryiso3code,
          value: Number(row.value),
          year: row.date
        }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 15);
    });
  }

  async function getCryptoMarkets() {
    return cached("crypto-markets", 45000, async () => {
      const ids = "bitcoin,ethereum,solana,binancecoin,ripple";
      const url =
        "https://api.coingecko.com/api/v3/coins/markets" +
        `?vs_currency=usd&ids=${ids}&order=market_cap_desc&per_page=10&page=1`;

      return fetchJSON(url);
    });
  }

  async function getBinanceCandles(symbol, interval, limit) {
    const url =
      `${BINANCE}/klines?symbol=${encodeURIComponent(symbol)}` +
      `&interval=${encodeURIComponent(interval)}&limit=${limit}`;

    const rows = await fetchJSON(url);

    return rows.map(row => ({
      time: Math.floor(Number(row[0]) / 1000),
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5])
    })).filter(candle =>
      Number.isFinite(candle.time) &&
      Number.isFinite(candle.open) &&
      Number.isFinite(candle.high) &&
      Number.isFinite(candle.low) &&
      Number.isFinite(candle.close)
    );
  }

  function parseStooqCSV(csv) {
    const lines = csv.trim().split(/\r?\n/);
    if (lines.length < 2) return [];

    const header = lines[0].toLowerCase().split(",");
    const index = key => header.indexOf(key);

    const dateIndex = index("date");
    const openIndex = index("open");
    const highIndex = index("high");
    const lowIndex = index("low");
    const closeIndex = index("close");
    const volumeIndex = index("volume");

    return lines.slice(1).map(line => {
      const cols = line.split(",");
      const date = cols[dateIndex];

      if (!date) return null;

      const parts = date.split("-").map(Number);
      if (parts.length !== 3 || parts.some(n => !n)) return null;

      const time = Math.floor(
        Date.UTC(parts[0], parts[1] - 1, parts[2]) / 1000
      );

      const candle = {
        time,
        open: Number(cols[openIndex]),
        high: Number(cols[highIndex]),
        low: Number(cols[lowIndex]),
        close: Number(cols[closeIndex]),
        volume: volumeIndex >= 0 ? Number(cols[volumeIndex]) : 0
      };

      if (
        !Number.isFinite(candle.open) ||
        !Number.isFinite(candle.high) ||
        !Number.isFinite(candle.low) ||
        !Number.isFinite(candle.close)
      ) return null;

      return candle;
    }).filter(Boolean);
  }

  async function getStooqCandles(symbol, days = 365) {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - days);

    const format = date => date.toISOString().slice(0, 10);

    const url =
      `${STOOQ}?s=${encodeURIComponent(symbol)}` +
      `&d1=${format(start)}&d2=${format(end)}&i=d`;

    const csv = await fetchText(url);
    const candles = parseStooqCSV(csv);

    if (!candles.length) {
      throw new Error("Источник не вернул свечи для " + symbol);
    }

    return candles;
  }

  function getBinanceInterval(days) {
    if (days <= 1) return { interval: "15m", limit: 96 };
    if (days <= 7) return { interval: "1h", limit: 168 };
    if (days <= 30) return { interval: "4h", limit: 180 };
    if (days <= 90) return { interval: "1d", limit: 90 };
    if (days <= 365) return { interval: "1d", limit: 365 };
    return { interval: "1w", limit: 500 };
  }

  async function getCandles(asset, period = 7) {
    const config = ASSETS[asset];

    if (!config) throw new Error("Неизвестный актив: " + asset);

    const days = period === "max" ? 1500 : Number(period);
    const cacheKey = `candles:${asset}:${period}`;

    return cached(cacheKey, 60 * 1000, async () => {
      if (config.type === "crypto") {
        const settings = getBinanceInterval(days);
        const candles = await getBinanceCandles(
          config.symbol,
          settings.interval,
          settings.limit
        );

        return {
          candles,
          source: "Binance",
          pair: config.pair
        };
      }

      if (config.type === "index" || config.type === "commodity") {
        const candles = await getStooqCandles(config.stooq, days);

        return {
          candles,
          source: "Stooq",
          pair: config.pair
        };
      }

      if (config.type === "forex") {
        const candles = await getForexCandles(days);

        return {
          candles,
          source: "Frankfurter",
          pair: config.pair
        };
      }

      throw new Error("Тип данных не поддерживается");
    });
  }

  async function getForexCandles(days) {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - Math.min(days, 365));

    const url =
      `${FX}/${start.toISOString().slice(0, 10)}..` +
      `${end.toISOString().slice(0, 10)}?from=EUR&to=USD`;

    const json = await fetchJSON(url);
    const rates = json.rates || {};

    const points = Object.entries(rates)
      .map(([date, value]) => ({
        date,
        close: Number(value.USD)
      }))
      .filter(item => Number.isFinite(item.close))
      .sort((a, b) => a.date.localeCompare(b.date));

    return points.map((point, index) => {
      const previous = points[index - 1]?.close ?? point.close;

      return {
        time: Math.floor(new Date(point.date + "T00:00:00Z").getTime() / 1000),
        open: previous,
        high: Math.max(previous, point.close),
        low: Math.min(previous, point.close),
        close: point.close,
        volume: 0
      };
    });
  }

  async function getLatestForex() {
    return cached("forex-latest", 60 * 60 * 1000, async () => {
      return fetchJSON(`${FX}/latest?from=EUR`);
    });
  }

  async function convertCurrency(amount, from, to) {
    const value = Number(amount);

    if (!Number.isFinite(value) || value < 0) {
      throw new Error("Введите корректную сумму");
    }

    if (from === to) {
      return { amount: value, rate: 1, result: value };
    }

    const url = `${FX}/latest?amount=${value}&from=${from}&to=${to}`;
    const json = await fetchJSON(url);
    const result = Number(json.rates?.[to]);

    if (!Number.isFinite(result)) {
      throw new Error("Курс валюты недоступен");
    }

    return {
      amount: value,
      rate: result / (value || 1),
      result,
      date: json.date
    };
  }

  async function getNews() {
    return cached("financial-news", 10 * 60 * 1000, async () => {
      const query = encodeURIComponent(
        '(economy OR financial markets OR stock market OR central bank)'
      );

      const url =
        "https://api.gdeltproject.org/api/v2/doc/doc" +
        `?query=${query}&mode=ArtList&format=json&sort=DateDesc&maxrecords=15`;

      const json = await fetchJSON(url);
      return (json.articles || []).map(article => ({
        title: article.title || "Financial news",
        url: article.url || "",
        source: article.domain || "News",
        date: article.seendate || ""
      }));
    });
  }

  return {
    COUNTRY_CODES,
    COUNTRY_NAMES,
    INDICATORS,
    REGIONS,
    ASSETS,
    getCountry,
    getCountries,
    getWorldEconomy,
    getAllCountryGDP,
    getCryptoMarkets,
    getCandles,
    getLatestForex,
    convertCurrency,
    getNews
  };
})();
