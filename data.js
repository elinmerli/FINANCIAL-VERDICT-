"use strict";

(() => {
  const WB = "https://api.worldbank.org/v2";
  const FRANKFURTER = "https://api.frankfurter.dev/v1";
  const BINANCE = "https://api.binance.com/api/v3";

  const INDICATORS = {
    gdp: "NY.GDP.MKTP.CD",
    growth: "NY.GDP.MKTP.KD.ZG",
    inflation: "FP.CPI.TOTL.ZG",
    population: "SP.POP.TOTL",
    unemployment: "SL.UEM.TOTL.ZS",
    trade: "NE.TRD.GNFS.ZS",
    gdpPerCapita: "NY.GDP.PCAP.CD"
  };

  const COUNTRY_CODES = {
    "840": "USA", "156": "CHN", "276": "DEU", "616": "POL",
    "826": "GBR", "250": "FRA", "392": "JPN", "356": "IND",
    "076": "BRA", "124": "CAN", "380": "ITA", "724": "ESP",
    "643": "RUS", "036": "AUS", "410": "KOR", "356": "IND",
    "276": "DEU", "528": "NLD", "056": "BEL", "040": "AUT",
    "756": "CHE", "752": "SWE", "578": "NOR", "208": "DNK",
    "246": "FIN", "300": "GRC", "620": "PRT", "792": "TUR",
    "484": "MEX", "032": "ARG", "152": "CHL", "170": "COL",
    "604": "PER", "710": "ZAF", "566": "NGA", "818": "EGY",
    "682": "SAU", "784": "ARE", "360": "IDN", "764": "THA",
    "704": "VNM", "458": "MYS", "702": "SGP", "554": "NZL",
    "050": "BGD", "586": "PAK", "050": "BGD", "360": "IDN"
  };

  const COUNTRY_NAMES = {
    USA: "United States", CHN: "China", DEU: "Germany",
    POL: "Poland", GBR: "United Kingdom", FRA: "France",
    JPN: "Japan", IND: "India", BRA: "Brazil", CAN: "Canada",
    ITA: "Italy", ESP: "Spain", RUS: "Russia", AUS: "Australia",
    KOR: "South Korea", NLD: "Netherlands", BEL: "Belgium",
    AUT: "Austria", CHE: "Switzerland", SWE: "Sweden",
    NOR: "Norway", DNK: "Denmark", FIN: "Finland",
    GRC: "Greece", PRT: "Portugal", TUR: "Türkiye",
    MEX: "Mexico", ARG: "Argentina", CHL: "Chile",
    ZAF: "South Africa", EGY: "Egypt", SAU: "Saudi Arabia",
    ARE: "United Arab Emirates", IDN: "Indonesia",
    THA: "Thailand", VNM: "Vietnam", SGP: "Singapore",
    NZL: "New Zealand", PAK: "Pakistan", BGD: "Bangladesh"
  };

  async function getJSON(url) {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store"
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
  }

  function latestValue(rows) {
    if (!Array.isArray(rows)) return null;
    const valid = rows.find(x => x && x.value !== null && x.value !== undefined);
    return valid ? Number(valid.value) : null;
  }

  function formatMoney(value, digits = 2) {
    if (!Number.isFinite(Number(value))) return "—";
    const n = Number(value);
    if (Math.abs(n) >= 1e12) return "$" + (n / 1e12).toFixed(digits) + "T";
    if (Math.abs(n) >= 1e9) return "$" + (n / 1e9).toFixed(digits) + "B";
    if (Math.abs(n) >= 1e6) return "$" + (n / 1e6).toFixed(digits) + "M";
    return "$" + n.toLocaleString("en-US", { maximumFractionDigits: digits });
  }

  function formatNumber(value) {
    if (!Number.isFinite(Number(value))) return "—";
    return Number(value).toLocaleString("en-US", {
      maximumFractionDigits: 1
    });
  }

  function formatPercent(value) {
    if (!Number.isFinite(Number(value))) return "—";
    return Number(value).toFixed(2) + "%";
  }

  async function getIndicator(country, indicator) {
    const url = `${WB}/country/${country}/indicator/${indicator}?format=json&per_page=10`;
    const result = await getJSON(url);
    return {
      value: latestValue(result && result[1]),
      year: result && result[1] && result[1].find(x => x.value !== null)?.date
    };
  }

  async function getCountry(code) {
    const indicators = Object.entries(INDICATORS);
    const results = await Promise.allSettled(
      indicators.map(([, id]) => getIndicator(code, id))
    );

    const data = {};
    indicators.forEach(([key], i) => {
      data[key] = results[i].status === "fulfilled"
        ? results[i].value.value
        : null;
    });

    const years = results
      .filter(x => x.status === "fulfilled" && x.value.year)
      .map(x => Number(x.value.year));

    return {
      code,
      name: COUNTRY_NAMES[code] || code,
      ...data,
      year: years.length ? Math.max(...years) : null
    };
  }

  async function getCountries() {
    const url = `${WB}/country?format=json&per_page=400`;
    const result = await getJSON(url);
    const rows = result && result[1] ? result[1] : [];

    return rows
      .filter(c => c.region && c.region.value !== "Aggregates" && c.iso2Code)
      .map(c => ({
        code: c.id,
        iso2: c.iso2Code,
        name: c.name,
        numeric: c.id
      }));
  }

  async function getAllCountryGDP() {
    const url = `${WB}/country/all/indicator/${INDICATORS.gdp}?format=json&per_page=400`;
    const result = await getJSON(url);
    const rows = result && result[1] ? result[1] : [];
    const latestByCountry = new Map();

    rows.forEach(row => {
      if (!row.country || !row.country.id || row.value === null) return;
      if (!latestByCountry.has(row.country.id)) {
        latestByCountry.set(row.country.id, {
          code: row.country.id,
          name: row.country.value,
          gdp: Number(row.value),
          year: Number(row.date)
        });
      }
    });

    return Array.from(latestByCountry.values())
      .sort((a, b) => b.gdp - a.gdp);
  }

  async function getWorldIndicator(indicator) {
    const url = `${WB}/country/WLD/indicator/${indicator}?format=json&per_page=15`;
    const result = await getJSON(url);
    const rows = result && result[1] ? result[1] : [];
    const row = rows.find(x => x.value !== null);
    return row ? { value: Number(row.value), year: Number(row.date) } : null;
  }

  async function getWorldEconomy() {
    const [gdp, population, trade, inflation, growth] = await Promise.allSettled([
      getWorldIndicator(INDICATORS.gdp),
      getWorldIndicator(INDICATORS.population),
      getWorldIndicator(INDICATORS.trade),
      getWorldIndicator(INDICATORS.inflation),
      getWorldIndicator(INDICATORS.growth)
    ]);

    const value = item => item.status === "fulfilled" && item.value
      ? item.value.value : null;

    return {
      gdp: value(gdp),
      population: value(population),
      trade: value(trade),
      inflation: value(inflation),
      growth: value(growth)
    };
  }

  async function getCryptoPrices() {
    const url = "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true";
    const data = await getJSON(url);
    return {
      BTC: {
        price: data.bitcoin?.usd ?? null,
        change: data.bitcoin?.usd_24h_change ?? null
      },
      ETH: {
        price: data.ethereum?.usd ?? null,
        change: data.ethereum?.usd_24h_change ?? null
      }
    };
  }

  async function getCryptoHistory(asset, days = 1) {
    const id = asset === "ETH" ? "ethereum" : "bitcoin";
    const url = `https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=${encodeURIComponent(days)}`;
    const data = await getJSON(url);
    return (data.prices || []).map(point => ({
      time: Number(point[0]),
      value: Number(point[1])
    }));
  }

  async function getFX(base = "EUR") {
    const url = `${FRANKFURTER}/latest?base=${encodeURIComponent(base)}`;
    const data = await getJSON(url);
    return data;
  }

  async function convertCurrency(amount, from, to) {
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 0) {
      throw new Error("Enter a valid amount.");
    }
    if (from === to) return { result: value, rate: 1 };

    const data = await getJSON(
      `${FRANKFURTER}/latest?amount=1&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
    );
    const rate = data.rates && data.rates[to];
    if (!Number.isFinite(rate)) throw new Error("Exchange rate unavailable.");
    return { result: value * rate, rate };
  }

  async function getNews() {
    const url = "https://api.gdeltproject.org/api/v2/doc/doc?query=(economy%20OR%20finance%20OR%20markets)%20sourcelang:english&mode=ArtList&format=json&sort=DateDesc&maxrecords=12";
    const data = await getJSON(url);
    return (data.articles || []).map(item => ({
      title: item.title || "Economic news",
      url: item.url || "#",
      source: item.domain || "International press",
      date: item.seendate || ""
    }));
  }

  window.ArchiveData = {
    INDICATORS,
    COUNTRY_CODES,
    COUNTRY_NAMES,
    getJSON,
    formatMoney,
    formatNumber,
    formatPercent,
    getCountry,
    getCountries,
    getAllCountryGDP,
    getWorldEconomy,
    getCryptoPrices,
    getCryptoHistory,
    getFX,
    convertCurrency,
    getNews
  };
})();
