"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const data = window.ArchiveData;

  if (!data) {
    console.error("ArchiveData is missing. Check data.js.");
    return;
  }

  const state = {
    asset: "BTC",
    period: "1",
    crypto: {},
    history: [],
    countries: [],
    selectedCountry: "USA",
    world: null,
    gdpRanking: [],
    fx: null,
    busy: false
  };

  const SAMPLE_COUNTRIES = [
    "USA", "CHN", "DEU", "POL", "GBR", "FRA",
    "JPN", "IND", "BRA", "CAN", "ITA", "ESP",
    "AUS", "KOR", "MEX", "NLD", "CHE", "TUR"
  ];

  const REGIONS = {
    "North America": ["USA", "CAN", "MEX"],
    "Europe": ["DEU", "POL", "GBR", "FRA", "ITA", "ESP", "NLD", "CHE"],
    "Asia": ["CHN", "JPN", "IND", "KOR", "TUR"],
    "South America": ["BRA"],
    "Africa": ["ZAF", "EGY"],
    "Oceania": ["AUS", "NZL"]
  };

  const EXCHANGES = [
    ["NYSE", "New York Stock Exchange", "United States"],
    ["NASDAQ", "NASDAQ", "United States"],
    ["LSE", "London Stock Exchange", "United Kingdom"],
    ["JPX", "Japan Exchange Group", "Japan"],
    ["SSE", "Shanghai Stock Exchange", "China"],
    ["Euronext", "Euronext Paris", "France"],
    ["FWB", "Frankfurt Stock Exchange", "Germany"],
    ["BSE", "Bombay Stock Exchange", "India"],
    ["HKEX", "Hong Kong Exchanges", "Hong Kong"],
    ["TSX", "Toronto Stock Exchange", "Canada"]
  ];

  const INDEX_NAMES = [
    ["S&P 500", "NYSE", "United States"],
    ["NASDAQ Composite", "NASDAQ", "United States"],
    ["Dow Jones", "NYSE", "United States"],
    ["DAX", "Frankfurt Stock Exchange", "Germany"],
    ["FTSE 100", "London Stock Exchange", "United Kingdom"],
    ["CAC 40", "Euronext Paris", "France"]
  ];

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
  }

  function setHTML(id, value) {
    const element = $(id);
    if (element) element.innerHTML = value;
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function money(value, digits = 2) {
    return data.formatMoney(value, digits);
  }

  function number(value) {
    return data.formatNumber(value);
  }

  function percent(value) {
    return data.formatPercent(value);
  }

  function toast(message) {
    const element = $("toast");
    if (!element) return;

    element.textContent = message;
    element.classList.add("show");

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
      element.classList.remove("show");
    }, 3000);
  }

  function showUnavailable(elementId, message = "Data unavailable") {
    const element = $(elementId);
    if (element) element.textContent = message;
  }

  // NAVIGATION

  function openPage(page) {
    document.querySelectorAll(".page-view").forEach(section => {
      section.classList.toggle("active", section.id === "page-" + page);
    });

    document.querySelectorAll(".nav-item").forEach(button => {
      button.classList.toggle("active", button.dataset.page === page);
    });

    if (page === "countries") {
      window.ArchiveGlobe?.init("atlas-globe");
      window.ArchiveGlobe?.resize();
    }

    if (page === "global") {
      window.ArchiveGlobe?.resize();
    }

    if (page === "economy") loadEconomyPage();
    if (page === "stocks") renderStocks();
    if (page === "crypto") renderCryptoPage();
    if (page === "commodities") renderCommodities();
    if (page === "currencies") loadCurrenciesPage();
    if (page === "analytics") renderAnalytics();
    if (page === "news") loadNews(true);

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function initNavigation() {
    document.addEventListener("click", event => {
      const button = event.target.closest("[data-page]");
      if (!button) return;

      event.preventDefault();
      openPage(button.dataset.page);
    });
  }

  // CLOCK

  function updateClock() {
    const now = new Date();
    setText("clock", now.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Warsaw"
    }));
  }

  // WORLD ECONOMY

  async function loadWorldEconomy() {
    try {
      const world = await data.getWorldEconomy();
      state.world = world;

      setText("world-gdp", money(world.gdp, 2));
      setText("world-population", world.population
        ? number(world.population) : "Unavailable");
      setText("world-trade", percent(world.trade));
      setText("world-inflation", percent(world.inflation));
      setText("world-growth", percent(world.growth));

      setText("world-source", "World Bank · latest available annual data");

      renderAnalytics();
    } catch (error) {
      console.error("World economy:", error);
      ["world-gdp", "world-population", "world-trade",
        "world-inflation", "world-growth"].forEach(id => {
        showUnavailable(id);
      });
      setText("world-source", "World Bank data temporarily unavailable");
    }
  }

  // COUNTRY RANKING

  async function loadCountryRanking() {
    try {
      const ranking = await data.getAllCountryGDP();
      state.gdpRanking = ranking;

      const container = $("top-countries");
      if (!container) return;

      container.innerHTML = ranking.slice(0, 10).map((country, index) => `
        <div class="table-row">
          <span>${index + 1}</span>
          <span>${escapeHTML(country.name)}</span>
          <span>${money(country.gdp, 1)}</span>
        </div>
      `).join("");

    } catch (error) {
      console.error("Country ranking:", error);
      setHTML("top-countries",
        '<div class="table-row"><span>—</span><span>Country data unavailable</span><span>—</span></div>'
      );
    }
  }

  // REGIONAL STATISTICS

  async function loadRegionalStatistics() {
    const results = {};

    for (const [region, codes] of Object.entries(REGIONS)) {
      const values = await Promise.allSettled(
        codes.map(code => data.getCountry(code))
      );

      const total = values.reduce((sum, item) => {
        if (item.status === "fulfilled" && item.value.gdp) {
          return sum + item.value.gdp;
        }
        return sum;
      }, 0);

      results[region] = total;
    }

    const container = $("region-list");
    if (!container) return;

    container.innerHTML = Object.entries(results).map(([region, gdp]) => `
      <div>
        <span>${escapeHTML(region)}</span>
        <b>${gdp ? money(gdp, 1) : "—"}</b>
      </div>
    `).join("");
  }

  // COUNTRY PROFILE

  async function loadCountryProfile(code) {
    if (!code) return;

    state.selectedCountry = code;
    setText("country-name", data.COUNTRY_NAMES[code] || code);
    setHTML("country-stats", `
      <div><span>GDP</span><b>Loading…</b></div>
      <div><span>GDP growth</span><b>Loading…</b></div>
      <div><span>Inflation</span><b>Loading…</b></div>
      <div><span>Unemployment</span><b>Loading…</b></div>
      <div><span>Population</span><b>Loading…</b></div>
      <div><span>GDP per capita</span><b>Loading…</b></div>
    `);

    try {
      const country = await data.getCountry(code);

      const rows = [
        ["GDP", money(country.gdp)],
        ["GDP growth", percent(country.growth)],
        ["Inflation", percent(country.inflation)],
        ["Unemployment", percent(country.unemployment)],
        ["Population", number(country.population)],
        ["GDP per capita", money(country.gdpPerCapita)]
      ];

      setHTML("country-stats", rows.map(([label, value]) => `
        <div>
          <span>${label}</span>
          <b>${value}</b>
        </div>
      `).join(""));

      setText("country-source",
        "Source: World Bank · latest available data" +
        (country.year ? " · " + country.year : "")
      );

    } catch (error) {
      console.error("Country profile:", error);
      setHTML("country-stats", `
        <div><span>GDP</span><b>Unavailable</b></div>
        <div><span>GDP growth</span><b>Unavailable</b></div>
        <div><span>Inflation</span><b>Unavailable</b></div>
        <div><span>Unemployment</span><b>Unavailable</b></div>
        <div><span>Population</span><b>Unavailable</b></div>
        <div><span>GDP per capita</span><b>Unavailable</b></div>
      `);
      setText("country-source", "Could not load country data.");
    }
  }

  function initCountrySelection() {
    const selector = $("country-select");

    if (selector) {
      selector.addEventListener("change", () => {
        loadCountryProfile(selector.value);
        window.ArchiveGlobe?.selectCountry(selector.value);
      });
    }

    window.addEventListener("archive:country-selected", event => {
      const code = event.detail?.code;
      if (!code) return;

      if (selector) {
        const exists = Array.from(selector.options).some(
          option => option.value === code
        );

        if (!exists) {
          const option = document.createElement("option");
          option.value = code;
          option.textContent = event.detail.name || code;
          selector.appendChild(option);
        }

        selector.value = code;
      }

      loadCountryProfile(code);
    });

    loadCountryProfile("USA");
  }

  // ECONOMY PAGE

  async function loadEconomyPage() {
    const table = $("economy-table");
    if (!table || table.dataset.loaded === "yes") return;

    table.innerHTML = `
      <tr><td colspan="6">Loading economic indicators…</td></tr>
    `;

    const countries = await Promise.allSettled(
      SAMPLE_COUNTRIES.map(code => data.getCountry(code))
    );

    const valid = countries
      .filter(item => item.status === "fulfilled")
      .map(item => item.value);

    table.innerHTML = valid.map(country => `
      <tr>
        <td>${escapeHTML(country.name)}</td>
        <td>${money(country.gdp, 1)}</td>
        <td>${percent(country.growth)}</td>
        <td>${percent(country.inflation)}</td>
        <td>${percent(country.unemployment)}</td>
        <td>${number(country.population)}</td>
      </tr>
    `).join("");

    if (!valid.length) {
      table.innerHTML = '<tr><td colspan="6">Economic data unavailable.</td></tr>';
    }

    table.dataset.loaded = "yes";

    const cards = $("economy-regions");
    if (cards) {
      cards.innerHTML = Object.entries(REGIONS).map(([name, codes]) => `
        <div class="panel">
          <div class="panel-heading">${escapeHTML(name)}</div>
          <strong>${codes.length} countries tracked</strong>
          <p>World Bank economic indicators</p>
        </div>
      `).join("");
    }
  }

  // CRYPTO

  async function loadCryptoPrices() {
    try {
      const prices = await data.getCryptoPrices();
      state.crypto = prices;

      setText("top-btc", money(prices.BTC.price));
      setText("top-eth", money(prices.ETH.price));
      setText("top-btc-change", percent(prices.BTC.change));
      setText("top-eth-change", percent(prices.ETH.change));

      setChangeStyle("top-btc-change", prices.BTC.change);
      setChangeStyle("top-eth-change", prices.ETH.change);

      updateChartSummary();
      renderCryptoPage();

    } catch (error) {
      console.error("Crypto prices:", error);
      setText("top-btc", "Unavailable");
      setText("top-eth", "Unavailable");
    }
  }

  function setChangeStyle(id, value) {
    const element = $(id);
    if (!element) return;

    element.classList.remove("positive", "negative");
    if (Number(value) > 0) element.classList.add("positive");
    if (Number(value) < 0) element.classList.add("negative");
  }

  function updateChartSummary() {
    const asset = state.asset;
    const item = state.crypto[asset];

    if (item) {
      setText("chart-price", money(item.price));
      setText("chart-change", percent(item.change));
      setChangeStyle("chart-change", item.change);
      setText("chart-icon", asset === "BTC" ? "₿" : "Ξ");
    } else {
      setText("chart-price", "—");
      setText("chart-change", "Not connected");
      setText("chart-icon", asset);
    }
  }

  function initChartControls() {
    $("chart-tabs")?.addEventListener("click", event => {
      const button = event.target.closest("[data-asset]");
      if (!button) return;

      document.querySelectorAll("#chart-tabs button").forEach(item => {
        item.classList.toggle("active", item === button);
      });

      state.asset = button.dataset.asset;
      updateChartSummary();
      loadChart();
    });

    $("chart-periods")?.addEventListener("click", event => {
      const button = event.target.closest("[data-period]");
      if (!button) return;

      document.querySelectorAll("#chart-periods button").forEach(item => {
        item.classList.toggle("active", item === button);
      });

      state.period = button.dataset.period;
      loadChart();
    });
  }

  async function loadChart() {
    const asset = state.asset;
    const empty = $("chart-empty");

    if (!["BTC", "ETH"].includes(asset)) {
      state.history = [];
      drawChart([]);
      if (empty) {
        empty.hidden = false;
        empty.textContent =
          "Live historical data for this instrument is not connected.";
      }
      setText("chart-source", "Historical source not connected");
      setText("chart-start", "—");
      setText("chart-end", "—");
      return;
    }

    if (empty) empty.hidden = true;

    try {
      const days = state.period === "max" ? "max" : state.period;
      const history = await data.getCryptoHistory(asset, days);

      state.history = history;
      drawChart(history);

      setText("chart-source", "CoinGecko · historical market data");

      if (history.length) {
        setText("chart-start", new Date(history[0].time).toLocaleDateString());
        setText("chart-end", new Date(history[history.length - 1].time).toLocaleDateString());
      }

    } catch (error) {
      console.error("Chart:", error);
      state.history = [];
      drawChart([]);

      if (empty) {
        empty.hidden = false;
        empty.textContent = "Could not load historical data.";
      }

      setText("chart-source", "Historical data unavailable");
    }
  }

  function drawChart(points) {
    const canvas = $("market-chart");
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, rect.width || 600);
    const height = Math.max(150, rect.height || 230);
    const ratio = window.devicePixelRatio || 1;

    canvas.width = width * ratio;
    canvas.height = height * ratio;

    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, width, height);

    if (!points || points.length < 2) {
      ctx.fillStyle = "#8b806d";
      ctx.font = "12px Arial";
      ctx.fillText("Historical data unavailable", 15, 25);
      return;
    }

    const values = points.map(point => point.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const padding = { top: 15, right: 12, bottom: 20, left: 12 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;

    const coordinates = values.map((value, index) => ({
      x: padding.left + index / (values.length - 1) * chartWidth,
      y: padding.top + (1 - (value - min) / range) * chartHeight
    }));

    ctx.strokeStyle = "rgba(190, 155, 91, 0.16)";
    ctx.lineWidth = 1;

    for (let i = 0; i < 4; i++) {
      const y = padding.top + i * chartHeight / 3;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();
    }

    const gradient = ctx.createLinearGradient(0, padding.top, 0, height);
    gradient.addColorStop(0, "rgba(196, 158, 87, 0.30)");
    gradient.addColorStop(1, "rgba(196, 158, 87, 0)");

    ctx.beginPath();
    coordinates.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.lineTo(coordinates[coordinates.length - 1].x, height - padding.bottom);
    ctx.lineTo(coordinates[0].x, height - padding.bottom);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.beginPath();
    coordinates.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });

    ctx.strokeStyle = "#c7a361";
    ctx.lineWidth = 2;
    ctx.stroke();

    const last = coordinates[coordinates.length - 1];
    ctx.beginPath();
    ctx.arc(last.x, last.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#e8ce91";
    ctx.fill();
  }

  // CRYPTO PAGE

  function renderCryptoPage() {
    const assets = [
      ["BTC", "Bitcoin", state.crypto.BTC],
      ["ETH", "Ethereum", state.crypto.ETH]
    ];

    const grid = $("crypto-grid");
    const table = $("crypto-table");

    if (grid) {
      grid.innerHTML = assets.map(([symbol, name, item]) => `
        <div class="panel">
          <div class="panel-heading">${symbol}</div>
          <h2>${name}</h2>
          <strong>${item ? money(item.price) : "—"}</strong>
          <p>${item ? percent(item.change) + " · 24h" : "Data unavailable"}</p>
        </div>
      `).join("");
    }

    if (table) {
      table.innerHTML = assets.map(([symbol, name, item]) => `
        <tr>
          <td>${name} (${symbol})</td>
          <td>${item ? money(item.price) : "—"}</td>
          <td>${item ? percent(item.change) : "—"}</td>
          <td>CoinGecko</td>
        </tr>
      `).join("");
    }
  }

  // STOCKS

  function renderStocks() {
    const directory = $("exchange-directory");
    const table = $("indices-table");

    if (directory) {
      directory.innerHTML = EXCHANGES.map(([code, name, country]) => `
        <div class="panel">
          <div class="panel-heading">${escapeHTML(code)}</div>
          <strong>${escapeHTML(name)}</strong>
          <p>${escapeHTML(country)}</p>
        </div>
      `).join("");
    }

    if (table) {
      table.innerHTML = INDEX_NAMES.map(([name, exchange, region]) => `
        <tr>
          <td>${name}</td>
          <td>${exchange}</td>
          <td>${region}</td>
          <td>—</td>
          <td>—</td>
          <td>Live feed not connected</td>
        </tr>
      `).join("");
    }
  }

  function renderIndexStrip() {
    const ids = [
      ["index-sp", "index-sp-change"],
      ["index-nasdaq", "index-nasdaq-change"],
      ["index-dow", "index-dow-change"],
      ["index-dax", "index-dax-change"],
      ["index-ftse", "index-ftse-change"],
      ["index-cac", "index-cac-change"]
    ];

    ids.forEach(([valueId, changeId]) => {
      setText(valueId, "—");
      setText(changeId, "Live source not connected");
    });

    setText("top-sp", "—");
    setText("top-sp-change", "Live source not connected");
  }

  // COMMODITIES

  function renderCommodities() {
    const items = [
      ["Gold", "Precious metals", "USD / troy ounce"],
      ["Silver", "Precious metals", "USD / troy ounce"],
      ["Crude oil WTI", "Energy", "USD / barrel"],
      ["Brent crude", "Energy", "USD / barrel"],
      ["Natural gas", "Energy", "USD / MMBtu"],
      ["Copper", "Industrial metals", "USD / tonne"],
      ["Wheat", "Agriculture", "USD / bushel"],
      ["Corn", "Agriculture", "USD / bushel"]
    ];

    const grid = $("commodity-grid");
    const table = $("commodity-table");

    if (grid) {
      grid.innerHTML = items.slice(0, 4).map(([name, category]) => `
        <div class="panel">
          <div class="panel-heading">${category}</div>
          <h2>${name}</h2>
          <strong>—</strong>
          <p>Price feed not connected</p>
        </div>
      `).join("");
    }

    if (table) {
      table.innerHTML = items.map(([name, market, unit]) => `
        <tr>
          <td>${name}</td>
          <td>${market}</td>
          <td>${unit}</td>
          <td>—</td>
          <td>Source not connected</td>
        </tr>
      `).join("");
    }

    setText("top-gold", "—");
    setText("top-gold-change", "Live source not connected");
    setText("top-oil", "—");
    setText("top-oil-change", "Live source not connected");
  }

  // CURRENCIES

  async function loadCurrenciesPage() {
    try {
      const fx = await data.getFX("EUR");
      state.fx = fx;

      const pairs = [
        ["EUR/USD", fx.rates.USD],
        ["EUR/GBP", fx.rates.GBP],
        ["EUR/PLN", fx.rates.PLN],
        ["EUR/CHF", fx.rates.CHF],
        ["EUR/JPY", fx.rates.JPY],
        ["EUR/CNY", fx.rates.CNY]
      ];

      const table = $("fx-table");
      if (table) {
        table.innerHTML = pairs.map(([pair, rate]) => `
          <tr>
            <td>${pair}</td>
            <td>${Number.isFinite(rate) ? Number(rate).toFixed(4) : "—"}</td>
            <td>ECB reference</td>
            <td>Frankfurter</td>
          </tr>
        `).join("");
      }

      const miniPairs = [
        ["EUR/USD", fx.rates.USD],
        ["EUR/GBP", fx.rates.GBP],
        ["USD/JPY", fx.rates.JPY ? 1 / fx.rates.JPY : null],
        ["EUR/GBP", fx.rates.GBP],
        ["USD/CHF", fx.rates.CHF ? 1 / fx.rates.CHF : null],
        ["USD/CNY", fx.rates.CNY ? 1 / fx.rates.CNY : null]
      ];

      const list = $("currency-list");
      if (list) {
        list.innerHTML = miniPairs.map(([pair, rate]) => `
          <div>
            <span>${pair}</span>
            <b>${Number.isFinite(rate) ? Number(rate).toFixed(4) : "—"}</b>
          </div>
        `).join("");
      }

      setText("fx-source", "Reference rates · ECB via Frankfurter");

    } catch (error) {
      console.error("FX:", error);
      setText("fx-source", "Currency rates temporarily unavailable");
      setHTML("fx-table",
        '<tr><td colspan="4">Exchange rate data unavailable.</td></tr>'
      );
    }
  }

  async function convert() {
    const amount = Number($("convert-amount")?.value);
    const from = $("convert-from")?.value;
    const to = $("convert-to")?.value;

    if (!Number.isFinite(amount) || amount < 0) {
      toast("Please enter a valid amount.");
      return;
    }

    setText("convert-result", "Calculating…");

    try {
      const result = await data.convertCurrency(amount, from, to);
      setText("convert-result",
        `${amount.toLocaleString()} ${from} = ${result.result.toLocaleString(
          "en-US", { maximumFractionDigits: 4 }
        )} ${to}`
      );
    } catch (error) {
      setText("convert-result", "Conversion unavailable. Please try again.");
    }
  }

  function initConverter() {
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

  // ANALYTICS

  function renderAnalytics() {
    const grid = $("analytics-grid");
    if (!grid) return;

    const world = state.world || {};

    const cards = [
      ["Global GDP", money(world.gdp)],
      ["World population", number(world.population)],
      ["Global trade", percent(world.trade)],
      ["World inflation", percent(world.inflation)],
      ["GDP growth", percent(world.growth)],
      ["Countries ranked", state.gdpRanking.length || "Loading…"]
    ];

    grid.innerHTML = cards.map(([label, value]) => `
      <div class="panel">
        <div class="panel-heading">${label}</div>
        <strong>${value}</strong>
        <p>World Bank · latest available data</p>
      </div>
    `).join("");
  }

  // NEWS

  async function loadNews(full = false) {
    const target = full ? $("full-news-list") : $("news-list");
    if (!target) return;

    target.textContent = "Loading international headlines…";

    try {
      const news = await data.getNews();

      if (!news.length) throw new Error("No articles");

      target.innerHTML = news.slice(0, full ? 12 : 5).map(item => `
        <article class="${full ? "full-news-item" : "news-item"}">
          <div class="news-thumb">NEWS</div>
          <div>
            <b>
              <a href="${escapeHTML(item.url)}"
                 target="_blank"
                 rel="noopener noreferrer">
                ${escapeHTML(item.title)}
              </a>
            </b>
            <small>${escapeHTML(item.source)}</small>
          </div>
        </article>
      `).join("");

    } catch (error) {
      console.error("News:", error);
      target.textContent = "News feed temporarily unavailable.";
    }
  }

  // SEARCH

  function initSearch() {
    const search = $("global-search");
    if (!search) return;

    search.addEventListener("keydown", event => {
      if (event.key !== "Enter") return;

      const query = search.value.trim().toLowerCase();
      if (!query) return;

      const match = Object.entries(data.COUNTRY_NAMES).find(
        ([code, name]) =>
          name.toLowerCase().includes(query) ||
          code.toLowerCase() === query
      );

      if (match) {
        openPage("countries");

        const selector = $("country-select");
        if (selector) {
          const exists = Array.from(selector.options).some(
            option => option.value === match[0]
          );

          if (!exists) {
            const option = document.createElement("option");
            option.value = match[0];
            option.textContent = match[1];
            selector.appendChild(option);
          }

          selector.value = match[0];
        }

        window.ArchiveGlobe?.selectCountry(match[0]);
        loadCountryProfile(match[0]);
      } else {
        toast("Country not found. Try its English name.");
      }
    });
  }

  // EXPANDABLE STATISTICS

  function initExpandableStatistics() {
    document.querySelectorAll("[data-expand]").forEach(button => {
      button.addEventListener("click", () => {
        const target = $(button.dataset.expand);
        if (!target) return;

        const isOpen = target.classList.toggle("expanded");
        button.setAttribute("aria-expanded", String(isOpen));
      });
    });

    document.querySelectorAll("details").forEach(details => {
      details.addEventListener("toggle", () => {
        details.classList.toggle("is-open", details.open);
      });
    });
  }

  // TICKER

  function renderTicker() {
    const track = $("ticker-track");
    if (!track) return;

    const entries = [
      "GLOBAL GDP · WORLD BANK DATA",
      "BITCOIN · " + (state.crypto.BTC ? money(state.crypto.BTC.price) : "Loading"),
      "ETHEREUM · " + (state.crypto.ETH ? money(state.crypto.ETH.price) : "Loading"),
      "GLOBAL INFLATION · " + (state.world ? percent(state.world.inflation) : "Loading"),
      "WORLD GDP GROWTH · " + (state.world ? percent(state.world.growth) : "Loading"),
      "MARKET DATA · LIVE SOURCES"
    ];

    track.textContent = entries.join("     ◆     ");
  }

  // UPDATE

  async function refreshDashboard() {
    if (state.busy) return;
    state.busy = true;

    try {
      await Promise.allSettled([
        loadWorldEconomy(),
        loadCryptoPrices(),
        loadCountryRanking(),
        loadRegionalStatistics(),
        loadCurrenciesPage()
      ]);

      renderIndexStrip();
      renderCommodities();
      renderTicker();

      setText("last-updated",
        "Last updated · " + new Date().toLocaleString("en-GB")
      );

    } finally {
      state.busy = false;
    }
  }

  // START

  function start() {
    initNavigation();
    initChartControls();
    initConverter();
    initCountrySelection();
    initSearch();
    initExpandableStatistics();

    renderStocks();
    renderCommodities();
    renderIndexStrip();

    updateClock();
    setInterval(updateClock, 30000);

    refreshDashboard();
    loadChart();
    loadNews(false);

    setInterval(refreshDashboard, 5 * 60 * 1000);

    window.addEventListener("resize", () => {
      if (state.history.length) drawChart(state.history);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
