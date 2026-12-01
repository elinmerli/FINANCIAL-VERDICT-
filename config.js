
"use strict";

window.MA_CONFIG = {
  refreshCrypto: 15000,
  refreshOther: 60000,
  refreshOverview: 60000,
  candleLimit: 300,
  orderBookLimit: 12,

  binanceBases: [
    "https://data-api.binance.vision/api/v3",
    "https://api.binance.com/api/v3",
    "https://api1.binance.com/api/v3",
    "https://api2.binance.com/api/v3"
  ],

  yahooBase: "https://query1.finance.yahoo.com/v8/finance/chart/",
  yahooProxy: "https://proxy.cors.dev/",

  defaultCategory: "crypto",
  defaultSymbol: "BTCUSDT",
  defaultInterval: "1d",

  intervals: [
    { value: "1m", label: "1m" },
    { value: "5m", label: "5m" },
    { value: "15m", label: "15m" },
    { value: "1h", label: "1H" },
    { value: "4h", label: "4H" },
    { value: "1d", label: "1D" },
    { value: "1w", label: "1W" }
  ],

  categories: {
    crypto: {
      label: "CRYPTOCURRENCY",
      source: "Binance",
      instruments: [
        { symbol: "BTCUSDT", name: "Bitcoin", ticker: "BTC/USDT", base: "BTC", quote: "USDT" },
        { symbol: "ETHUSDT", name: "Ethereum", ticker: "ETH/USDT", base: "ETH", quote: "USDT" },
        { symbol: "BNBUSDT", name: "BNB", ticker: "BNB/USDT", base: "BNB", quote: "USDT" },
        { symbol: "SOLUSDT", name: "Solana", ticker: "SOL/USDT", base: "SOL", quote: "USDT" },
        { symbol: "XRPUSDT", name: "XRP", ticker: "XRP/USDT", base: "XRP", quote: "USDT" },
        { symbol: "ADAUSDT", name: "Cardano", ticker: "ADA/USDT", base: "ADA", quote: "USDT" },
        { symbol: "DOGEUSDT", name: "Dogecoin", ticker: "DOGE/USDT", base: "DOGE", quote: "USDT" },
        { symbol: "AVAXUSDT", name: "Avalanche", ticker: "AVAX/USDT", base: "AVAX", quote: "USDT" },
        { symbol: "LINKUSDT", name: "Chainlink", ticker: "LINK/USDT", base: "LINK", quote: "USDT" },
        { symbol: "DOTUSDT", name: "Polkadot", ticker: "DOT/USDT", base: "DOT", quote: "USDT" },
        { symbol: "LTCUSDT", name: "Litecoin", ticker: "LTC/USDT", base: "LTC", quote: "USDT" }
      ]
    },

    stocks: {
      label: "EQUITIES",
      source: "Yahoo Finance",
      instruments: [
        { symbol: "AAPL", name: "Apple", ticker: "AAPL" },
        { symbol: "MSFT", name: "Microsoft", ticker: "MSFT" },
        { symbol: "NVDA", name: "NVIDIA", ticker: "NVDA" },
        { symbol: "GOOGL", name: "Alphabet", ticker: "GOOGL" },
        { symbol: "AMZN", name: "Amazon", ticker: "AMZN" },
        { symbol: "META", name: "Meta Platforms", ticker: "META" },
        { symbol: "TSLA", name: "Tesla", ticker: "TSLA" },
        { symbol: "JPM", name: "JPMorgan Chase", ticker: "JPM" },
        { symbol: "V", name: "Visa", ticker: "V" }
      ]
    },

    indices: {
      label: "INDICES",
      source: "Yahoo Finance",
      instruments: [
        { symbol: "^GSPC", name: "S&P 500", ticker: "SPX" },
        { symbol: "^NDX", name: "NASDAQ 100", ticker: "NDX" },
        { symbol: "^DJI", name: "Dow Jones", ticker: "DJI" },
        { symbol: "^GDAXI", name: "DAX", ticker: "DAX" },
        { symbol: "^FTSE", name: "FTSE 100", ticker: "FTSE" },
        { symbol: "^N225", name: "Nikkei 225", ticker: "NIKKEI" }
      ]
    },

    forex: {
      label: "FOREX",
      source: "Yahoo Finance",
      instruments: [
        { symbol: "EURUSD=X", name: "Euro / US Dollar", ticker: "EUR/USD" },
        { symbol: "GBPUSD=X", name: "British Pound / US Dollar", ticker: "GBP/USD" },
        { symbol: "USDJPY=X", name: "US Dollar / Japanese Yen", ticker: "USD/JPY" },
        { symbol: "USDCHF=X", name: "US Dollar / Swiss Franc", ticker: "USD/CHF" },
        { symbol: "AUDUSD=X", name: "Australian Dollar / US Dollar", ticker: "AUD/USD" },
        { symbol: "USDCAD=X", name: "US Dollar / Canadian Dollar", ticker: "USD/CAD" }
      ]
    },

    commodities: {
      label: "COMMODITIES",
      source: "Yahoo Finance",
      instruments: [
        { symbol: "GC=F", name: "Gold Futures", ticker: "GOLD" },
        { symbol: "SI=F", name: "Silver Futures", ticker: "SILVER" },
        { symbol: "CL=F", name: "WTI Crude Oil", ticker: "WTI" },
        { symbol: "BZ=F", name: "Brent Crude Oil", ticker: "BRENT" },
        { symbol: "NG=F", name: "Natural Gas", ticker: "NATGAS" },
        { symbol: "HG=F", name: "Copper Futures", ticker: "COPPER" }
      ]
    },

    bonds: {
      label: "BONDS & YIELDS",
      source: "Yahoo Finance",
      instruments: [
        { symbol: "^TNX", name: "US 10 Year Treasury Yield", ticker: "US10Y" },
        { symbol: "^FVX", name: "US 5 Year Treasury Yield", ticker: "US5Y" },
        { symbol: "^TYX", name: "US 30 Year Treasury Yield", ticker: "US30Y" },
        { symbol: "^IRX", name: "US 13 Week Treasury Bill", ticker: "US3M" }
      ]
    }
  }
};
