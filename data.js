"use strict";

window.ArchiveData = (() => {
  const API = {
    binance: "https://api.binance.com/api/v3",
    worldBank: "https://api.worldbank.org/v2",
    fx: "https://api.frankfurter.app",
    gdelt: "https://api.gdeltproject.org/api/v2/doc/doc"
  };

  // Optional: insert your Twelve Data API key here for additional market quotes.
  const TWELVE_DATA_KEY = "";

  const countryNames = {
    USA: "United States", CHN: "China", DEU: "Germany", POL: "Poland",
    GBR: "United Kingdom", FRA: "France", JPN: "Japan", IND: "India",
    BRA: "Brazil", CAN: "Canada", ITA: "Italy", ESP: "Spain",
    RUS: "Russia", AUS: "Australia", KOR: "South Korea",
    NLD: "Netherlands", CHE: "Switzerland", MEX: "Mexico",
    IDN: "Indonesia", TUR: "Türkiye", SAU: "Saudi Arabia",
    ZAF: "South Africa", SWE: "Sweden", NOR: "Norway"
  };

  const indicators = {
    gdp: "NY.GDP.MKTP.CD",
    growth: "NY.GDP.MKTP.KD.ZG",
    inflation: "FP.CPI.TOTL.ZG",
    unemployment: "SL.UEM.TOTL.ZS",
    population: "SP.POP.TOTL",
    perCapita: "NY.GDP.PCAP.CD"
  };

  const exchanges = [
    ["NYSE", "New York Stock Exchange", "United States", "North America"],
    ["NASDAQ", "NASDAQ", "United States", "North America"],
    ["LSE", "London Stock Exchange", "United Kingdom", "Europe"],
    ["XETRA", "Deutsche Börse / Xetra", "Germany", "Europe"],
    ["EURONEXT", "Euronext", "Europe", "Europe"],
    ["SIX", "SIX Swiss Exchange", "Switzerland", "Europe"],
    ["TSE", "Tokyo Stock Exchange", "Japan", "Asia"],
    ["HKEX", "Hong Kong Exchanges", "Hong Kong", "Asia"],
    ["SSE", "Shanghai Stock Exchange", "China", "Asia"],
    ["SZSE", "Shenzhen Stock Exchange", "China", "Asia"],
    ["NSE", "National Stock Exchange", "India", "Asia"],
    ["BSE", "BSE India", "India", "Asia"],
    ["KRX", "Korea Exchange", "South Korea", "Asia"],
    ["ASX", "Australian Securities Exchange", "Australia", "Oceania"],
    ["TSX", "Toronto Stock Exchange", "Canada", "North America"],
    ["B3", "B3 Brasil Bolsa Balcão", "Brazil", "South America"],
    ["JSE", "Johannesburg Stock Exchange", "South Africa", "Africa"],
    ["MOEX", "Moscow Exchange", "Russia", "Europe / Asia"]
  ];

  const indices = [
    ["S&P 500", "NYSE / NASDAQ", "United States", "SP500"],
    ["NASDAQ Composite", "NASDAQ", "United States", "NASDAQ"],
    ["Dow Jones", "NYSE", "United States", "DOW"],
    ["DAX 40", "Xetra", "Germany", "DAX"],
    ["FTSE 100", "LSE", "United Kingdom", "FTSE"],
    ["CAC 40", "Euronext Paris", "France", "CAC"],
    ["EURO STOXX 50", "Euronext", "Europe", "STOXX"],
    ["Nikkei 225", "TSE", "Japan", "NIKKEI"],
    ["Hang Seng", "HKEX", "Hong Kong", "HSI"],
    ["Shanghai Composite", "SSE", "China", "SSE"],
    ["S&P/ASX 200", "ASX", "Australia", "ASX"],
    ["S&P/TSX Composite", "TSX", "Canada", "TSX"],
    ["NIFTY 50", "NSE", "India", "NIFTY"],
    ["Bovespa", "B3", "Brazil", "IBOV"]
  ];

  const commodities = [
    ["Gold", "XAU/USD", "USD / troy oz"],
    ["Silver", "XAG/USD", "USD / troy oz"],
    ["Brent Crude", "BRENT", "USD / barrel"],
    ["WTI Crude", "WTI", "USD / barrel"],
    ["Natural Gas", "NATGAS", "USD / MMBtu"],
    ["Copper", "COPPER", "USD / tonne"],
    ["Platinum", "XPT/USD", "USD / troy oz"],
    ["Palladium", "XPD/USD", "USD / troy oz"]
  ];

  const cryptoAssets = [
    ["Bitcoin", "BTCUSDT", "BTC", "₿"],
    ["Ethereum", "ETHUSDT", "ETH", "Ξ"],
    ["BNB", "BNBUSDT", "BNB", "◆"],
    ["Solana", "SOLUSDT", "SOL", "◎"],
    ["XRP", "XRPUSDT", "XRP", "X"],
    ["Dogecoin", "DOGEUSDT", "DOGE", "Ð"],
    ["Cardano", "ADAUSDT", "ADA", "₳"],
    ["TRON", "TRXUSDT", "TRX", "T"]
  ];

  const fxCurrencies = ["USD", "EUR", "GBP", "PLN", "CHF", "JPY", "CNY", "CAD", "AUD", "SEK", "NOK", "INR"];

  async function getJSON(url) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
  }

  function number(value, digits = 2) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
    return Number(value).toLocaleString("en-US", {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits
    });
  }

  function money(value, digits = 2) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
    return "$" + number(value, digits);
  }

  function compactMoney(value) {
    if (!Number.isFinite(Number(value))) return "—";
    const n = Number(value);
    if (Math.abs(n) >= 1e12) return "$" + (n / 1e12).toFixed(2) + "T";
    if (Math.abs(n) >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (Math.abs(n) >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
    return money(n);
  }

  function percent(value) {
    if (!Number.isFinite(Number(value))) return "—";
    return (Number(value) > 0 ? "+" : "") + Number(value).toFixed(2) + "%";
  }

  function setCache(key, value) {
    try { sessionStorage.setItem(key, JSON.stringify({ time: Date.now(), value })); } catch (_) {}
  }

  function getCache(key, maxAge) {
    try {
      const item = JSON.parse(sessionStorage.getItem(key) || "null");
      if (item && Date.now() - item.time < maxAge) return item.value;
    } catch (_) {}
    return null;
  }

  async function getCryptoTickers() {
    const cached = getCache("archive_crypto", 20000);
    if (cached) return cached;

    const data = await Promise.all(cryptoAssets.map(async asset => {
      try {
        const ticker = await getJSON(API.binance + "/ticker/24hr?symbol=" + asset[1]);
        return {
          name: asset[0], symbol: asset[2], icon: asset[3],
          price: Number(ticker.lastPrice),
          change: Number(ticker.priceChangePercent),
          high: Number(ticker.highPrice),
          low: Number(ticker.lowPrice),
          volume: Number(ticker.quoteVolume),
          source: "Binance public API"
        };
      } catch (_) {
        return { name: asset[0], symbol: asset[2], icon: asset[3], price: null, change: null, source: "Unavailable" };
      }
    }));
    setCache("archive_crypto", data);
    return data;
  }

  async function getCryptoHistory(symbol = "BTCUSDT", days = 1) {
    const interval = days <= 1 ? "5m" : days <= 7 ? "1h" : "1d";
    const limit = days === "max" ? 1000 : Math.min(1000, days <= 1 ? 288 : days <= 7 ? 168 : days);
    const params = new URLSearchParams({ symbol, interval, limit: String(limit) });
    const rows = await getJSON(API.binance + "/klines?" + params);
    return rows.map(row => ({ time: Number(row[0]), price: Number(row[4]) }));
  }

  async function getFxRates(base = "EUR") {
    const cached = getCache("archive_fx_" + base, 30 * 60 * 1000);
    if (cached) return cached;
    const symbols = fxCurrencies.filter(code => code !== base).join(",");
    const data = await getJSON(API.fx + "/latest?from=" + base + "&to=" + symbols);
    const rates = { [base]: 1, ...data.rates };
    setCache("archive_fx_" + base, rates);
    return rates;
  }

  async function getCountry(code) {
    const cached = getCache("archive_country_" + code, 60 * 60 * 1000);
    if (cached) return cached;

    const requests = Object.entries(indicators).map(async ([key, indicator]) => {
      try {
        const result = await getJSON(
          API.worldBank + "/country/" + code + "/indicator/" + indicator +
          "?format=json&mrv=5&per_page=5"
        );
        const values = Array.isArray(result[1]) ? result[1] : [];
        const latest = values.find(item => item.value !== null);
        return [key, latest ? { value: Number(latest.value), year: latest.date } : null];
      } catch (_) {
        return [key, null];
      }
    });

    const entries = await Promise.all(requests);
    const result = Object.fromEntries(entries);
    result.name = countryNames[code] || code;
    result.code = code;
    setCache("archive_country_" + code, result);
    return result;
  }

  async function getTopCountries() {
    const cached = getCache("archive_top_countries", 6 * 60 * 60 * 1000);
    if (cached) return cached;
    const result = await getJSON(
      API.worldBank + "/country/all/indicator/NY.GDP.MKTP.CD?format=json&mrnev=1&per_page=300"
    );
    const rows = Array.isArray(result[1]) ? result[1] : [];
    const countries = rows
      .filter(row => row.value && row.country && row.country.id && row.country.value)
      .filter(row => !["WLD", "HIC", "LIC", "MIC", "EAS", "ECS", "EUU", "NAC", "LCN", "MEA", "SSF", "SAS"].includes(row.country.id))
      .map(row => ({ code: row.country.id, name: row.country.value, gdp: Number(row.value), year: row.date }))
      .sort((a, b) => b.gdp - a.gdp)
      .slice(0, 10);
    setCache("archive_top_countries", countries);
    return countries;
  }

  async function getWorldIndicator(indicator) {
    const result = await getJSON(
      API.worldBank + "/country/WLD/indicator/" + indicator + "?format=json&mrv=5&per_page=5"
    );
    const rows = Array.isArray(result[1]) ? result[1] : [];
    const latest = rows.find(row => row.value !== null);
    return latest ? { value: Number(latest.value), year: latest.date } : null;
  }

  async function getWorldSummary() {
    const cached = getCache("archive_world_summary", 6 * 60 * 60 * 1000);
    if (cached) return cached;
    const [gdp, population, inflation, growth] = await Promise.all([
      getWorldIndicator(indicators.gdp),
      getWorldIndicator(indicators.population),
      getWorldIndicator(indicators.inflation),
      getWorldIndicator(indicators.growth)
    ]);
    const result = { gdp, population, inflation, growth };
    setCache("archive_world_summary", result);
    return result;
  }

  async function getTwelveQuote(symbol) {
    if (!TWELVE_DATA_KEY) return null;
    const data = await getJSON(
      "https://api.twelvedata.com/quote?symbol=" + encodeURIComponent(symbol) +
      "&apikey=" + encodeURIComponent(TWELVE_DATA_KEY)
    );
    if (data.status === "error" || !data.close) return null;
    return {
      price: Number(data.close),
      change: Number(data.percent_change),
      source: "Twelve Data",
      time: data.datetime || ""
    };
  }

  async function getMarketQuote(asset) {
    const symbols = {
      SP500: "SPX", NASDAQ: "IXIC", DOW: "DJI",
      DAX: "DAX", FTSE: "UKX", CAC: "CAC",
      STOXX: "SX5E", NIKKEI: "NI225", HSI: "HSI",
      SSE: "000001", ASX: "AXJO", TSX: "GSPTSE",
      NIFTY: "NIFTY", IBOV: "IBOV",
      GOLD: "XAU/USD", OIL: "CL", BRENT: "BZ"
    };
    const symbol = symbols[asset];
    if (!symbol) return null;
    try { return await getTwelveQuote(symbol); } catch (_) { return null; }
  }

  async function getNews() {
    const cached = getCache("archive_news", 15 * 60 * 1000);
    if (cached) return cached;
    const params = new URLSearchParams({
      query: '(economy OR markets OR central bank OR inflation OR stocks)',
      mode: "ArtList",
      format: "json",
      maxrecords: "12",
      sort: "HybridRel"
    });
    const data = await getJSON(API.gdelt + "?" + params);
    const articles = (data.articles || []).map(article => ({
      title: article.title || "Economic news",
      source: article.domain || "International media",
      url: article.url || "",
      date: article.seendate || ""
    })).filter(article => article.title && article.url);
    setCache("archive_news", articles);
    return articles;
  }

  return {
    API, countryNames, indicators, exchanges, indices, commodities,
    cryptoAssets, fxCurrencies, number, money, compactMoney, percent,
    getCryptoTickers, getCryptoHistory, getFxRates, getCountry,
    getTopCountries, getWorldSummary, getMarketQuote, getNews
  };
})();
