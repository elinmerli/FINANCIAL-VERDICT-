"use strict";

window.MA_CONFIG = {
  refreshInterval: 15000,
  candleLimit: 300,

  binanceBase: "https://data-api.binance.vision/api/v3",

  intervals: {
    "1m": { binance: "1m", tradingview: "1", label: "1 минута" },
    "5m": { binance: "5m", tradingview: "5", label: "5 минут" },
    "15m": { binance: "15m", tradingview: "15", label: "15 минут" },
    "1h": { binance: "1h", tradingview: "60", label: "1 час" },
    "4h": { binance: "4h", tradingview: "240", label: "4 часа" },
    "1d": { binance: "1d", tradingview: "D", label: "1 день" },
    "1w": { binance: "1w", tradingview: "W", label: "1 неделя" }
  },

  categories: {
    crypto: {
      label: "CRYPTO ASSETS",
      instruments: [
        { id: "BTCUSDT", name: "Bitcoin", symbol: "BTCUSDT", short: "BTC", icon: "₿", category: "crypto", type: "crypto", tv: "BINANCE:BTCUSDT" },
        { id: "ETHUSDT", name: "Ethereum", symbol: "ETHUSDT", short: "ETH", icon: "Ξ", category: "crypto", type: "crypto", tv: "BINANCE:ETHUSDT" },
        { id: "BNBUSDT", name: "BNB", symbol: "BNBUSDT", short: "BNB", icon: "◆", category: "crypto", type: "crypto", tv: "BINANCE:BNBUSDT" },
        { id: "SOLUSDT", name: "Solana", symbol: "SOLUSDT", short: "SOL", icon: "◎", category: "crypto", type: "crypto", tv: "BINANCE:SOLUSDT" },
        { id: "XRPUSDT", name: "XRP", symbol: "XRPUSDT", short: "XRP", icon: "X", category: "crypto", type: "crypto", tv: "BINANCE:XRPUSDT" },
        { id: "ADAUSDT", name: "Cardano", symbol: "ADAUSDT", short: "ADA", icon: "₳", category: "crypto", type: "crypto", tv: "BINANCE:ADAUSDT" },
        { id: "DOGEUSDT", name: "Dogecoin", symbol: "DOGEUSDT", short: "DOGE", icon: "Ð", category: "crypto", type: "crypto", tv: "BINANCE:DOGEUSDT" },
        { id: "AVAXUSDT", name: "Avalanche", symbol: "AVAXUSDT", short: "AVAX", icon: "▲", category: "crypto", type: "crypto", tv: "BINANCE:AVAXUSDT" },
        { id: "LINKUSDT", name: "Chainlink", symbol: "LINKUSDT", short: "LINK", icon: "⬡", category: "crypto", type: "crypto", tv: "BINANCE:LINKUSDT" },
        { id: "DOTUSDT", name: "Polkadot", symbol: "DOTUSDT", short: "DOT", icon: "●", category: "crypto", type: "crypto", tv: "BINANCE:DOTUSDT" },
        { id: "LTCUSDT", name: "Litecoin", symbol: "LTCUSDT", short: "LTC", icon: "Ł", category: "crypto", type: "crypto", tv: "BINANCE:LTCUSDT" },
        { id: "TRXUSDT", name: "TRON", symbol: "TRXUSDT", short: "TRX", icon: "T", category: "crypto", type: "crypto", tv: "BINANCE:TRXUSDT" }
      ]
    },

    stocks: {
      label: "EQUITIES",
      instruments: [
        { id: "AAPL", name: "Apple Inc.", symbol: "AAPL", short: "AAPL", icon: "A", category: "stocks", type: "external", tv: "NASDAQ:AAPL" },
        { id: "MSFT", name: "Microsoft", symbol: "MSFT", short: "MSFT", icon: "M", category: "stocks", type: "external", tv: "NASDAQ:MSFT" },
        { id: "NVDA", name: "NVIDIA", symbol: "NVDA", short: "NVDA", icon: "N", category: "stocks", type: "external", tv: "NASDAQ:NVDA" },
        { id: "GOOGL", name: "Alphabet", symbol: "GOOGL", short: "GOOGL", icon: "G", category: "stocks", type: "external", tv: "NASDAQ:GOOGL" },
        { id: "AMZN", name: "Amazon", symbol: "AMZN", short: "AMZN", icon: "A", category: "stocks", type: "external", tv: "NASDAQ:AMZN" },
        { id: "TSLA", name: "Tesla", symbol: "TSLA", short: "TSLA", icon: "T", category: "stocks", type: "external", tv: "NASDAQ:TSLA" },
        { id: "META", name: "Meta Platforms", symbol: "META", short: "META", icon: "M", category: "stocks", type: "external", tv: "NASDAQ:META" }
      ]
    },

    indices: {
      label: "GLOBAL INDICES",
      instruments: [
        { id: "SPX", name: "S&P 500", symbol: "SPX", short: "SPX", icon: "S", category: "indices", type: "external", tv: "SP:SPX" },
        { id: "NDX", name: "NASDAQ 100", symbol: "NDX", short: "NDX", icon: "N", category: "indices", type: "external", tv: "NASDAQ:NDX" },
        { id: "DJI", name: "Dow Jones", symbol: "DJI", short: "DJI", icon: "D", category: "indices", type: "external", tv: "DJ:DJI" },
        { id: "DAX", name: "DAX", symbol: "DAX", short: "DAX", icon: "D", category: "indices", type: "external", tv: "XETR:DAX" },
        { id: "FTSE", name: "FTSE 100", symbol: "UKX", short: "FTSE", icon: "F", category: "indices", type: "external", tv: "TVC:UKX" },
        { id: "NIKKEI", name: "Nikkei 225", symbol: "NI225", short: "NIKKEI", icon: "N", category: "indices", type: "external", tv: "TVC:NI225" }
      ]
    },

    forex: {
      label: "FOREIGN EXCHANGE",
      instruments: [
        { id: "EURUSD", name: "Euro / US Dollar", symbol: "EURUSD", short: "EUR/USD", icon: "€", category: "forex", type: "external", tv: "FX:EURUSD" },
        { id: "GBPUSD", name: "British Pound / US Dollar", symbol: "GBPUSD", short: "GBP/USD", icon: "£", category: "forex", type: "external", tv: "FX:GBPUSD" },
        { id: "USDJPY", name: "US Dollar / Japanese Yen", symbol: "USDJPY", short: "USD/JPY", icon: "¥", category: "forex", type: "external", tv: "FX:USDJPY" },
        { id: "USDCHF", name: "US Dollar / Swiss Franc", symbol: "USDCHF", short: "USD/CHF", icon: "₣", category: "forex", type: "external", tv: "FX:USDCHF" },
        { id: "AUDUSD", name: "Australian Dollar / US Dollar", symbol: "AUDUSD", short: "AUD/USD", icon: "A", category: "forex", type: "external", tv: "FX:AUDUSD" },
        { id: "USDCAD", name: "US Dollar / Canadian Dollar", symbol: "USDCAD", short: "USD/CAD", icon: "C", category: "forex", type: "external", tv: "FX:USDCAD" }
      ]
    },

    commodities: {
      label: "COMMODITIES",
      instruments: [
        { id: "GOLD", name: "Gold", symbol: "XAUUSD", short: "GOLD", icon: "Au", category: "commodities", type: "external", tv: "OANDA:XAUUSD" },
        { id: "SILVER", name: "Silver", symbol: "XAGUSD", short: "SILVER", icon: "Ag", category: "commodities", type: "external", tv: "OANDA:XAGUSD" },
        { id: "WTI", name: "Crude Oil WTI", symbol: "USOIL", short: "WTI", icon: "O", category: "commodities", type: "external", tv: "TVC:USOIL" },
        { id: "BRENT", name: "Brent Oil", symbol: "UKOIL", short: "BRENT", icon: "B", category: "commodities", type: "external", tv: "TVC:UKOIL" },
        { id: "NATGAS", name: "Natural Gas", symbol: "NATGAS", short: "GAS", icon: "G", category: "commodities", type: "external", tv: "NYMEX:NG1!" }
      ]
    },

    bonds: {
      label: "GOVERNMENT BONDS",
      instruments: [
        { id: "US10Y", name: "US 10 Year Treasury Yield", symbol: "US10Y", short: "US10Y", icon: "10", category: "bonds", type: "external", tv: "TVC:US10Y" },
        { id: "US02Y", name: "US 2 Year Treasury Yield", symbol: "US02Y", short: "US02Y", icon: "2", category: "bonds", type: "external", tv: "TVC:US02Y" },
        { id: "US30Y", name: "US 30 Year Treasury Yield", symbol: "US30Y", short: "US30Y", icon: "30", category: "bonds", type: "external", tv: "TVC:US30Y" },
        { id: "DE10Y", name: "Germany 10 Year Yield", symbol: "DE10Y", short: "DE10Y", icon: "D", category: "bonds", type: "external", tv: "TVC:DE10Y" }
      ]
    }
  }
};
