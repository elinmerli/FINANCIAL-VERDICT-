"use strict";

(() => {
  const CACHE = new Map();

  const FALLBACK = {
    crypto: [
      { id: "bitcoin", name: "Bitcoin", symbol: "BTC", price: 0, change: 0 },
      { id: "ethereum", name: "Ethereum", symbol: "ETH", price: 0, change: 0 },
      { id: "solana", name: "Solana", symbol: "SOL", price: 0, change: 0 },
      { id: "binancecoin", name: "BNB", symbol: "BNB", price: 0, change: 0 },
      { id: "ripple", name: "XRP", symbol: "XRP", price: 0, change: 0 },
      { id: "dogecoin", name: "Dogecoin", symbol: "DOGE", price: 0, change: 0 }
    ],
    countries: [
      { code: "USA", name: "United States", region: "Americas" },
      { code: "CHN", name: "China", region: "Asia" },
      { code: "DEU", name: "Germany", region: "Europe" },
      { code: "JPN", name: "Japan", region: "Asia" },
      { code: "IND", name: "India", region: "Asia" },
      { code: "GBR", name: "United Kingdom", region: "Europe" },
      { code: "FRA", name: "France", region: "Europe" },
      { code: "BRA", name: "Brazil", region: "Americas" },
      { code: "CAN", name: "Canada", region: "Americas" },
      { code: "ITA", name: "Italy", region: "Europe" },
      { code: "KOR", name: "South Korea", region: "Asia" },
      { code: "AUS", name: "Australia", region: "Asia Pacific" },
      { code: "RUS", name: "Russia", region: "Europe & Asia" },
      { code: "MEX", name: "Mexico", region: "Americas" },
      { code: "ESP", name: "Spain", region: "Europe" },
      { code: "IDN", name: "Indonesia", region: "Asia" },
      { code: "TUR", name: "Türkiye", region: "Europe & Asia" },
      { code: "SAU", name: "Saudi Arabia", region: "Middle East" },
      { code: "NLD", name: "Netherlands", region: "Europe" },
      { code: "CHE", name: "Switzerland", region: "Europe" }
    ]
  };

  async function request(url, options = {}) {
    const key = url;
    const maxAge = options.maxAge ?? 60000;
    const cached = CACHE.get(key);

    if (cached && Date.now() - cached.time < maxAge) {
      return cached.value;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        cache: "no-store",
        headers: { Accept: "application/json" }
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const value = await response.json();
      CACHE.set(key, { value, time: Date.now() });
      return value;
    } finally {
      clearTimeout(timer);
    }
  }

  function number(value, digits = 2) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";

    return n.toLocaleString("en-US", {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits
    });
  }

  function money(value, currency = "USD", digits = 2) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";

    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits: digits
      }).format(n);
    } catch {
      return `${currency} ${number(n, digits)}`;
    }
  }

  function signed(value, digits = 2) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return `${n > 0 ? "+" : ""}${number(n, digits)}%`;
  }

  async function getCrypto() {
    const ids = FALLBACK.crypto.map(item => item.id).join(",");
    const url =
      "https://api.coingecko.com/api/v3/coins/markets" +
      `?vs_currency=usd&ids=${ids}&order=market_cap_desc&per_page=20&page=1&sparkline=true` +
      "&price_change_percentage=24h";

    try {
      const rows = await request(url, { maxAge: 60000 });
      return rows.map(row => ({
        id: row.id,
        name: row.name,
        symbol: String(row.symbol || "").toUpperCase(),
        price: Number(row.current_price) || 0,
        change: Number(row.price_change_percentage_24h) || 0,
        marketCap: Number(row.market_cap) || 0,
        volume: Number(row.total_volume) || 0,
        image: row.image || "",
        history: row.sparkline_in_7d?.price || []
      }));
    } catch (error) {
      console.warn("Crypto data unavailable:", error);
      return FALLBACK.crypto;
    }
  }

  async function getRates(base = "USD") {
    const url = `https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}`;

    try {
      const data = await request(url, { maxAge: 900000 });
      return {
        base: data.base,
        date: data.date,
        rates: data.rates || {}
      };
    } catch (error) {
      console.warn("FX data unavailable:", error);
      return {
        base,
        date: null,
        rates: {
          EUR: 0.92, GBP: 0.79, JPY: 150,
          CHF: 0.88, CAD: 1.36, AUD: 1.52,
          PLN: 4.0, CNY: 7.2
        }
      };
    }
  }

  async function convert(amount, from, to) {
    const value = Number(amount);
    if (!Number.isFinite(value)) return null;
    if (from === to) return value;

    const data = await getRates(from);
    const rate = Number(data.rates[to]);
    return Number.isFinite(rate) ? value * rate : null;
  }

  async function getCountry(code) {
    const indicators = {
      gdp: "NY.GDP.MKTP.CD",
      growth: "NY.GDP.MKTP.KD.ZG",
      inflation: "FP.CPI.TOTL.ZG",
      population: "SP.POP.TOTL",
      unemployment: "SL.UEM.TOTL.ZS",
      trade: "NE.TRD.GNFS.ZS"
    };

    const result = {
      code,
      name: FALLBACK.countries.find(c => c.code === code)?.name || code,
      gdp: null,
      growth: null,
      inflation: null,
      population: null,
      unemployment: null,
      trade: null,
      year: null
    };

    const entries = Object.entries(indicators);

    await Promise.all(entries.map(async ([key, indicator]) => {
      const url =
        `https://api.worldbank.org/v2/country/${code}/indicator/${indicator}` +
        "?format=json&mrv=5&per_page=5";

      try {
        const data = await request(url, { maxAge: 86400000 });
        const rows = Array.isArray(data?.[1]) ? data[1] : [];
        const latest = rows.find(row => row.value !== null);

        if (latest) {
          result[key] = Number(latest.value);
          result.year = Math.max(Number(result.year) || 0, Number(latest.date) || 0);
        }
      } catch (error) {
        console.warn(`World Bank ${code}/${key}:`, error);
      }
    }));

    return result;
  }

  async function getWorld() {
    const world = await getCountry("WLD");
    return world;
  }

  async function getCountryList() {
    try {
      const data = await request(
        "https://api.worldbank.org/v2/country?format=json&per_page=300",
        { maxAge: 86400000 }
      );

      return (data?.[1] || [])
        .filter(c => c.region?.id !== "NA")
        .map(c => ({
          code: c.id,
          name: c.name,
          region: c.region?.value || "Other"
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch (error) {
      console.warn("Country list unavailable:", error);
      return FALLBACK.countries;
    }
  }

  async function getHistory(asset, days = 30) {
    const coin = {
      BTC: "bitcoin",
      ETH: "ethereum",
      SOL: "solana",
      BNB: "binancecoin",
      XRP: "ripple",
      DOGE: "dogecoin"
    }[String(asset).toUpperCase()] || "bitcoin";

    try {
      const data = await request(
        `https://api.coingecko.com/api/v3/coins/${coin}/market_chart?vs_currency=usd&days=${days}`,
        { maxAge: 60000 }
      );

      return (data.prices || []).map(([time, price]) => ({
        time,
        value: Number(price)
      }));
    } catch (error) {
      console.warn("Historical data unavailable:", error);
      return [];
    }
  }

  async function getMarketSnapshot() {
    const crypto = await getCrypto();
    const rates = await getRates("USD");

    return {
      crypto,
      rates,
      updated: new Date().toISOString()
    };
  }

  window.ArchiveData = {
    request,
    number,
    money,
    signed,
    getCrypto,
    getRates,
    convert,
    getCountry,
    getCountryList,
    getWorld,
    getHistory,
    getMarketSnapshot,
    fallbackCountries: FALLBACK.countries
  };
})();
