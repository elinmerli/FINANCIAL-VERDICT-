"use strict";

(() => {
  const API = {
    binance: "https://api.binance.com/api/v3",
    worldBank: "https://api.worldbank.org/v2",
    fx: "https://api.frankfurter.dev/v1",
    news: "https://api.gdeltproject.org/api/v2/doc/doc"
  };

  const countries = {
    USA: "United States", CHN: "China", DEU: "Germany",
    POL: "Poland", GBR: "United Kingdom", FRA: "France",
    JPN: "Japan", IND: "India", BRA: "Brazil", CAN: "Canada",
    ITA: "Italy", ESP: "Spain", RUS: "Russia", AUS: "Australia",
    KOR: "South Korea", NLD: "Netherlands", CHE: "Switzerland",
    SWE: "Sweden", NOR: "Norway", BEL: "Belgium", AUT: "Austria",
    PRT: "Portugal", GRC: "Greece", IRL: "Ireland", UKR: "Ukraine",
    MEX: "Mexico", IDN: "Indonesia", TUR: "Türkiye", SAU: "Saudi Arabia",
    ZAF: "South Africa", ARG: "Argentina", CHL: "Chile",
    NZL: "New Zealand", SGP: "Singapore", THA: "Thailand",
    MYS: "Malaysia", VNM: "Vietnam", PAK: "Pakistan",
    EGY: "Egypt", NGA: "Nigeria", KEN: "Kenya", ARE: "United Arab Emirates"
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
    ["TSX", "Toronto Stock Exchange", "Canada", "North America"],
    ["LSE", "London Stock Exchange", "United Kingdom", "Europe"],
    ["XETRA", "Frankfurt Stock Exchange", "Germany", "Europe"],
    ["EURONEXT", "Euronext", "Europe", "Europe"],
    ["SIX", "SIX Swiss Exchange", "Switzerland", "Europe"],
    ["WSE", "Warsaw Stock Exchange", "Poland", "Europe"],
    ["MOEX", "Moscow Exchange", "Russia", "Europe / Asia"],
    ["TSE", "Tokyo Stock Exchange", "Japan", "Asia"],
    ["SSE", "Shanghai Stock Exchange", "China", "Asia"],
    ["SZSE", "Shenzhen Stock Exchange", "China", "Asia"],
    ["HKEX", "Hong Kong Exchanges", "Hong Kong", "Asia"],
    ["NSE", "National Stock Exchange", "India", "Asia"],
    ["KRX", "Korea Exchange", "South Korea", "Asia"],
    ["ASX", "Australian Securities Exchange", "Australia", "Oceania"],
    ["B3", "B3 — Brasil Bolsa Balcão", "Brazil", "South America"],
    ["JSE", "Johannesburg Stock Exchange", "South Africa", "Africa"],
    ["TADAWUL", "Saudi Exchange", "Saudi Arabia", "Middle East"]
  ];

  const indices = [
    ["S&P 500", "NYSE / NASDAQ", "United States"],
    ["NASDAQ Composite", "NASDAQ", "United States"],
    ["Dow Jones Industrial Average", "NYSE", "United States"],
    ["DAX 40", "Frankfurt", "Germany"],
    ["FTSE 100", "London", "United Kingdom"],
    ["CAC 40", "Euronext Paris", "France"],
    ["EURO STOXX 50", "Euronext", "Eurozone"],
    ["Nikkei 225", "Tokyo", "Japan"],
    ["Hang Seng", "Hong Kong", "Hong Kong"],
    ["Shanghai Composite", "Shanghai", "China"],
    ["S&P/TSX Composite", "Toronto", "Canada"],
    ["BSE Sensex", "BSE", "India"],
    ["ASX 200", "Australia", "Australia"],
    ["IBOVESPA", "B3", "Brazil"]
  ];

  const commodities = [
    ["Gold", "COMEX / LBMA", "USD / troy oz"],
    ["Silver", "COMEX", "USD / troy oz"],
    ["Platinum", "NYMEX", "USD / troy oz"],
    ["Palladium", "NYMEX", "USD / troy oz"],
    ["Brent Crude Oil", "ICE", "USD / barrel"],
    ["WTI Crude Oil", "NYMEX", "USD / barrel"],
    ["Natural Gas", "NYMEX", "USD / MMBtu"],
    ["Copper", "COMEX", "USD / lb"],
    ["Wheat", "CBOT", "USD / bushel"],
    ["Corn", "CBOT", "USD / bushel"]
  ];

  async function getJSON(url) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }

  function number(value, digits = 2) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }
    return Number(value).toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function money(value, digits = 2) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }
    return "$" + number(value, digits);
  }

  function compactMoney(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 2
    }).format(Number(value));
  }

  function percent(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }
    const n = Number(value);
    return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
  }

  async function getCryptoTickers() {
    const symbols = [
      "BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT",
      "XRPUSDT", "ADAUSDT", "DOGEUSDT", "TRXUSDT"
    ];

    const names = {
      BTC: ["Bitcoin", "₿"], ETH: ["Ethereum", "Ξ"],
      BNB: ["BNB", "◆"], SOL: ["Solana", "◎"],
      XRP: ["XRP", "✕"], ADA: ["Cardano", "₳"],
      DOGE: ["Dogecoin", "Ð"], TRX: ["TRON", "T"]
    };

    const results = await Promise.all(symbols.map(async symbol => {
      try {
        const data = await getJSON(
          `${API.binance}/ticker/24hr?symbol=${symbol}`
        );
        const code = symbol.replace("USDT", "");
        return {
          symbol: code,
          name: names[code][0],
          icon: names[code][1],
          price: Number(data.lastPrice),
          change: Number(data.priceChangePercent),
          source: "Binance"
        };
      } catch (error) {
        console.warn("Crypto quote unavailable:", symbol, error);
        return null;
      }
    }));

    return results.filter(Boolean);
  }

  async function getCryptoHistory(symbol, period) {
    const days = period === "max" ? 1000 : Number(period);
    const interval = days <= 1 ? "5m" : days <= 30 ? "1h" : "1d";
    const limit = Math.min(
      days <= 1 ? 288 : days <= 30 ? days * 24 : days,
      1000
    );

    const data = await getJSON(
      `${API.binance}/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`
    );

    return data.map(row => ({
      time: Number(row[0]),
      price: Number(row[4])
    }));
  }

  async function getFxRates(base = "EUR") {
    const data = await getJSON(
      `${API.fx}/latest?base=${encodeURIComponent(base)}`
    );
    return { [base]: 1, ...data.rates };
  }

  async function getCountry(code) {
    const entries = await Promise.all(
      Object.entries(indicators).map(async ([key, indicator]) => {
        try {
          const data = await getJSON(
            `${API.worldBank}/country/${encodeURIComponent(code)}/indicator/${indicator}?format=json&per_page=20`
          );

          const observations = data[1] || [];
          const latest = observations.find(item => item.value !== null);

          return [
            key,
            latest
              ? { value: Number(latest.value), year: latest.date }
              : null
          ];
        } catch (error) {
          console.warn("Country indicator unavailable:", code, key);
          return [key, null];
        }
      })
    );

    return {
      code,
      name: countries[code] || code,
      ...Object.fromEntries(entries)
    };
  }

  async function getWorldSummary() {
    return getCountry("WLD");
  }

  async function getTopCountries() {
    const data = await getJSON(
      `${API.worldBank}/country/all/indicator/NY.GDP.MKTP.CD?format=json&per_page=300&date=2023:2025`
    );

    const observations = (data[1] || [])
      .filter(item =>
        item.value !== null &&
        item.countryiso3code &&
        item.region?.value !== "Aggregates"
      )
      .sort((a, b) => Number(b.value) - Number(a.value));

    const latest = new Map();

    observations.forEach(item => {
      if (!latest.has(item.countryiso3code)) {
        latest.set(item.countryiso3code, {
          code: item.countryiso3code,
          name: item.country.value,
          gdp: Number(item.value),
          year: item.date
        });
      }
    });

    return [...latest.values()].slice(0, 10);
  }

  async function getRegionalData() {
    const regions = [
      ["North America", "NAC"],
      ["Europe & Central Asia", "ECS"],
      ["East Asia & Pacific", "EAS"],
      ["Latin America", "LCN"],
      ["Middle East & North Africa", "MEA"],
      ["South Asia", "SAS"],
      ["Sub-Saharan Africa", "SSF"]
    ];

    return Promise.all(regions.map(async ([name, code]) => {
      try {
        const data = await getJSON(
          `${API.worldBank}/country/${code}/indicator/NY.GDP.MKTP.CD?format=json&per_page=10`
        );

        const latest = (data[1] || []).find(item => item.value !== null);

        return {
          name,
          gdp: latest ? Number(latest.value) : null,
          year: latest?.date || null
        };
      } catch {
        return { name, gdp: null, year: null };
      }
    }));
  }

  async function getNews() {
    const params = new URLSearchParams({
      query: "(economy OR markets OR inflation OR central bank)",
      mode: "ArtList",
      format: "json",
      maxrecords: "12",
      sort: "HybridRel"
    });

    const data = await getJSON(`${API.news}?${params}`);

    return (data.articles || []).map(article => ({
      title: article.title || "Economic news",
      url: article.url || "#",
      source: article.domain || "International news",
      date: article.seendate || ""
    }));
  }

  window.ArchiveData = {
    countries,
    exchanges,
    indices,
    commodities,
    number,
    money,
    compactMoney,
    percent,
    getCryptoTickers,
    getCryptoHistory,
    getFxRates,
    getCountry,
    getWorldSummary,
    getTopCountries,
    getRegionalData,
    getNews
  };
})();
