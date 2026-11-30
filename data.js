"use strict";

(() => {
  const NBP_API = "https://api.nbp.pl/api";
  const COINGECKO_API = "https://api.coingecko.com/api/v3";
  const WORLD_BANK_API = "https://api.worldbank.org/v2";

  const cache = new Map();

  async function request(url, cacheKey = url, ttl = 60000) {
    const saved = cache.get(cacheKey);

    if (saved && Date.now() - saved.time < ttl) {
      return saved.data;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      cache.set(cacheKey, { data, time: Date.now() });
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function getFx() {
    const tables = await Promise.all(
      ["A", "B"].map(table =>
        request(
          `${NBP_API}/exchangerates/tables/${table}/?format=json`,
          `nbp-${table}`,
          15 * 60 * 1000
        )
      )
    );

    const result = {};

    for (const table of tables) {
      for (const rate of table[0].rates || []) {
        result[rate.code] = {
          code: rate.code,
          name: rate.currency,
          rate: Number(rate.mid ?? rate.bid ?? rate.ask),
          table: table[0].table,
          date: table[0].effectiveDate
        };
      }
    }

    return result;
  }

  async function getGold() {
    const rows = await request(
      `${NBP_API}/cenyzlota/?format=json`,
      "nbp-gold",
      60 * 60 * 1000
    );

    if (!Array.isArray(rows) || !rows.length) {
      throw new Error("NBP не вернул данные о золоте.");
    }

    const latest = rows[rows.length - 1];

    return {
      pricePLN: Number(latest.cena),
      date: latest.data
    };
  }

  async function getBitcoin() {
    const data = await request(
      `${COINGECKO_API}/simple/price?ids=bitcoin&vs_currencies=usd,eur,pln&include_24hr_change=true&include_market_cap=true&include_24hr_vol=true`,
      "bitcoin-price",
      60 * 1000
    );

    const btc = data.bitcoin;

    if (!btc) {
      throw new Error("CoinGecko не вернул цену Bitcoin.");
    }

    return {
      usd: Number(btc.usd),
      eur: Number(btc.eur),
      pln: Number(btc.pln),
      change24h: Number(btc.usd_24h_change),
      marketCap: Number(btc.usd_market_cap),
      volume24h: Number(btc.usd_24h_vol),
      updatedAt: new Date().toISOString()
    };
  }

  async function getBitcoinHistory(days = 30, currency = "usd") {
    const allowed = ["1", "7", "30", "90", "365", "max"];
    const period = allowed.includes(String(days)) ? String(days) : "30";

    const url =
      `${COINGECKO_API}/coins/bitcoin/market_chart` +
      `?vs_currency=${encodeURIComponent(currency)}` +
      `&days=${encodeURIComponent(period)}`;

    const data = await request(
      url,
      `btc-history-${period}-${currency}`,
      5 * 60 * 1000
    );

    return (data.prices || []).map(([timestamp, price]) => ({
      time: Number(timestamp),
      date: new Date(timestamp),
      price: Number(price)
    }));
  }

  async function getEconomy(countryCode = "POL") {
    const indicators = {
      gdpGrowth: "NY.GDP.MKTP.KD.ZG",
      inflation: "FP.CPI.TOTL.ZG",
      unemployment: "SL.UEM.TOTL.ZS",
      gdp: "NY.GDP.MKTP.CD",
      population: "SP.POP.TOTL"
    };

    const entries = await Promise.all(
      Object.entries(indicators).map(async ([key, indicator]) => {
        const url =
          `${WORLD_BANK_API}/country/${encodeURIComponent(countryCode)}` +
          `/indicator/${indicator}?format=json&per_page=10`;

        try {
          const response = await request(
            url,
            `wb-${countryCode}-${indicator}`,
            24 * 60 * 60 * 1000
          );

          const rows = response?.[1] || [];
          const latest = rows.find(row => row.value !== null);

          return [
            key,
            latest
              ? {
                  value: Number(latest.value),
                  year: latest.date
                }
              : null
          ];
        } catch (error) {
          console.warn(`World Bank: ${key}`, error);
          return [key, null];
        }
      })
    );

    return Object.fromEntries(entries);
  }

  function convert(amount, from, to, rates) {
    const value = Number(amount);

    if (!Number.isFinite(value)) {
      throw new Error("Укажи корректную сумму.");
    }

    if (from === to) return value;

    if (from === "PLN" && rates[to]) {
      return value / rates[to].rate;
    }

    if (to === "PLN" && rates[from]) {
      return value * rates[from].rate;
    }

    if (rates[from] && rates[to]) {
      return (value * rates[from].rate) / rates[to].rate;
    }

    throw new Error(`Нет курса для ${from} или ${to}.`);
  }

  function format(value, currency = "USD", maximumFractionDigits = 2) {
    const number = Number(value);

    if (!Number.isFinite(number)) return "—";

    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits
      }).format(number);
    } catch {
      return `${number.toLocaleString("en-US", {
        maximumFractionDigits
      })} ${currency}`;
    }
  }

  function formatNumber(value, maximumFractionDigits = 2) {
    const number = Number(value);

    if (!Number.isFinite(number)) return "—";

    return new Intl.NumberFormat("en-US", {
      maximumFractionDigits
    }).format(number);
  }

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  window.ArchiveData = Object.freeze({
    getFx,
    getGold,
    getBitcoin,
    getBitcoinHistory,
    getEconomy,
    convert,
    format,
    formatNumber,
    formatDate
  });
})();
