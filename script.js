"use strict";

(() => {
  const D = window.ArchiveData;
  const $ = id => document.getElementById(id);

  let currentPage = "global";
  let selectedAsset = "BTC";
  let selectedPeriod = 30;
  let countries = [];
  let gdpRanking = [];
  let newsItems = [];
  let cryptoItems = [];
  let currencyData = null;
  let chartPoints = [];
  let toastTimer = null;

  const COUNTRY_NAMES = {
    USA: "United States", CHN: "China", JPN: "Japan",
    DEU: "Germany", IND: "India", GBR: "United Kingdom",
    FRA: "France", ITA: "Italy", CAN: "Canada",
    BRA: "Brazil", RUS: "Russia", KOR: "South Korea",
    AUS: "Australia", ESP: "Spain", MEX: "Mexico",
    IDN: "Indonesia", NLD: "Netherlands", SAU: "Saudi Arabia",
    TUR: "Türkiye", CHE: "Switzerland", POL: "Poland",
    SWE: "Sweden", NOR: "Norway", BEL: "Belgium",
    ARG: "Argentina", ZAF: "South Africa", THA: "Thailand",
    VNM: "Vietnam", PHL: "Philippines", MYS: "Malaysia",
    SGP: "Singapore", EGY: "Egypt", NGA: "Nigeria",
    PAK: "Pakistan", BGD: "Bangladesh", IRN: "Iran",
    ISR: "Israel", ARE: "United Arab Emirates", QAT: "Qatar",
    KWT: "Kuwait", CHL: "Chile", COL: "Colombia",
    PER: "Peru", NZL: "New Zealand", IRL: "Ireland",
    PRT: "Portugal", GRC: "Greece", AUT: "Austria",
    DNK: "Denmark", FIN: "Finland", CZE: "Czechia",
    ROU: "Romania", HUN: "Hungary", UKR: "Ukraine"
  };

  const money = value => {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
    return "$" + new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 2
    }).format(Number(value));
  };

  const compact = value => {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 2
    }).format(Number(value));
  };

  const percent = value => {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
    return `${Number(value) > 0 ? "+" : ""}${Number(value).toFixed(2)}%`;
  };

  const indicatorValue = (item, suffix = "") => {
    if (!item || item.value === null) return "Unavailable";
    return `${compact(item.value)}${suffix}`;
  };

  function toast(message) {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
  }

  function setHTML(id, html) {
    const el = $(id);
    if (el) el.innerHTML = html;
  }

  function safeText(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;",
      '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function showPage(name) {
    const page = document.getElementById(`page-${name}`);
    if (!page) return;

    currentPage = name;
    document.querySelectorAll(".page").forEach(el => el.classList.remove("active"));
    page.classList.add("active");

    document.querySelectorAll(".nav-link").forEach(button => {
      button.classList.toggle("active", button.dataset.page === name);
    });

    const titles = {
      global: "GLOBAL OVERVIEW",
      countries: "COUNTRIES",
      economy: "WORLD ECONOMY",
      stocks: "STOCK MARKETS",
      crypto: "CRYPTOCURRENCY",
      commodities: "COMMODITIES",
      currencies: "CURRENCIES",
      analytics: "ANALYTICS",
      news: "FINANCIAL NEWS"
    };

    setText("page-title", titles[name] || name.toUpperCase());
    window.dispatchEvent(new Event("resize"));

    if (name === "countries" && !countries.length) loadCountries();
    if (name === "economy") loadEconomyPage();
    if (name === "stocks") loadStocksPage();
    if (name === "crypto") loadCryptoPage();
    if (name === "commodities") loadCommoditiesPage();
    if (name === "currencies") loadCurrenciesPage();
    if (name === "analytics") loadAnalyticsPage();
    if (name === "news") loadNewsPage();
  }

  function initNavigation() {
    document.addEventListener("click", event => {
      const button = event.target.closest("[data-page]");
      if (!button) return;
      event.preventDefault();
      showPage(button.dataset.page);
    });
  }

  function initClock() {
    const update = () => {
      const now = new Date();
      setText("clock", now.toLocaleTimeString("en-GB"));
      setText("footer-time", now.toLocaleString("en-GB"));
    };
    update();
    setInterval(update, 1000);
  }

  async function loadWorldEconomy() {
    try {
      const data = await D.getWorldEconomy();

      setText("world-gdp", data.gdp ? money(data.gdp.value) : "Unavailable");
      setText("world-gdp-year", data.gdp ? `Latest available year: ${data.gdp.year}` : "World Bank data unavailable");
      setText("world-population", indicatorValue(data.population));
      setText("world-growth", indicatorValue(data.growth, "%"));
      setText("world-inflation", indicatorValue(data.inflation, "%"));
      setText("world-trade", indicatorValue(data.trade, "%"));
      setText("world-source", "Source: World Bank · Latest available observations; indicator years may differ");
    } catch (error) {
      console.error(error);
      setText("world-gdp", "Unavailable");
      setText("world-population", "Unavailable");
      setText("world-growth", "Unavailable");
      setText("world-inflation", "Unavailable");
      setText("world-trade", "Unavailable");
      setText("world-source", "World Bank connection failed. Reload to retry.");
    }
  }

  async function loadGDP() {
    try {
      gdpRanking = await D.getAllCountryGDP();
      renderTopCountries();
    } catch (error) {
      console.error(error);
      setHTML("top-countries", '<div class="empty-row">Country GDP ranking is temporarily unavailable.</div>');
    }
  }

  function renderTopCountries() {
    const list = gdpRanking.slice(0, 8);
    if (!list.length) {
      setHTML("top-countries", '<div class="empty-row">No GDP ranking data available.</div>');
      return;
    }

    setHTML("top-countries", list.map((item, index) => `
      <div class="data-row">
        <div><strong>${index + 1}. ${safeText(item.name)}</strong><small>GDP · ${safeText(item.year)}</small></div>
        <div class="data-value">${money(item.gdp)}</div>
      </div>
    `).join(""));
  }

  async function loadRegional() {
    try {
      const rows = await D.getRegionalStatistics();
      setHTML("region-list", rows.map(item => `
        <div class="data-row">
          <div><strong>${safeText(item.name)}</strong><small>GDP · ${item.gdp?.year || "No year"}</small></div>
          <div class="data-value">${item.gdp ? money(item.gdp.value) : "Unavailable"}</div>
        </div>
      `).join(""));
    } catch (error) {
      console.error(error);
      setHTML("region-list", '<div class="empty-row">Regional data unavailable.</div>');
    }
  }

  async function loadCurrenciesMini() {
    try {
      currencyData = await D.getCurrencies("USD");
      const preferred = ["EUR", "GBP", "JPY", "CHF", "PLN", "CNY"];
      setHTML("currency-list", preferred.map(code => `
        <div class="data-row">
          <div><strong>${code} / USD</strong><small>USD base · ${currencyData.date || "Reference rate"}</small></div>
          <div class="data-value">${currencyData.rates[code] ? currencyData.rates[code].toFixed(4) : "Unavailable"}</div>
        </div>
      `).join(""));
    } catch (error) {
      console.error(error);
      setHTML("currency-list", '<div class="empty-row">Currency service unavailable. Please try again later.</div>');
    }
  }

  async function loadCryptoMini() {
    try {
      cryptoItems = await D.getCryptoMarkets();
      const btc = cryptoItems.find(x => x.symbol === "BTC");
      const eth = cryptoItems.find(x => x.symbol === "ETH");

      setText("top-btc", btc ? money(btc.price) : "Unavailable");
      setText("top-btc-change", btc ? percent(btc.change) : "No quote");
      setText("top-eth", eth ? money(eth.price) : "Unavailable");
      setText("top-eth-change", eth ? percent(eth.change) : "No quote");

      if (btc) {
        setText("chart-price", money(btc.price));
        setText("chart-change", percent(btc.change) + " · 24H");
      }

      setText("ticker-track", cryptoItems.map(item =>
        `<span class="ticker-item">${safeText(item.symbol)} <b>${money(item.price)}</b> ${percent(item.change)}</span>`
      ).join(""));
    } catch (error) {
      console.error(error);
      setText("top-btc", "Unavailable");
      setText("top-eth", "Unavailable");
      setText("top-btc-change", "Feed unavailable");
      setText("top-eth-change", "Feed unavailable");
      setText("ticker-track", "Cryptocurrency quote feed unavailable. Other economic data is provided separately.");
    }
  }

  function drawChart(points) {
    const canvas = $("market-chart");
    const message = $("chart-empty");
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, rect.width);
    const height = Math.max(160, rect.height);
    const ratio = window.devicePixelRatio || 1;

    canvas.width = width * ratio;
    canvas.height = height * ratio;

    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, width, height);

    if (!points || points.length < 2) {
      if (message) {
        message.style.display = "grid";
        message.textContent = "Historical chart data is not available for this asset.";
      }
      return;
    }

    if (message) message.style.display = "none";

    const values = points.map(p => p.value).filter(Number.isFinite);
    if (values.length < 2) return;

    const min = Math.min(...values);
    const max = Math.max(...values);
    const spread = max - min || 1;
    const pad = { left: 10, right: 12, top: 15, bottom: 20 };
    const chartW = width - pad.left - pad.right;
    const chartH = height - pad.top - pad.bottom;

    ctx.strokeStyle = "rgba(198,161,91,.12)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const y = pad.top + chartH * i / 3;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
    }

    const coords = values.map((value, i) => ({
      x: pad.left + chartW * i / (values.length - 1),
      y: pad.top + chartH - ((value - min) / spread) * chartH
    }));

    const gradient = ctx.createLinearGradient(0, pad.top, 0, height);
    gradient.addColorStop(0, "rgba(198,161,91,.28)");
    gradient.addColorStop(1, "rgba(198,161,91,0)");

    ctx.beginPath();
    coords.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.lineTo(coords[coords.length - 1].x, height - pad.bottom);
    ctx.lineTo(coords[0].x, height - pad.bottom);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.beginPath();
    coords.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.strokeStyle = "#d1ad68";
    ctx.lineWidth = 2;
    ctx.stroke();

    const last = coords[coords.length - 1];
    ctx.beginPath();
    ctx.arc(last.x, last.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = "#f0d9a7";
    ctx.fill();

    setText("chart-start", new Date(points[0].time).toLocaleDateString());
    setText("chart-end", new Date(points[points.length - 1].time).toLocaleDateString());
  }

  async function loadChart() {
    const message = $("chart-empty");
    if (message) {
      message.style.display = "grid";
      message.textContent = "Loading historical data…";
    }

    try {
      let points = [];

      if (selectedAsset === "BTC" || selectedAsset === "ETH") {
        points = await D.getCryptoHistory(selectedAsset, selectedPeriod);
      } else if (selectedAsset === "FOREX") {
        points = await D.getForexHistory();
      } else {
        setText("chart-price", "Unavailable");
        setText("chart-change", "Historical quote feed required");
        setText("chart-source", "No live source connected");
        drawChart([]);
        return;
      }

      chartPoints = points;
      if (points.length) {
        const first = points[0].value;
        const last = points[points.length - 1].value;
        const change = first ? (last - first) / first * 100 : 0;
        setText("chart-price", money(last));
        setText("chart-change", percent(change) + " · selected period");
        setText("chart-source", selectedAsset === "FOREX" ? "Frankfurter · EUR/USD" : "Binance · Historical candles");
      }
      drawChart(points);
    } catch (error) {
      console.error("Chart error:", error);
      setText("chart-source", "Historical data source unavailable");
      drawChart([]);
    }
  }

  function initChartControls() {
    $("chart-tabs")?.addEventListener("click", event => {
      const button = event.target.closest("[data-asset]");
      if (!button) return;
      selectedAsset = button.dataset.asset;
      document.querySelectorAll(".asset-tab").forEach(x => x.classList.toggle("active", x === button));
      loadChart();
    });

    $("chart-periods")?.addEventListener("click", event => {
      const button = event.target.closest("[data-period]");
      if (!button) return;
      selectedPeriod = Number(button.dataset.period);
      document.querySelectorAll("#chart-periods button").forEach(x => x.classList.toggle("active", x === button));
      loadChart();
    });

    window.addEventListener("resize", () => {
      if (chartPoints.length) drawChart(chartPoints);
    });
  }

  async function loadNews() {
    try {
      newsItems = await D.getNews();
      renderNews();
    } catch (error) {
      console.error(error);
      newsItems = [];
      setHTML("news-list", '<div class="empty-row">News service is temporarily unavailable. Please refresh later.</div>');
      setHTML("full-news-list", '<div class="empty-row">News service is temporarily unavailable. Please refresh later.</div>');
    }
  }

  function renderNews() {
    if (!newsItems.length) {
      setHTML("news-list", '<div class="empty-row">No news articles were returned by the news source.</div>');
      setHTML("full-news-list", '<div class="empty-row">No news articles were returned by the news source.</div>');
      return;
    }

    const html = newsItems.map(item => `
      <div class="news-item">
        <a href="${safeText(item.url)}" target="_blank" rel="noopener noreferrer">${safeText(item.title)}</a>
        <small>${safeText(item.domain)} · ${safeText(item.date || "Recent")}</small>
      </div>
    `);

    setHTML("news-list", html.slice(0, 5).join(""));
    setHTML("full-news-list", html.join(""));
  }

  async function loadCountries() {
    try {
      countries = await D.getCountries();
      populateCountrySelect();
      renderCountriesTable(countries);
      loadCountryProfile($("country-select")?.value || "USA");
    } catch (error) {
      console.error(error);
      setHTML("countries-table", '<tr><td colspan="5">Country directory unavailable. Reload to retry.</td></tr>');
    }
  }

  function populateCountrySelect() {
    const select = $("country-select");
    if (!select) return;
    const previous = select.value || "USA";
    select.innerHTML = countries
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(c => `<option value="${safeText(c.code)}">${safeText(c.name)}</option>`)
      .join("");
    select.value = countries.some(c => c.code === previous) ? previous : "USA";
  }

  function renderCountriesTable(rows) {
    setHTML("countries-table", rows.map(c => `
      <tr>
        <td>${safeText(c.name)}</td>
        <td>${safeText(c.region)}</td>
        <td>${safeText(c.income)}</td>
        <td>${safeText(c.capital)}</td>
        <td><button class="table-action" data-country="${safeText(c.code)}">OPEN ↗</button></td>
      </tr>
    `).join("") || '<tr><td colspan="5">No countries found.</td></tr>');
  }

  async function loadCountryProfile(code) {
    if (!code) return;
    setText("country-name", COUNTRY_NAMES[code] || code);
    setHTML("country-stats", '<div class="loading-row">Loading country statistics…</div>');

    try {
      const c = await D.getCountry(code);
      setText("country-name", c.name);
      const stats = [
        ["GDP", c.gdp ? money(c.gdp.value) : "Unavailable"],
        ["GDP PER CAPITA", c.gdpPerCapita ? money(c.gdpPerCapita.value) : "Unavailable"],
        ["POPULATION", indicatorValue(c.population)],
        ["GDP GROWTH", indicatorValue(c.growth, "%")],
        ["INFLATION", indicatorValue(c.inflation, "%")],
        ["TRADE / GDP", indicatorValue(c.trade, "%")],
        ["UNEMPLOYMENT", indicatorValue(c.unemployment, "%")],
        ["CAPITAL", c.capital]
      ];

      setHTML("country-stats", stats.map(([label, value]) => `
        <div class="country-stat"><span>${label}</span><strong>${safeText(value)}</strong></div>
      `).join(""));
      setText("country-source", "Source: World Bank · Values use latest available reporting years");
      const select = $("country-select");
      if (select) select.value = code;
    } catch (error) {
      console.error(error);
      setHTML("country-stats", '<div class="empty-row">Country statistics are unavailable at this time.</div>');
    }
  }

  function initCountryControls() {
    $("country-select")?.addEventListener("change", e => loadCountryProfile(e.target.value));

    $("countries-table")?.addEventListener("click", e => {
      const button = e.target.closest("[data-country]");
      if (!button) return;
      loadCountryProfile(button.dataset.country);
      $("country-select").value = button.dataset.country;
    });

    $("country-search")?.addEventListener("input", e => {
      const q = e.target.value.trim().toLowerCase();
      renderCountriesTable(countries.filter(c =>
        c.name.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q) ||
        c.capital.toLowerCase().includes(q)
      ));
    });

    window.addEventListener("archive:country-selected", e => {
      const code = e.detail?.code;
      if (!code) return;
      showPage("countries");
      if (countries.some(c => c.code === code)) {
        loadCountryProfile(code);
      } else {
        toast("Country profile is not available in the directory.");
      }
    });
  }

  async function loadEconomyPage() {
    if (!$("economy-table")) return;

    try {
      const rows = await D.getCountryTableData();
      setHTML("economy-table", rows.map(c => `
        <tr>
          <td>${safeText(c.name)}</td>
          <td>${c.gdp ? money(c.gdp.value) : "Unavailable"}</td>
          <td>${c.gdpPerCapita ? money(c.gdpPerCapita.value) : "Unavailable"}</td>
          <td>${c.growth ? percent(c.growth.value) : "Unavailable"}</td>
          <td>${c.inflation ? percent(c.inflation.value) : "Unavailable"}</td>
          <td>${c.population ? compact(c.population.value) : "Unavailable"}</td>
        </tr>
      `).join(""));
    } catch (error) {
      console.error(error);
      setHTML("economy-table", '<tr><td colspan="6">Economic data unavailable.</td></tr>');
    }

    try {
      const regions = await D.getRegionalStatistics();
      setHTML("economy-regions", regions.map(r => `
        <div class="metric">
          <span>${safeText(r.name.toUpperCase())}</span>
          <strong>${r.gdp ? money(r.gdp.value) : "Unavailable"}</strong>
          <small>${r.growth ? `Growth ${percent(r.growth.value)}` : "Growth unavailable"}</small>
        </div>
      `).join(""));
    } catch (error) {
      setHTML("economy-regions", '<div class="empty-row">Regional data unavailable.</div>');
    }
  }

  async function loadStocksPage() {
    const indices = D.getIndices();
    setHTML("exchange-directory", indices.map(item => `
      <div class="index-card"><span>${safeText(item.name)}</span><strong>—</strong><small>${safeText(item.status)}</small></div>
    `).join(""));
    setHTML("indices-table", indices.map(item => `
      <tr><td>${safeText(item.name)}</td><td>${safeText(item.market)}</td><td>${safeText(item.symbol)}</td><td>${safeText(item.status)}</td></tr>
    `).join(""));
  }

  async function loadCryptoPage() {
    try {
      const items = await D.getCryptoMarkets();
      cryptoItems = items;

      setHTML("crypto-grid", items.slice(0, 6).map(item => `
        <div class="index-card">
          <span>${safeText(item.symbol)} / USDT</span>
          <strong>${money(item.price)}</strong>
          <small>${percent(item.change)} · 24H CHANGE</small>
        </div>
      `).join(""));

      setHTML("crypto-table", items.map(item => `
        <tr>
          <td>${safeText(item.symbol)}</td>
          <td>${money(item.price)}</td>
          <td>${percent(item.change)}</td>
          <td>${money(item.high)}</td>
          <td>${money(item.low)}</td>
          <td>${money(item.volume)}</td>
        </tr>
      `).join(""));
    } catch (error) {
      console.error(error);
      setHTML("crypto-grid", '<div class="empty-row">Crypto feed unavailable.</div>');
      setHTML("crypto-table", '<tr><td colspan="6">Crypto market data unavailable. Try again later.</td></tr>');
    }
  }

  async function loadCommoditiesPage() {
    const items = D.getCommodities();

    setHTML("commodity-grid", items.map(item => `
      <div class="index-card"><span>${safeText(item.name)}</span><strong>—</strong><small>${safeText(item.status)}</small></div>
    `).join(""));

    setHTML("commodity-table", items.map(item => `
      <tr><td>${safeText(item.name)}</td><td>${safeText(item.symbol)}</td><td>—</td><td>${safeText(item.status)}</td></tr>
    `).join(""));

    setText("top-gold", "—");
  }

  async function loadCurrenciesPage() {
    const from = $("convert-from");
    const to = $("convert-to");
    if (!from || !to) return;

    if (!from.options.length) {
      const codes = D.CURRENCIES || ["USD", "EUR", "GBP", "JPY", "CHF", "PLN"];
      from.innerHTML = codes.map(x => `<option value="${x}">${x}</option>`).join("");
      to.innerHTML = codes.map(x => `<option value="${x}">${x}</option>`).join("");
      from.value = "USD";
      to.value = "EUR";
    }

    try {
      const data = await D.getCurrencies("USD");
      currencyData = data;
      const rows = Object.entries(data.rates).sort((a, b) => a[0].localeCompare(b[0]));
      setHTML("fx-table", rows.map(([code, rate]) => `
        <tr><td>${code}</td><td>${Number(rate).toFixed(5)}</td><td>1 USD</td><td>${safeText(data.date || "Latest reference")}</td></tr>
      `).join(""));
      setText("fx-source", `Source: Frankfurter · Reference rate date: ${data.date || "not supplied"}`);
    } catch (error) {
      console.error(error);
      setHTML("fx-table", '<tr><td colspan="4">Exchange rates unavailable.</td></tr>');
      setText("fx-source", "Currency data source is temporarily unavailable.");
    }
  }

  async function convert() {
    try {
      const amount = Number($("convert-amount")?.value);
      const from = $("convert-from")?.value;
      const to = $("convert-to")?.value;

      if (!from || !to || !Number.isFinite(amount) || amount < 0) {
        throw new Error("Enter a valid amount and currencies.");
      }

      const result = await D.convertCurrency(amount, from, to);
      setText("convert-result",
        `${amount.toLocaleString()} ${from} = ${result.result.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${to}`
      );
      setText("fx-source", `Rate: 1 ${from} = ${result.rate} ${to} · ${result.date || "Reference rate"}`);
    } catch (error) {
      toast(error.message || "Currency conversion failed.");
    }
  }

  function initCurrencyControls() {
    $("convert-button")?.addEventListener("click", convert);
    $("swap-currencies")?.addEventListener("click", () => {
      const from = $("convert-from");
      const to = $("convert-to");
      if (!from || !to) return;
      const old = from.value;
      from.value = to.value;
      to.value = old;
      convert();
    });
  }

  async function loadAnalyticsPage() {
    try {
      const data = await D.getWorldEconomy();
      const cards = [
        ["GLOBAL GDP", data.gdp, "Current US dollars"],
        ["WORLD POPULATION", data.population, "Total population"],
        ["GDP GROWTH", data.growth, "Annual percentage"],
        ["INFLATION", data.inflation, "Consumer prices"],
        ["TRADE", data.trade, "Trade as percentage of GDP"],
        ["GDP PER CAPITA", data.gdpPerCapita, "Current US dollars"]
      ];

      setHTML("analytics-grid", cards.map(([name, item, description]) => `
        <div class="analytics-card">
          <h3>${name}</h3>
          <p>${item ? safeText(compact(item.value)) : "Unavailable"}</p>
          <p>${description}</p>
          <p>Observation year: ${item?.year || "Not available"}</p>
        </div>
      `).join(""));
    } catch (error) {
      console.error(error);
      setHTML("analytics-grid", '<div class="empty-row">Analytics data unavailable.</div>');
    }
  }

  async function loadNewsPage() {
    if (!newsItems.length) await loadNews();
    else renderNews();
  }

  function initGlobeSelection() {
    window.addEventListener("archive:globe-ready", event => {
      countries = event.detail.countries || countries;
      populateCountrySelect();
    });
  }

  async function refreshAll() {
    setText("last-updated", "Refreshing…");

    await Promise.allSettled([
      loadWorldEconomy(),
      loadGDP(),
      loadRegional(),
      loadCurrenciesMini(),
      loadCryptoMini(),
      loadNews()
    ]);

    setText("last-updated", "Last update: " + new Date().toLocaleTimeString());
  }

  function init() {
    initNavigation();
    initClock();
    initChartControls();
    initCountryControls();
    initCurrencyControls();
    initGlobeSelection();

    $("refresh-news")?.addEventListener("click", () => {
      newsItems = [];
      loadNews();
    });

    refreshAll();
    loadChart();

    setInterval(() => {
      loadCryptoMini();
      loadWorldEconomy();
      setText("last-updated", "Last update: " + new Date().toLocaleTimeString());
    }, 5 * 60 * 1000);

    setInterval(loadNews, 15 * 60 * 1000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
