
"use strict";

(() => {
  const API = Object.freeze({
    fx: "https://api.frankfurter.dev/v1",
    btc: "https://api.coinpaprika.com/v1",
    nbp: "https://api.nbp.pl/api",
    worldBank: "https://api.worldbank.org/v2"
  });

  const CURRENCIES = Object.freeze([
    "USD", "EUR", "GBP", "PLN", "CHF", "JPY", "CAD", "AUD",
    "NZD", "CNY", "INR", "SEK", "NOK", "DKK", "CZK", "HUF",
    "RON", "TRY", "BRL", "MXN", "ZAR", "SGD", "HKD", "KRW",
    "THB", "IDR", "MYR", "PHP", "ILS", "ISK", "BGN"
  ]);

  const INDICATORS = Object.freeze({
    gdpGrowth: "NY.GDP.MKTP.KD.ZG",
    inflation: "FP.CPI.TOTL.ZG",
    unemployment: "SL.UEM.TOTL.ZS",
    gdpPerCapita: "NY.GDP.PCAP.CD"
  });

  const COUNTRY_NAMES = Object.freeze({
    USA: "United States",
    POL: "Poland",
    GBR: "United Kingdom",
    DEU: "Germany",
    FRA: "France",
    JPN: "Japan",
    CHN: "China",
    IND: "India",
    CHE: "Switzerland",
    CAN: "Canada",
    BRA: "Brazil",
    AUS: "Australia",
    ITA: "Italy",
    ESP: "Spain",
    NLD: "Netherlands",
    SWE: "Sweden",
    NOR: "Norway",
    UKR: "Ukraine",
    RUS: "Russia",
    MEX: "Mexico",
    ZAF: "South Africa",
    ARG: "Argentina",
    KOR: "South Korea",
    TUR: "Türkiye",
    NZL: "New Zealand",
    IRL: "Ireland",
    PRT: "Portugal",
    BEL: "Belgium",
    AUT: "Austria",
    DNK: "Denmark",
    FIN: "Finland",
    GRC: "Greece",
    ROU: "Romania",
    CZE: "Czechia",
    HUN: "Hungary",
    CHL: "Chile",
    COL: "Colombia",
    PER: "Peru",
    PAK: "Pakistan",
    THA: "Thailand",
    VNM: "Vietnam",
    MYS: "Malaysia",
    SGP: "Singapore",
    SAU: "Saudi Arabia",
    EGY: "Egypt",
    NGA: "Nigeria"
  });

  const COUNTRY_ALIASES = Object.freeze({
    "United States of America": "USA",
    "United States": "USA",
    "Russian Federation": "RUS",
    "Russia": "RUS",
    "South Korea": "KOR",
    "Republic of Korea": "KOR",
    "Türkiye": "TUR",
    "Turkey": "TUR",
    "Czech Republic": "CZE",
    "Iran": null,
    "Democratic Republic of the Congo": null,
    "Republic of the Congo": null
  });

  async function request(url, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeout || 15000);

    try {
      const response = await fetch(url, {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} — ${response.statusText || "Request failed"}`);
      }

      return await response.json();
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("Request timed out. Check your connection.");
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  function number(value) {
    const result = Number(value);
    return Number.isFinite(result) ? result : null;
  }

  function formatMoney(value, currency = "USD", maximumFractionDigits = 2) {
    if (!Number.isFinite(Number(value))) return "—";

    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits
      }).format(Number(value));
    } catch {
      return `${Number(value).toLocaleString("en-US", {
        maximumFractionDigits
      })} ${currency}`;
    }
  }

  function formatCompact(value, currency = "USD") {
    if (!Number.isFinite(Number(value))) return "—";

    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        notation: "compact",
        maximumFractionDigits: 2
      }).format(Number(value));
    } catch {
      return formatMoney(value, currency, 0);
    }
  }

  function formatPercent(value, digits = 2) {
    return Number.isFinite(Number(value))
      ? `${Number(value).toFixed(digits)}%`
      : "—";
  }

  function dateLabel(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);

    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC"
    }).format(date);
  }

  async function getExchangeRates(base = "EUR") {
    const symbols = CURRENCIES.filter(code => code !== base).join(",");
    const data = await request(
      `${API.fx}/latest?base=${encodeURIComponent(base)}&symbols=${encodeURIComponent(symbols)}`
    );

    if (!data || !data.rates || typeof data.rates !== "object") {
      throw new Error("Exchange-rate source returned an unexpected response.");
    }

    return {
      base: data.base || base,
      date: data.date || null,
      rates: { [data.base || base]: 1, ...data.rates }
    };
  }

  async function getBitcoin() {
    const data = await request(`${API.btc}/tickers/btc-bitcoin`);

    if (!data || !data.quotes || !data.quotes.USD) {
      throw new Error("Bitcoin source did not return USD market data.");
    }

    const usd = data.quotes.USD;

    return {
      id: data.id,
      name: data.name,
      symbol: data.symbol,
      rank: number(data.rank),
      price: number(usd.price),
      marketCap: number(usd.market_cap),
      volume24h: number(usd.volume_24h),
      change24h: number(usd.percent_change_24h),
      change7d: number(usd.percent_change_7d),
      updatedAt: data.last_updated || null
    };
  }

  async function getBitcoinHistory(days = 30) {
    const safeDays = Math.min(365, Math.max(7, Number(days) || 30));
    const end = new Date();
    const start = new Date(end.getTime() - safeDays * 86400000);

    const startText = start.toISOString().slice(0, 10);
    const endText = end.toISOString().slice(0, 10);

    const url =
      `${API.btc}/tickers/btc-bitcoin/historical` +
      `?start=${startText}&end=${endText}&interval=1d&quote=usd`;

    const data = await request(url);

    if (!Array.isArray(data)) {
      throw new Error("Bitcoin history is unavailable.");
    }

    return data
      .map(item => ({
        date: item.timestamp,
        price: number(item.price)
      }))
      .filter(item => item.date && item.price !== null)
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  }

  async function getGoldHistory(days = 30) {
    const safeDays = Math.min(90, Math.max(1, Number(days) || 30));
    const data = await request(
      `${API.nbp}/cenyzlota/last/${safeDays}/?format=json`
    );

    if (!Array.isArray(data)) {
      throw new Error("The NBP gold source returned unexpected data.");
    }

    return data
      .map(item => ({
        date: item.data,
        price: number(item.cena)
      }))
      .filter(item => item.date && item.price !== null)
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  }

  async function getWorldBankIndicator(countryCode, indicatorCode, years = 10) {
    const startYear = new Date().getUTCFullYear() - Math.max(1, years);
    const endYear = new Date().getUTCFullYear();

    const url =
      `${API.worldBank}/country/${encodeURIComponent(countryCode)}` +
      `/indicator/${encodeURIComponent(indicatorCode)}` +
      `?format=json&per_page=100&date=${startYear}:${endYear}`;

    const data = await request(url);

    if (!Array.isArray(data) || !Array.isArray(data[1])) {
      throw new Error("World Bank indicator data is unavailable.");
    }

    return data[1]
      .filter(item => item.value !== null)
      .map(item => ({
        year: Number(item.date),
        value: number(item.value)
      }))
      .filter(item => Number.isFinite(item.year) && item.value !== null)
      .sort((a, b) => a.year - b.year);
  }

  async function getCountryProfile(countryCode) {
    const codes = Object.values(INDICATORS);

    const results = await Promise.allSettled(
      codes.map(code => getWorldBankIndicator(countryCode, code, 10))
    );

    const keys = Object.keys(INDICATORS);
    const profile = {};

    results.forEach((result, index) => {
      const key = keys[index];
      profile[key] = result.status === "fulfilled" ? result.value : [];
    });

    const latest = {};

    for (const key of keys) {
      const values = profile[key];
      latest[key] = values.length ? values[values.length - 1] : null;
    }

    return {
      code: countryCode,
      name: COUNTRY_NAMES[countryCode] || countryCode,
      indicators: profile,
      latest
    };
  }

  async function getGoldLatest() {
    const data = await request(`${API.nbp}/cenyzlota/last/2/?format=json`);

    if (!Array.isArray(data) || !data.length) {
      throw new Error("Latest NBP gold price is unavailable.");
    }

    const latest = data[data.length - 1];
    const previous = data.length > 1 ? data[data.length - 2] : null;

    return {
      price: number(latest.cena),
      date: latest.data,
      previousPrice: previous ? number(previous.cena) : null,
      change: previous && number(previous.cena) !== null
        ? number(latest.cena) - number(previous.cena)
        : null
    };
  }

  function getCountryCodeByName(name) {
    if (!name) return null;
    if (COUNTRY_ALIASES[name] !== undefined) return COUNTRY_ALIASES[name];

    const found = Object.entries(COUNTRY_NAMES).find(
      ([, countryName]) => countryName.toLowerCase() === name.toLowerCase()
    );

    return found ? found[0] : null;
  }

  window.ArchiveData = Object.freeze({
    API,
    CURRENCIES,
    INDICATORS,
    COUNTRY_NAMES,
    request,
    number,
    formatMoney,
    formatCompact,
    formatPercent,
    dateLabel,
    getExchangeRates,
    getBitcoin,
    getBitcoinHistory,
    getGoldHistory,
    getGoldLatest,
    getWorldBankIndicator,
    getCountryProfile,
    getCountryCodeByName
  });
})();

