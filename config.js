
"use strict";

window.MA_CONFIG = {
  refreshCrypto: 15000,
  refreshOverview: 30000,
  candleLimit: 300,
  orderBookLimit: 12,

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
      source: "Binance Public API",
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
      label: "STOCKS",
      source: "TradingView",
      instruments: [
        { symbol: "NASDAQ:AAPL", name: "Apple", ticker: "AAPL" },
        { symbol: "NASDAQ:MSFT", name: "Microsoft", ticker: "MSFT" },
        { symbol: "NASDAQ:NVDA", name: "NVIDIA", ticker: "NVDA" },
        { symbol: "NASDAQ:GOOGL", name: "Alphabet", ticker: "GOOGL" },
        { symbol: "NASDAQ:AMZN", name: "Amazon", ticker: "AMZN" },
        { symbol: "NASDAQ:META", name: "Meta Platforms", ticker: "META" },
        { symbol: "NASDAQ:TSLA", name: "Tesla", ticker: "TSLA" },
        { symbol: "NYSE:JPM", name: "JPMorgan Chase", ticker: "JPM" },
        { symbol: "NYSE:V", name: "Visa", ticker: "V" }
      ]
    },

    indices: {
      label: "MARKET INDEX",
      source: "TradingView",
      instruments: [
        { symbol: "SP:SPX", name: "S&P 500", ticker: "SPX" },
        { symbol: "NASDAQ:NDX", name: "NASDAQ 100", ticker: "NDX" },
        { symbol: "DJ:DJI", name: "Dow Jones", ticker: "DJI" },
        { symbol: "XETR:DAX", name: "DAX", ticker: "DAX" },
        { symbol: "TVC:UKX", name: "FTSE 100", ticker: "FTSE" },
        { symbol: "TVC:NI225", name: "Nikkei 225", ticker: "NIKKEI" }
      ]
    },

    forex: {
      label: "FOREIGN EXCHANGE",
      source: "TradingView",
      instruments: [
        { symbol: "FX:EURUSD", name: "Euro / US Dollar", ticker: "EUR/USD" },
        { symbol: "FX:GBPUSD", name: "British Pound / US Dollar", ticker: "GBP/USD" },
        { symbol: "FX:USDJPY", name: "US Dollar / Japanese Yen", ticker: "USD/JPY" },
        { symbol: "FX:USDCHF", name: "US Dollar / Swiss Franc", ticker: "USD/CHF" },
        { symbol: "FX:AUDUSD", name: "Australian Dollar / US Dollar", ticker: "AUD/USD" },
        { symbol: "FX:USDCAD", name: "US Dollar / Canadian Dollar", ticker: "USD/CAD" }
      ]
    },

    commodities: {
      label: "COMMODITIES",
      source: "TradingView",
      instruments: [
        { symbol: "TVC:GOLD", name: "Gold", ticker: "GOLD" },
        { symbol: "TVC:SILVER", name: "Silver", ticker: "SILVER" },
        { symbol: "NYMEX:CL1!", name: "WTI Crude Oil", ticker: "WTI" },
        { symbol: "NYMEX:NG1!", name: "Natural Gas", ticker: "NATGAS" },
        { symbol: "COMEX:HG1!", name: "Copper", ticker: "COPPER" }
      ]
    },

    bonds: {
      label: "GOVERNMENT BONDS",
      source: "TradingView",
      instruments: [
        { symbol: "TVC:US10Y", name: "US 10 Year Yield", ticker: "US10Y" },
        { symbol: "TVC:US02Y", name: "US 2 Year Yield", ticker: "US02Y" },
        { symbol: "TVC:US30Y", name: "US 30 Year Yield", ticker: "US30Y" },
        { symbol: "TVC:DE10Y", name: "Germany 10 Year Yield", ticker: "DE10Y" },
        { symbol: "TVC:GB10Y", name: "UK 10 Year Yield", ticker: "GB10Y" }
      ]
    }
  }
};
