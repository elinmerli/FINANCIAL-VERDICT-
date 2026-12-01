"use strict";

window.MA_CONFIG = {
  refreshCrypto: 15000,

  binanceBases: [
    "https://data-api.binance.vision/api/v3",
    "https://api.binance.com/api/v3",
    "https://api1.binance.com/api/v3",
    "https://api2.binance.com/api/v3",
    "https://api3.binance.com/api/v3"
  ],

  defaultCategory: "crypto",
  defaultSymbol: "BTCUSDT",
  defaultInterval: "1d",

  intervals: {
    "1m": "1m",
    "5m": "5m",
    "15m": "15m",
    "1h": "1h",
    "4h": "4h",
    "1d": "1d",
    "1w": "1w"
  },

  categories: {
    crypto: {
      title: "CRYPTOCURRENCY",
      quoteCurrency: "USDT",
      instruments: [
        { symbol: "BTCUSDT", name: "Bitcoin", tv: "BINANCE:BTCUSDT" },
        { symbol: "ETHUSDT", name: "Ethereum", tv: "BINANCE:ETHUSDT" },
        { symbol: "BNBUSDT", name: "BNB", tv: "BINANCE:BNBUSDT" },
        { symbol: "SOLUSDT", name: "Solana", tv: "BINANCE:SOLUSDT" },
        { symbol: "XRPUSDT", name: "XRP", tv: "BINANCE:XRPUSDT" },
        { symbol: "ADAUSDT", name: "Cardano", tv: "BINANCE:ADAUSDT" },
        { symbol: "DOGEUSDT", name: "Dogecoin", tv: "BINANCE:DOGEUSDT" },
        { symbol: "AVAXUSDT", name: "Avalanche", tv: "BINANCE:AVAXUSDT" },
        { symbol: "LINKUSDT", name: "Chainlink", tv: "BINANCE:LINKUSDT" },
        { symbol: "DOTUSDT", name: "Polkadot", tv: "BINANCE:DOTUSDT" },
        { symbol: "LTCUSDT", name: "Litecoin", tv: "BINANCE:LTCUSDT" }
      ]
    },

    stocks: {
      title: "EQUITIES",
      instruments: [
        { symbol: "AAPL", name: "Apple", tv: "NASDAQ:AAPL" },
        { symbol: "MSFT", name: "Microsoft", tv: "NASDAQ:MSFT" },
        { symbol: "NVDA", name: "NVIDIA", tv: "NASDAQ:NVDA" },
        { symbol: "GOOGL", name: "Alphabet", tv: "NASDAQ:GOOGL" },
        { symbol: "AMZN", name: "Amazon", tv: "NASDAQ:AMZN" },
        { symbol: "META", name: "Meta Platforms", tv: "NASDAQ:META" },
        { symbol: "TSLA", name: "Tesla", tv: "NASDAQ:TSLA" },
        { symbol: "JPM", name: "JPMorgan Chase", tv: "NYSE:JPM" },
        { symbol: "V", name: "Visa", tv: "NYSE:V" }
      ]
    },

    indices: {
      title: "GLOBAL INDICES",
      instruments: [
        { symbol: "SPX", name: "S&P 500", tv: "SP:SPX" },
        { symbol: "NDX", name: "Nasdaq 100", tv: "NASDAQ:NDX" },
        { symbol: "DJI", name: "Dow Jones", tv: "DJ:DJI" },
        { symbol: "DAX", name: "DAX", tv: "XETR:DAX" },
        { symbol: "FTSE", name: "FTSE 100", tv: "TVC:UKX" },
        { symbol: "NIKKEI", name: "Nikkei 225", tv: "TVC:NI225" }
      ]
    },

    forex: {
      title: "FOREIGN EXCHANGE",
      instruments: [
        { symbol: "EURUSD", name: "EUR / USD", tv: "FX:EURUSD" },
        { symbol: "GBPUSD", name: "GBP / USD", tv: "FX:GBPUSD" },
        { symbol: "USDJPY", name: "USD / JPY", tv: "FX:USDJPY" },
        { symbol: "USDCHF", name: "USD / CHF", tv: "FX:USDCHF" },
        { symbol: "AUDUSD", name: "AUD / USD", tv: "FX:AUDUSD" },
        { symbol: "USDCAD", name: "USD / CAD", tv: "FX:USDCAD" }
      ]
    },

    commodities: {
      title: "COMMODITIES",
      instruments: [
        { symbol: "GOLD", name: "Gold", tv: "TVC:GOLD" },
        { symbol: "SILVER", name: "Silver", tv: "TVC:SILVER" },
        { symbol: "WTI", name: "Crude Oil WTI", tv: "TVC:USOIL" },
        { symbol: "BRENT", name: "Brent Crude", tv: "TVC:UKOIL" },
        { symbol: "NATGAS", name: "Natural Gas", tv: "NYMEX:NG1!" },
        { symbol: "COPPER", name: "Copper", tv: "COMEX:HG1!" }
      ]
    },

    bonds: {
      title: "GOVERNMENT BONDS",
      instruments: [
        { symbol: "US10Y", name: "US 10 Year Yield", tv: "TVC:US10Y" },
        { symbol: "US02Y", name: "US 2 Year Yield", tv: "TVC:US02Y" },
        { symbol: "US30Y", name: "US 30 Year Yield", tv: "TVC:US30Y" },
        { symbol: "DE10Y", name: "Germany 10 Year Yield", tv: "TVC:DE10Y" },
        { symbol: "GB10Y", name: "UK 10 Year Yield", tv: "TVC:GB10Y" }
      ]
    }
  }
};
