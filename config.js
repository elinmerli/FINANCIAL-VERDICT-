// js/config.js

export const CONFIG = Object.freeze({
  api: {
    frankfurter: "https://api.frankfurter.dev/v1",
    coinpaprika: "https://api.coinpaprika.com/v1",
    nbp: "https://api.nbp.pl/api",
    worldBank: "https://api.worldbank.org/v2",
    countries: "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json"
  },

  refresh: {
    bitcoin: 5 * 60 * 1000,
    currencies: 60 * 60 * 1000,
    gold: 60 * 60 * 1000
  },

  defaults: {
    currency: "USD",
    country: "USA",
    bitcoinHistoryDays: 365,
    goldHistoryDays: 90
  },

  indicators: {
    inflation: "FP.CPI.TOTL.ZG",
    gdpGrowth: "NY.GDP.MKTP.KD.ZG",
    unemployment: "SL.UEM.TOTL.ZS",
    gdpPerCapita: "NY.GDP.PCAP.CD"
  },

  currencyCodes: ["USD", "EUR", "PLN", "GBP", "CHF", "JPY"]
});

export async function fetchJSON(url, timeout = 18000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "application/json" }
    });

    if (!response.ok) {
      throw new Error(`Request failed: HTTP ${response.status}`);
    }

    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export function daysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

export function formatNumber(value, digits = 2) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";

  return number.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

export function formatMoney(value, currency = "USD") {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2
    }).format(number);
  } catch {
    return `${formatNumber(number)} ${currency}`;
  }
}

export function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

export function safeExternalURL(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
