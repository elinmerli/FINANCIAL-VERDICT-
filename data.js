"use strict";

(() => {
  const NBP = "https://api.nbp.pl/api";
  const COINGECKO = "https://api.coingecko.com/api/v3";
  const WORLD_BANK = "https://api.worldbank.org/v2";
  const BINANCE = "https://api.binance.com/api/v3";

  const cache = new Map();

  async function fetchJSON(url, cacheKey = url, ttl = 60000) {
    const cached = cache.get(cacheKey);

    if (cached && Date.now() - cached.time < ttl) {
      return cached.data;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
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
      ["A", "B"].map(async table => {
        const data = await fetchJSON(
          `${NBP}/exchangerates/tables/${table}/?format=json`,
          `nbp-table-${table}`,
          15 * 60 * 1000
        );
        return data[0];
      })
    );

    const rates = {
      PLN: {
        code: "PLN",
        name: "Polski złoty",
        rate: 1,
        date: tables[0]?.effectiveDate || ""
      }
    };

    for (const table of tables) {
      for (const item of table.rates || []) {
        const value = Number(item.mid ?? item.bid ?? item.ask);

        if (!Number.isFinite(value)) continue;

        rates[item.code] = {
          code: item.code,
          name: item.currency,
          rate: value,
          date: table.effectiveDate,
          table: table.table
        };
      }
    }

    return rates;
  }

  async function getGold() {
    const rows = await fetchJSON(
      `${NBP}/cenyzlota/?format=json`,
      "nbp-gold",
      60 * 60 * 1000
    );

    if (!Array.isArray(rows) || !rows.length) {
      throw new Error("Нет опубликованной цены золота.");
    }

    const latest = rows[rows.length - 1];

    return {
      pricePLN: Number(latest.cena),
      date: latest.data
    };
  }

  async function getBitcoin() {
    try {
      const data = await fetchJSON(
        `${COINGECKO}/simple/price?ids=bitcoin&vs_currencies=usd,eur,pln&include_24hr_change=true&include_market_cap=true&include_24hr_vol=true`,
        "bitcoin-price",
        60000
      );

      const btc = data.bitcoin;

      if (!btc || !Number.isFinite(Number(btc.usd))) {
        throw new Error("CoinGecko вернул неполные данные.");
      }

      return {
        usd: Number(btc.usd),
        eur: Number(btc.eur),
        pln: Number(btc.pln),
        change24h: Number(btc.usd_24h_change),
        marketCap: Number(btc.usd_market_cap),
        volume24h: Number(btc.usd_24h_vol),
        source: "CoinGecko",
        updatedAt: new Date().toISOString()
      };
    } catch (primaryError) {
      const ticker = await fetchJSON(
        `${BINANCE}/ticker/24hr?symbol=BTCUSDT`,
        "binance-btc-ticker",
        30000
      );

      let usdToPln = null;

      try {
        const rates = await getFx();
        usdToPln = rates.USD?.rate || null;
      } catch {
        // Цена USD останется доступной даже без курса PLN.
      }

      return {
        usd: Number(ticker.lastPrice),
        eur: null,
        pln: usdToPln ? Number(ticker.lastPrice) * usdToPln : null,
        change24h: Number(ticker.priceChangePercent),
        marketCap: null,
        volume24h: Number(ticker.quoteVolume),
        source: "Binance",
        updatedAt: new Date().toISOString()
      };
    }
  }

  async function getEthereum() {
    const ticker = await fetchJSON(
      `${BINANCE}/ticker/24hr?symbol=ETHUSDT`,
      "binance-eth-ticker",
      60000
    );

    return {
      usd: Number(ticker.lastPrice),
      change24h: Number(ticker.priceChangePercent),
      volume24h: Number(ticker.quoteVolume)
    };
  }

  async function getBitcoinHistory(days = "30") {
    const allowed = ["1", "7", "30", "90", "365", "max"];
    const period = allowed.includes(String(days)) ? String(days) : "30";

    try {
      const data = await fetchJSON(
        `${COINGECKO}/coins/bitcoin/market_chart?vs_currency=usd&days=${period}`,
        `btc-history-${period}`,
        3 * 60 * 1000
      );

      if (!Array.isArray(data.prices) || !data.prices.length) {
        throw new Error("CoinGecko не вернул историю.");
      }

      return data.prices.map(([time, price]) => ({
        time: Number(time),
        price: Number(price)
      }));
    } catch (error) {
      const interval = period === "1" ? "5m" : "1d";

      let limit;

      if (period === "1") limit = 288;
      else if (period === "7") limit = 7;
      else if (period === "30") limit = 30;
      else if (period === "90") limit = 90;
      else if (period === "365") limit = 365;
      else limit = 1000;

      const rows = await fetchJSON(
        `${BINANCE}/klines?symbol=BTCUSDT&interval=${interval}&limit=${limit}`,
        `binance-btc-history-${period}`,
        3 * 60 * 1000
      );

      return rows.map(row => ({
        time: Number(row[0]),
        price: Number(row[4])
      }));
    }
  }

  const INDICATORS = {
    inflation: "FP.CPI.TOTL.ZG",
    gdpGrowth: "NY.GDP.MKTP.KD.ZG",
    unemployment: "SL.UEM.TOTL.ZS",
    gdp: "NY.GDP.MKTP.CD",
    population: "SP.POP.TOTL"
  };

  async function getEconomy(countryCode = "PL") {
    const result = {};

    await Promise.all(
      Object.entries(INDICATORS).map(async ([key, indicator]) => {
        try {
          const data = await fetchJSON(
            `${WORLD_BANK}/country/${encodeURIComponent(countryCode)}/indicator/${indicator}?format=json&per_page=20`,
            `worldbank-${countryCode}-${indicator}`,
            24 * 60 * 60 * 1000
          );

          const rows = data?.[1] || [];
          const latest = rows.find(row => row.value !== null);

          result[key] = latest
            ? {
                value: Number(latest.value),
                year: latest.date
              }
            : null;
        } catch (error) {
          console.warn(`World Bank ${key}:`, error);
          result[key] = null;
        }
      })
    );

    return result;
  }

  function convert(amount, from, to, rates) {
    const value = Number(amount);

    if (!Number.isFinite(value)) {
      throw new Error("Некорректная сумма.");
    }

    const fromRate = from === "PLN" ? 1 : rates[from]?.rate;
    const toRate = to === "PLN" ? 1 : rates[to]?.rate;

    if (!Number.isFinite(fromRate) || !Number.isFinite(toRate)) {
      throw new Error("Курс одной из валют пока недоступен.");
    }

    return value * fromRate / toRate;
  }

  function format(value, currency = "USD", digits = 2) {
    const number = Number(value);

    if (!Number.isFinite(number)) return "—";

    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits: digits
      }).format(number);
    } catch {
      return `${number.toLocaleString("en-US", {
        maximumFractionDigits: digits
      })} ${currency}`;
    }
  }

  function formatNumber(value, digits = 2) {
    const number = Number(value);

    if (!Number.isFinite(number)) return "—";

    return new Intl.NumberFormat("en-US", {
      maximumFractionDigits: digits
    }).format(number);
  }

  window.ArchiveData = Object.freeze({
    getFx,
    getGold,
    getBitcoin,
    getEthereum,
    getBitcoinHistory,
    getEconomy,
    convert,
    format,
    formatNumber
  });
})();
