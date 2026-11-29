// js/data.js

import { CONFIG, fetchJSON, daysAgo } from "./config.js";

export const store = {
  currencies: {},
  rates: {},
  ratesDate: null,

  bitcoin: null,
  bitcoinHistory: [],

  gold: null,
  goldHistory: [],

  exchanges: [],

  lastUpdated: {},
  errors: {}
};

async function loadSource(name, callback) {
  try {
    const result = await callback();
    store.lastUpdated[name] = new Date().toISOString();
    delete store.errors[name];
    return result;
  } catch (error) {
    store.errors[name] = error.message || "Unknown error";
    throw error;
  }
}

// CURRENCY RATES
export async function loadCurrencies() {
  return loadSource("currencies", async () => {
    const [currencies, latest] = await Promise.all([
      fetchJSON(`${CONFIG.api.frankfurter}/currencies`),
      fetchJSON(`${CONFIG.api.frankfurter}/latest?base=USD`)
    ]);

    if (!latest || !latest.rates) {
      throw new Error("Currency provider returned no rates.");
    }

    store.currencies = currencies;
    store.rates = { ...latest.rates, USD: 1 };
    store.ratesDate = latest.date;

    return {
      currencies: store.currencies,
      rates: store.rates,
      date: store.ratesDate
    };
  });
}

export function convertCurrency(amount, from, to) {
  const value = Number(amount);

  if (!Number.isFinite(value) || value < 0) {
    throw new Error("Enter a valid non-negative amount.");
  }

  const fromRate = from === "USD" ? 1 : store.rates[from];
  const toRate = to === "USD" ? 1 : store.rates[to];

  if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || fromRate <= 0) {
    throw new Error("The selected exchange rate is unavailable.");
  }

  return value / fromRate * toRate;
}

// BITCOIN
export async function loadBitcoin() {
  return loadSource("bitcoin", async () => {
    const ticker = await fetchJSON(
      `${CONFIG.api.coinpaprika}/tickers/btc-bitcoin`
    );

    const quote = ticker?.quotes?.USD;
    if (!quote || !Number.isFinite(Number(quote.price))) {
      throw new Error("Bitcoin price is unavailable.");
    }

    store.bitcoin = {
      price: Number(quote.price),
      change24h: Number(quote.percent_change_24h),
      marketCap: Number(quote.market_cap),
      volume24h: Number(quote.volume_24h),
      updated: ticker.last_updated
    };

    return store.bitcoin;
  });
}

export async function loadBitcoinHistory(days = CONFIG.defaults.bitcoinHistoryDays) {
  return loadSource("bitcoinHistory", async () => {
    const start = daysAgo(days);
    const url =
      `${CONFIG.api.coinpaprika}/tickers/btc-bitcoin/historical` +
      `?start=${start}&interval=1d`;

    const result = await fetchJSON(url);

    if (!Array.isArray(result)) {
      throw new Error("Bitcoin history is unavailable.");
    }

    store.bitcoinHistory = result
      .filter(item => Number.isFinite(Number(item.price)) && item.timestamp)
      .map(item => ({
        date: item.timestamp.slice(0, 10),
        timestamp: item.timestamp,
        price: Number(item.price)
      }));

    return store.bitcoinHistory;
  });
}

// GOLD — POLISH NATIONAL BANK
export async function loadGold() {
  return loadSource("gold", async () => {
    const result = await fetchJSON(
      `${CONFIG.api.nbp}/cenyzlota/?format=json`
    );

    if (!Array.isArray(result) || !result[0]) {
      throw new Error("NBP gold price is unavailable.");
    }

    store.gold = {
      price: Number(result[0].cena),
      date: result[0].data,
      currency: "PLN",
      unit: "gram"
    };

    return store.gold;
  });
}

export async function loadGoldHistory(days = CONFIG.defaults.goldHistoryDays) {
  return loadSource("goldHistory", async () => {
    const url =
      `${CONFIG.api.nbp}/cenyzlota/last/${days}/?format=json`;

    const result = await fetchJSON(url);

    if (!Array.isArray(result)) {
      throw new Error("NBP gold history is unavailable.");
    }

    store.goldHistory = result
      .filter(item => Number.isFinite(Number(item.cena)))
      .map(item => ({
        date: item.data,
        price: Number(item.cena)
      }));

    return store.goldHistory;
  });
}

// WORLD BANK
export async function loadCountryEconomy(countryCode = "USA") {
  return loadSource(`economy-${countryCode}`, async () => {
    const indicators = CONFIG.indicators;

    const requests = Object.entries(indicators).map(async ([key, indicator]) => {
      const url =
        `${CONFIG.api.worldBank}/country/${encodeURIComponent(countryCode)}` +
        `/indicator/${indicator}?format=json&per_page=20`;

      const response = await fetchJSON(url);
      const rows = Array.isArray(response?.[1]) ? response[1] : [];

      const observation = rows.find(row =>
        row.value !== null && Number.isFinite(Number(row.value))
      );

      return [
        key,
        observation
          ? { value: Number(observation.value), year: observation.date }
          : null
      ];
    });

    const values = await Promise.all(requests);

    return Object.fromEntries(values);
  });
}

// EXCHANGE DIRECTORY
export async function loadExchanges() {
  return loadSource("exchanges", async () => {
    const result = await fetchJSON(
      `${CONFIG.api.coinpaprika}/exchanges`
    );

    if (!Array.isArray(result)) {
      throw new Error("Exchange directory is unavailable.");
    }

    store.exchanges = result;
    return result;
  });
}

// INITIAL DATA LOAD
export async function loadInitialData() {
  const tasks = [
    ["currencies", loadCurrencies],
    ["bitcoin", loadBitcoin],
    ["bitcoinHistory", loadBitcoinHistory],
    ["gold", loadGold],
    ["goldHistory", loadGoldHistory],
    ["economy", () => loadCountryEconomy("USA")],
    ["exchanges", loadExchanges]
  ];

  const results = await Promise.allSettled(
    tasks.map(async ([name, task]) => {
      await task();
      return name;
    })
  );

  return results.map((result, index) => ({
    name: tasks[index][0],
    ok: result.status === "fulfilled",
    error: result.status === "rejected"
      ? result.reason?.message || "Unavailable"
      : null
  }));
}
