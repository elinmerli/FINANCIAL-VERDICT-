
"use strict";

window.MA_CONFIG = {
  refreshInterval: 15000,

  defaultCategory: "crypto",
  defaultSymbol: "BTCUSDT",
  defaultInterval: "1d",

  binanceBase: "https://data-api.binance.vision/api/v3",

  categories: {
    crypto: {
      label: "CRYPTOCURRENCY",
      source: "Binance Public API",
      instruments: [
        { symbol: "BTCUSDT", name: "Bitcoin", short: "BTC", tv: "BINANCE:BTCUSDT" },
        { symbol: "ETHUSDT", name: "Ethereum", short: "ETH", tv: "BINANCE:ETHUSDT" },
        { symbol: "BNBUSDT", name: "BNB", short: "BNB", tv: "BINANCE:BNBUSDT" },
        { symbol: "SOLUSDT", name: "Solana", short: "SOL", tv: "BINANCE:SOLUSDT" },
        { symbol: "XRPUSDT", name: "XRP", short: "XRP", tv: "BINANCE:XRPUSDT" },
        { symbol: "ADAUSDT", name: "Cardano", short: "ADA", tv: "BINANCE:ADAUSDT" },
        { symbol: "DOGEUSDT", name: "Dogecoin", short: "DOGE", tv: "BINANCE:DOGEUSDT" },
        { symbol: "AVAXUSDT", name: "Avalanche", short: "AVAX", tv: "BINANCE:AVAXUSDT" },
        { symbol: "LINKUSDT", name: "Chainlink", short: "LINK", tv: "BINANCE:LINKUSDT" },
        { symbol: "DOTUSDT", name: "Polkadot", short: "DOT", tv: "BINANCE:DOTUSDT" },
        { symbol: "LTCUSDT", name: "Litecoin", short: "LTC", tv: "BINANCE:LTCUSDT" },
        { symbol: "TRXUSDT", name: "TRON", short: "TRX", tv: "BINANCE:TRXUSDT" }
      ]
    },

    stocks: {
      label: "EQUITIES",
      source: "TradingView",
      instruments: [
        { symbol: "AAPL", name: "Apple Inc.", short: "AAPL", tv: "NASDAQ:AAPL" },
        { symbol: "MSFT", name: "Microsoft", short: "MSFT", tv: "NASDAQ:MSFT" },
        { symbol: "NVDA", name: "NVIDIA", short: "NVDA", tv: "NASDAQ:NVDA" },
        { symbol: "GOOGL", name: "Alphabet", short: "GOOGL", tv: "NASDAQ:GOOGL" },
        { symbol: "AMZN", name: "Amazon", short: "AMZN", tv: "NASDAQ:AMZN" },
        { symbol: "META", name: "Meta Platforms", short: "META", tv: "NASDAQ:META" },
        { symbol: "TSLA", name: "Tesla", short: "TSLA", tv: "NASDAQ:TSLA" },
        { symbol: "BRK.B", name: "Berkshire Hathaway", short: "BRK.B", tv: "NYSE:BRK.B" },
        { symbol: "JPM", name: "JPMorgan Chase", short: "JPM", tv: "NYSE:JPM" },
        { symbol: "V", name: "Visa", short: "V", tv: "NYSE:V" }
      ]
    },

    indices: {
      label: "MARKET INDICES",
      source: "TradingView",
      instruments: [
        { symbol: "SPX", name: "S&P 500", short: "SPX", tv: "SP:SPX" },
        { symbol: "NDX", name: "NASDAQ 100", short: "NDX", tv: "NASDAQ:NDX" },
        { symbol: "DJI", name: "Dow Jones", short: "DJI", tv: "DJ:DJI" },
        { symbol: "DAX", name: "DAX 40", short: "DAX", tv: "XETR:DAX" },
        { symbol: "FTSE", name: "FTSE 100", short: "FTSE", tv: "TVC:UKX" },
        { symbol: "NIKKEI", name: "Nikkei 225", short: "NIKKEI", tv: "TVC:NI225" },
        { symbol: "CAC", name: "CAC 40", short: "CAC", tv: "EURONEXT:PX1" }
      ]
    },

    forex: {
      label: "FOREIGN EXCHANGE",
      source: "TradingView",
      instruments: [
        { symbol: "EURUSD", name: "Euro / US Dollar", short: "EUR/USD", tv: "FX:EURUSD" },
        { symbol: "GBPUSD", name: "British Pound / US Dollar", short: "GBP/USD", tv: "FX:GBPUSD" },
        { symbol: "USDJPY", name: "US Dollar / Japanese Yen", short: "USD/JPY", tv: "FX:USDJPY" },
        { symbol: "USDCHF", name: "US Dollar / Swiss Franc", short: "USD/CHF", tv: "FX:USDCHF" },
        { symbol: "AUDUSD", name: "Australian Dollar / US Dollar", short: "AUD/USD", tv: "FX:AUDUSD" },
        { symbol: "USDCAD", name: "US Dollar / Canadian Dollar", short: "USD/CAD", tv: "FX:USDCAD" },
        { symbol: "EURGBP", name: "Euro / British Pound", short: "EUR/GBP", tv: "FX:EURGBP" }
      ]
    },

    commodities: {
      label: "COMMODITIES",
      source: "TradingView",
      instruments: [
        { symbol: "GOLD", name: "Gold", short: "GOLD", tv: "TVC:GOLD" },
        { symbol: "SILVER", name: "Silver", short: "SILVER", tv: "TVC:SILVER" },
        { symbol: "WTI", name: "WTI Crude Oil", short: "WTI", tv: "TVC:USOIL" },
        { symbol: "BRENT", name: "Brent Crude Oil", short: "BRENT", tv: "TVC:UKOIL" },
        { symbol: "NATGAS", name: "Natural Gas", short: "NATGAS", tv: "NYMEX:NG1!" },
        { symbol: "COPPER", name: "Copper", short: "COPPER", tv: "COMEX:HG1!" }
      ]
    },

    bonds: {
      label: "GOVERNMENT BONDS",
      source: "TradingView",
      instruments: [
        { symbol: "US10Y", name: "US 10 Year Treasury Yield", short: "US10Y", tv: "TVC:US10Y" },
        { symbol: "US02Y", name: "US 2 Year Treasury Yield", short: "US02Y", tv: "TVC:US02Y" },
        { symbol: "US30Y", name: "US 30 Year Treasury Yield", short: "US30Y", tv: "TVC:US30Y" },
        { symbol: "DE10Y", name: "Germany 10 Year Yield", short: "DE10Y", tv: "TVC:DE10Y" },
        { symbol: "GB10Y", name: "UK 10 Year Yield", short: "GB10Y", tv: "TVC:GB10Y" }
      ]
    }
  }
};
