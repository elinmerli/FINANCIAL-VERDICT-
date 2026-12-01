/* THE MONETARY ARCHIVE — DATA ENGINE */
(() => {
  "use strict";

  const API = {
    nbp: "https://api.nbp.pl/api",
    worldBank: "https://api.worldbank.org/v2",
    coin: "https://api.coingecko.com/api/v3"
  };

  const COUNTRY_LIST = [
    ["US","USA","United States","USD",["New York Stock Exchange","NASDAQ"]],
    ["GB","GBR","United Kingdom","GBP",["London Stock Exchange"]],
    ["DE","DEU","Germany","EUR",["Frankfurt Stock Exchange · Xetra"]],
    ["FR","FRA","France","EUR",["Euronext Paris"]],
    ["PL","POL","Poland","PLN",["Warsaw Stock Exchange"]],
    ["JP","JPN","Japan","JPY",["Tokyo Stock Exchange"]],
    ["CN","CHN","China","CNY",["Shanghai Stock Exchange","Shenzhen Stock Exchange"]],
    ["IN","IND","India","INR",["National Stock Exchange of India","BSE"]],
    ["CA","CAN","Canada","CAD",["Toronto Stock Exchange"]],
    ["AU","AUS","Australia","AUD",["Australian Securities Exchange"]],
    ["CH","CHE","Switzerland","CHF",["SIX Swiss Exchange"]],
    ["BR","BRA","Brazil","BRL",["B3"]],
    ["KR","KOR","South Korea","KRW",["Korea Exchange"]],
    ["SG","SGP","Singapore","SGD",["Singapore Exchange"]],
    ["MX","MEX","Mexico","MXN",["Bolsa Mexicana de Valores"]],
    ["ZA","ZAF","South Africa","ZAR",["Johannesburg Stock Exchange"]],
    ["SE","SWE","Sweden","SEK",["Nasdaq Stockholm"]],
    ["NO","NOR","Norway","NOK",["Oslo Børs"]],
    ["DK","DNK","Denmark","DKK",["Nasdaq Copenhagen"]],
    ["CZ","CZE","Czechia","CZK",["Prague Stock Exchange"]],
    ["HU","HUN","Hungary","HUF",["Budapest Stock Exchange"]],
    ["TR","TUR","Türkiye","TRY",["Borsa Istanbul"]],
    ["ID","IDN","Indonesia","IDR",["Indonesia Stock Exchange"]],
    ["TH","THA","Thailand","THB",["Stock Exchange of Thailand"]],
    ["NZ","NZL","New Zealand","NZD",["New Zealand Exchange"]],
    ["AR","ARG","Argentina","ARS",["BYMA"]],
    ["NG","NGA","Nigeria","NGN",["Nigerian Exchange"]],
    ["EG","EGY","Egypt","EGP",["Egyptian Exchange"]],
    ["RU","RUS","Russian Federation","RUB",["Moscow Exchange"]],
    ["UA","UKR","Ukraine","UAH",["Ukrainian Exchange"]]
  ];

  const COUNTRIES = Object.fromEntries(
    COUNTRY_LIST.map(([iso, wb, name, currency, exchanges]) => [
      iso, { iso, wb, name, currency, exchanges }
    ])
  );

  const WB_TO_ISO = Object.fromEntries(
    COUNTRY_LIST.map(([iso, wb]) => [wb, iso])
  );

  const NUMERIC_ISO = {
    US:"840", GB:"826", DE:"276", FR:"250", PL:"616",
    JP:"392", CN:"156", IN:"356", CA:"124", AU:"036",
    CH:"756", BR:"076", KR:"410", SG:"702", MX:"484",
    ZA:"710", SE:"752", NO:"578", DK:"208", CZ:"203",
    HU:"348", TR:"792", ID:"360", TH:"764", NZ:"554",
    AR:"032", NG:"566", EG:"818", RU:"643", UA:"804"
  };

  const CURRENCIES = [
    "USD","EUR","GBP","CHF","JPY","CAD","AUD","CNY","INR",
    "BRL","PLN","SEK","NOK","DKK","CZK","HUF","KRW","SGD",
    "MXN","ZAR","TRY","IDR","THB","NZD","ARS","NGN","EGP",
    "RUB","UAH"
  ];

  const INDICATORS = {
    inflation: {
      code: "FP.CPI.TOTL.ZG",
      name: "Inflation",
      unit: "%"
    },
    gdp: {
      code: "NY.GDP.MKTP.KD.ZG",
      name: "GDP growth",
      unit: "%"
    },
    unemployment: {
      code: "SL.UEM.TOTL.ZS",
      name: "Unemployment",
      unit: "%"
    }
  };

  const cache = new Map();
  let dashboardCache = null;
  let lastSuccessfulDashboard = null;
  let loadingPromise = null;

  function number(value) {
    if (value === null || value === undefined || value === "") return null;
    const result = Number(value);
    return Number.isFinite(result) ? result : null;
  }

  async function getJSON(url, ttl = 300000) {
    const cached = cache.get(url);

    if (cached && Date.now() - cached.time < ttl) {
      return cached.data;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 18000);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const result = await response.json();
      cache.set(url, { time: Date.now(), data: result });
      return result;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function loadNBP() {
    const results = await Promise.allSettled([
      getJSON(`${API.nbp}/exchangerates/tables/a/?format=json`, 300000),
      getJSON(`${API.nbp}/cenyzlota/last/1/?format=json`, 300000)
    ]);

    if (results[0].status !== "fulfilled") {
      throw results[0].reason;
    }

    const table = results[0].value?.[0];
    if (!table?.rates) throw new Error("NBP returned no exchange rates.");

    const plnPerUnit = { PLN: 1 };

    table.rates.forEach(rate => {
      const value = number(rate.mid);
      if (value !== null) plnPerUnit[rate.code] = value;
    });

    const gold = results[1].status === "fulfilled"
      ? results[1].value?.[0]
      : null;

    return {
      plnPerUnit,
      tableDate: table.effectiveDate,
      tableNo: table.no,
      rates: table.rates.map(rate => ({
        code: rate.code,
        name: rate.currency,
        pln: number(rate.mid)
      })),
      goldPLNPerGram: number(gold?.cena),
      goldDate: gold?.data || null
    };
  }

  async function loadBitcoin() {
    const url =
      `${API.coin}/simple/price?ids=bitcoin&vs_currencies=usd` +
      `&include_24hr_change=true&include_market_cap=true` +
      `&include_24hr_vol=true&include_last_updated_at=true`;

    const historyUrl =
      `${API.coin}/coins/bitcoin/market_chart?vs_currency=usd&days=30&interval=daily`;

    const results = await Promise.allSettled([
      getJSON(url, 120000),
      getJSON(historyUrl, 600000)
    ]);

    if (results[0].status !== "fulfilled") {
      throw results[0].reason;
    }

    const btc = results[0].value?.bitcoin;
    if (!btc || number(btc.usd) === null) {
      throw new Error("Bitcoin price is unavailable.");
    }

    const history = results[1].status === "fulfilled"
      ? results[1].value?.prices || []
      : [];

    return {
      usd: number(btc.usd),
      change24h: number(btc.usd_24h_change),
      marketCapUsd: number(btc.usd_market_cap),
      volume24hUsd: number(btc.usd_24h_vol),
      updatedAt: btc.last_updated_at
        ? new Date(btc.last_updated_at * 1000).toISOString()
        : new Date().toISOString(),
      history: history.map(point => ({
        time: point[0],
        value: number(point[1])
      })).filter(point => point.value !== null)
    };
  }

  async function loadBitcoinHistory(days = 30) {
    const safeDays = Math.max(1, Math.min(365, Number(days) || 30));
    const data = await getJSON(
      `${API.coin}/coins/bitcoin/market_chart?vs_currency=usd&days=${safeDays}&interval=daily`,
      600000
    );

    return (data.prices || []).map(point => ({
      time: point[0],
      value: number(point[1])
    })).filter(point => point.value !== null);
  }

  async function loadCountryIndicator(countryCode, indicatorKey) {
    const country = COUNTRIES[countryCode];
    const definition = INDICATORS[indicatorKey];

    if (!country || !definition) return [];

    const url =
      `${API.worldBank}/country/${country.wb}/indicator/${definition.code}` +
      `?format=json&per_page=20`;

    const response = await getJSON(url, 3600000);
    const rows = response?.[1] || [];

    return rows
      .filter(row => row.value !== null)
      .map(row => ({
        country: countryCode,
        countryName: country.name,
        kind: indicatorKey,
        indicatorName: definition.name,
        value: number(row.value),
        year: String(row.date),
        date: String(row.date),
        unit: definition.unit,
        source: "World Bank"
      }))
      .filter(row => row.value !== null)
      .sort((a, b) => Number(b.year) - Number(a.year));
  }

  async function loadEconomy() {
    const countryCodes = COUNTRY_LIST.map(item => item[1]).join(";");
    const jobs = Object.entries(INDICATORS);

    const results = await Promise.allSettled(
      jobs.map(([key, definition]) => {
        const url =
          `${API.worldBank}/country/${countryCodes}/indicator/${definition.code}` +
          `?format=json&per_page=2000`;

        return getJSON(url, 3600000).then(response => ({ key, response }));
      })
    );

    const records = [];
    const errors = [];

    results.forEach((result, index) => {
      const [kind, definition] = jobs[index];

      if (result.status !== "fulfilled") {
        errors.push(`${kind}: ${result.reason?.message || "Unavailable"}`);
        return;
      }

      const rows = result.value.response?.[1] || [];

      rows.forEach(row => {
        if (row.value === null) return;

        const iso = WB_TO_ISO[row.country?.id];
        if (!iso) return;

        records.push({
          country: iso,
          countryName: COUNTRIES[iso].name,
          kind,
          indicatorName: definition.name,
          value: number(row.value),
          year: String(row.date),
          date: String(row.date),
          unit: definition.unit,
          source: "World Bank"
        });
      });
    });

    return {
      records: records.filter(row => row.value !== null),
      errors
    };
  }

  async function loadDashboard(force = false) {
    if (loadingPromise) return loadingPromise;

    if (
      !force &&
      dashboardCache &&
      Date.now() - dashboardCache.checkedAt < 300000
    ) {
      return dashboardCache;
    }

    loadingPromise = (async () => {
      const results = await Promise.allSettled([
        loadNBP(),
        loadBitcoin(),
        loadEconomy()
      ]);

      const fx = results[0].status === "fulfilled" ? results[0].value : null;
      const bitcoin = results[1].status === "fulfilled" ? results[1].value : null;
      const economyResult = results[2].status === "fulfilled"
        ? results[2].value
        : { records: [], errors: [] };

      const dashboard = {
        checkedAt: Date.now(),
        generatedAt: new Date().toISOString(),
        fx,
        bitcoin,
        economy: economyResult.records,
        errors: {
          fx: results[0].status === "rejected" ? results[0].reason.message : null,
          bitcoin: results[1].status === "rejected" ? results[1].reason.message : null,
          economy: results[2].status === "rejected" ? results[2].reason.message : null
        },
        sources: [
          {
            name: "National Bank of Poland",
            status: fx ? "online" : "error",
            date: fx?.tableDate || null,
            detail: "Published exchange-rate table"
          },
          {
            name: "CoinGecko",
            status: bitcoin ? "online" : "error",
            date: bitcoin?.updatedAt || null,
            detail: "Bitcoin market data"
          },
          {
            name: "World Bank",
            status: economyResult.records.length ? "online" : "error",
            date: null,
            detail: "Annual economic indicators"
          }
        ]
      };

      if (fx || bitcoin || economyResult.records.length) {
        dashboardCache = dashboard;
        lastSuccessfulDashboard = dashboard;
      }

      return dashboardCache || dashboard || lastSuccessfulDashboard;
    })().finally(() => {
      loadingPromise = null;
    });

    return loadingPromise;
  }

  function getRate(currency, fx) {
    const source = fx || dashboardCache?.fx;
    if (currency === "PLN") return 1;
    return source?.plnPerUnit?.[currency] ?? null;
  }

  function convert(amount, from, to, fx) {
    const value = number(amount);
    const fromRate = getRate(from, fx);
    const toRate = getRate(to, fx);

    if (
      value === null ||
      fromRate === null ||
      toRate === null ||
      toRate === 0
    ) return null;

    return value * fromRate / toRate;
  }

  function format(value, currency = "USD", digits = 2) {
    if (!Number.isFinite(value)) return "—";

    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
      }).format(value);
    } catch {
      return `${value.toFixed(digits)} ${currency}`;
    }
  }

  function goldIn(currency, fx) {
    const source = fx || dashboardCache?.fx;
    if (!source || !Number.isFinite(source.goldPLNPerGram)) return null;

    const gram = convert(source.goldPLNPerGram, "PLN", currency, source);
    return gram === null ? null : gram * 31.1034768;
  }

  async function getCountryData(code) {
    const country = COUNTRIES[code];
    if (!country) throw new Error("Country data is not configured.");

    const results = await Promise.allSettled(
      Object.keys(INDICATORS).map(key => loadCountryIndicator(code, key))
    );

    return {
      country,
      indicators: results.map((result, index) => ({
        key: Object.keys(INDICATORS)[index],
        name: INDICATORS[Object.keys(INDICATORS)[index]].name,
        rows: result.status === "fulfilled" ? result.value : [],
        latest: result.status === "fulfilled" ? result.value[0] || null : null
      }))
    };
  }

  window.ArchiveData = Object.freeze({
    version: "3.0.0",
    countries: COUNTRIES,
    countryList: COUNTRY_LIST,
    numericISO: NUMERIC_ISO,
    currencies: CURRENCIES,
    indicators: INDICATORS,
    loadDashboard,
    loadBitcoinHistory,
    getCountryData,
    convert,
    format,
    goldIn,
    clearCache() {
      cache.clear();
      dashboardCache = null;
    }
  });
})();
