"use strict";

window.ArchiveConfig = Object.freeze({
  refreshInterval: 5 * 60 * 1000,
  requestTimeout: 15000,

  sources: {
    worldBank: "https://api.worldbank.org/v2",
    coinGecko: "https://api.coingecko.com/api/v3",
    frankfurter: "https://api.frankfurter.app",
    binance: "https://api.binance.com/api/v3"
  },

  chart: {
    defaultAsset: "BTC",
    defaultDays: 30,
    supportedAssets: ["BTC", "ETH"]
  },

  exchanges: [
    { name: "S&P 500", symbol: "SPX", region: "Americas" },
    { name: "NASDAQ Composite", symbol: "IXIC", region: "Americas" },
    { name: "Dow Jones", symbol: "DJI", region: "Americas" },
    { name: "Russell 2000", symbol: "RUT", region: "Americas" },
    { name: "DAX", symbol: "DAX", region: "Europe" },
    { name: "FTSE 100", symbol: "UKX", region: "Europe" },
    { name: "CAC 40", symbol: "CAC", region: "Europe" },
    { name: "EURO STOXX 50", symbol: "SX5E", region: "Europe" },
    { name: "Nikkei 225", symbol: "N225", region: "Asia" },
    { name: "Hang Seng", symbol: "HSI", region: "Asia" },
    { name: "Shanghai Composite", symbol: "SSE", region: "Asia" },
    { name: "KOSPI", symbol: "KOSPI", region: "Asia" },
    { name: "ASX 200", symbol: "ASX", region: "Oceania" }
  ]
});
