
"use strict";

(() => {
  const API = window.ArchiveData;

  if (!API) {
    console.error("ArchiveData is missing. Check that data.js loads before script.js.");
    return;
  }

  const $ = id => document.getElementById(id);

  const state = {
    crypto: [],
    fx: null,
    selectedCountry: "USA",
    chartAsset: "BTCUSDT",
    chartInterval: "1d",
    chartHistory: [],
    loading: false
  };

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value == null ? "—" : String(value);
  }

  function setHTML(id, html) {
    const element = $(id);
    if (element) element.innerHTML = html;
  }

  function formatMoney(value, currency = "USD") {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }

    return API.money(value, currency);
  }

  function formatCompact(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }

    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 2
    }).format(Number(value));
  }

  function formatPercent(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }

    const n = Number(value);
    return (n > 0 ? "+" : "") + n.toFixed(2) + "%";
  }

  function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function toast(message) {
    const element = $("toast");

    if (!element) {
      console.info(message);
      return;
    }

    element.textContent = message;
    element.classList.add("show");

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
      element.classList.remove("show");
    }, 3000);
  }

  function showPage(pageName) {
    const target = $("page-" + pageName);

    if (!target) {
      console.warn("Page not found:", pageName);
      return;
    }

    document.querySelectorAll(".page-view").forEach(page => {
      page.classList.toggle("active", page === target);
      page.hidden = page !== target;
    });

    document.querySelectorAll(".nav-item[data-page]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.page === pageName
      );
    });

    if (window.location.hash !== "#" + pageName) {
      history.replaceState(null, "", "#" + pageName);
    }

    if (window.ArchiveGlobe) {
      setTimeout(window.ArchiveGlobe.resize, 100);
    }

    if (pageName === "countries") {
      loadCountry(state.selectedCountry);
    }

    if (pageName === "analytics") {
      loadAnalytics();
    }
  }

  function initNavigation() {
    document.querySelectorAll(".nav-item[data-page]").forEach(button => {
      button.addEventListener("click", () => {
        showPage(button.dataset.page);
      });
    });

    const hash = window.location.hash.replace("#", "");
    const initial = hash && $("page-" + hash) ? hash : "global";

    showPage(initial);
  }

  function fillCountrySelect() {
    const select = $("country-select");
    if (!select) return;

    const current = select.value;

    select.innerHTML = API.countries.map(country =>
      `<option value="${safe(country.code)}">${safe(country.name)}</option>`
    ).join("");

    if (API.countryByCode(current)) {
      select.value = current;
    } else {
      select.value = state.selectedCountry;
    }

    select.addEventListener("change", () => {
      loadCountry(select.value);
    });
  }

  function normalizeCountryName(name) {
    const aliases = {
      "United States of America": "United States",
      "United States": "United States",
      "Russian Federation": "Russian Federation",
      "Republic of Korea": "Korea, Rep.",
      "South Korea": "Korea, Rep.",
      "North Korea": "Korea, Dem. People's Rep.",
      "Türkiye": "Turkiye",
      "Turkey": "Turkiye",
      "Czech Republic": "Czechia",
      "Slovakia": "Slovak Republic",
      "Iran": "Iran, Islamic Rep.",
      "Egypt": "Egypt, Arab Rep.",
      "The Netherlands": "Netherlands",
      "Viet Nam": "Vietnam",
      "Lao PDR": "Lao PDR",
      "Brunei": "Brunei Darussalam",
      "Syria": "Syrian Arab Republic",
      "Tanzania": "Tanzania"
    };

    return aliases[name] || name;
  }

  function selectCountryByName(name) {
    const normalized = normalizeCountryName(name);
    const country = API.countryByName(normalized);

    if (!country) {
      toast("Economic profile is not available for " + name + " yet.");
      return;
    }

    state.selectedCountry = country[0];

    const select = $("country-select");
    if (select) select.value = country[0];

    showPage("countries");
    loadCountry(country[0]);
  }

  function initGlobeEvents() {
    window.addEventListener("archive:country-selected", event => {
      if (event.detail && event.detail.name) {
        selectCountryByName(event.detail.name);
      }
    });
  }

  async function loadCrypto() {
    try {
      const assets = await API.getCrypto();
      state.crypto = assets;

      if (!assets.length) {
        throw new Error("No crypto tickers returned.");
      }

      const bySymbol = symbol =>
        assets.find(asset => asset.symbol === symbol);

      const btc = bySymbol("BTC");
      const eth = bySymbol("ETH");

      if (btc) {
        setText("top-btc", formatMoney(btc.price));
        setText("top-btc-change", formatPercent(btc.change));
      }

      if (eth) {
        setText("top-eth", formatMoney(eth.price));
        setText("top-eth-change", formatPercent(eth.change));
      }

      renderCrypto();
      renderTicker();

      const activePrice = bySymbol(state.chartAsset.replace("USDT", ""));
      if (activePrice) {
        setText("chart-price", formatMoney(activePrice.price));
        setText("chart-change", formatPercent(activePrice.change));
      }

      setText("crypto-source", "Source: Binance · 24-hour market data");
    } catch (error) {
      console.error("Crypto data error:", error);
      setText("crypto-source", "Crypto prices temporarily unavailable.");
    }
  }

  function renderTicker() {
    const target = $("ticker-track");
    if (!target || !state.crypto.length) return;

    target.innerHTML = state.crypto.map(asset => `
      <span class="ticker-item">
        <b>${safe(asset.symbol)}</b>
        <span>${safe(formatMoney(asset.price))}</span>
        <span class="${asset.change >= 0 ? "positive" : "negative"}">
          ${safe(formatPercent(asset.change))}
        </span>
      </span>
    `).join("");
  }

  function renderCrypto() {
    const grid = $("crypto-grid");
    const table = $("crypto-table");

    if (grid) {
      grid.innerHTML = state.crypto.map(asset => `
        <article class="data-card">
          <div class="data-card-top">
            <span>${safe(asset.name)}</span>
            <span>${safe(asset.symbol)}</span>
          </div>
          <strong>${safe(formatMoney(asset.price))}</strong>
          <span class="${asset.change >= 0 ? "positive" : "negative"}">
            ${safe(formatPercent(asset.change))} · 24h
          </span>
        </article>
      `).join("");
    }

    if (table) {
      table.innerHTML = `
        <thead><tr>
          <th>Asset</th><th>Price</th><th>24h change</th>
          <th>24h high</th><th>24h low</th><th>Volume</th>
        </tr></thead>
        <tbody>
          ${state.crypto.map(asset => `
            <tr>
              <td>${safe(asset.name)}</td>
              <td>${safe(formatMoney(asset.price))}</td>
              <td class="${asset.change >= 0 ? "positive" : "negative"}">
                ${safe(formatPercent(asset.change))}
              </td>
              <td>${safe(formatMoney(asset.high))}</td>
              <td>${safe(formatMoney(asset.low))}</td>
              <td>${safe(formatCompact(asset.volume))}</td>
            </tr>
          `).join("")}
        </tbody>
      `;
    }
  }

  async function loadWorld() {
    try {
      const world = await API.getWorld();
      const stats = world.stats || {};

      const gdp = stats.gdp && stats.gdp.value;
      const population = stats.population && stats.population.value;
      const growth = stats.growth && stats.growth.value;
      const inflation = stats.inflation && stats.inflation.value;
      const trade = stats.trade && stats.trade.value;

      setText("world-gdp", gdp ? formatMoney(gdp) : "—");
      setText("world-population", population ? formatCompact(population) : "—");
      setText("world-trade", trade == null ? "—" : numberPercent(trade));
      setText("world-inflation", inflation == null ? "—" : formatPercent(inflation));
      setText("world-growth", growth == null ? "—" : formatPercent(growth));
      setText("world-source", "Source: World Bank · Latest available reporting year");
    } catch (error) {
      console.error("World statistics error:", error);
      setText("world-source", "World statistics temporarily unavailable.");
    }
  }

  function numberPercent(value) {
    return Number(value).toFixed(1) + "%";
  }

  async function loadCountry(code) {
    if (!code) return;

    state.selectedCountry = code;
    setText("country-name", "Loading country data…");
    setText("country-source", "Connecting to World Bank…");

    try {
      const country = await API.getCountry(code);
      const stats = country.stats || {};

      setText("country-name", country.name);

      const labels = {
        gdp: ["GDP", "USD"],
        gdpPerCapita: ["GDP per capita", "USD"],
        growth: ["GDP growth", "%"],
        inflation: ["Inflation", "%"],
        population: ["Population", "people"],
        unemployment: ["Unemployment", "%"],
        trade: ["Trade (% of GDP)", "%"],
        debt: ["Government debt (% of GDP)", "%"]
      };

      const html = Object.entries(labels).map(([key, info]) => {
        const item = stats[key] || {};
        const value = item.value;

        let formatted = "—";

        if (value !== null && value !== undefined && Number.isFinite(Number(value))) {
          if (info[1] === "USD") {
            formatted = key === "gdp" || key === "gdpPerCapita"
              ? formatMoney(value) : formatCompact(value);
          } else if (info[1] === "%") {
            formatted = Number(value).toFixed(2) + "%";
          } else {
            formatted = formatCompact(value);
          }
        }

        return `
          <div class="stat-card">
            <span>${safe(info[0])}</span>
            <strong>${safe(formatted)}</strong>
            <small>${safe(item.year || "Latest available year")}</small>
          </div>
        `;
      }).join("");

      setHTML("country-stats", html);
      setText("country-source", "Source: World Bank · Latest available data; reporting years may differ.");
    } catch (error) {
      console.error("Country data error:", error);
      setText("country-name", "Country data unavailable");
      setText("country-source", "Could not retrieve this country's statistics. Please try again later.");
      setHTML("country-stats", "");
    }
  }

  async function loadRegionalData() {
    try {
      const regions = await API.getRegionalData();

      const html = regions.map(region => `
        <div class="region-row">
          <span>${safe(region.name)}</span>
          <strong>${region.gdp == null ? "—" : safe(formatMoney(region.gdp))}</strong>
          <small>${safe(region.year || "")}</small>
        </div>
      `).join("");

      setHTML("region-list", html);
      setHTML("economy-regions", html);
    } catch (error) {
      console.error("Regional data error:", error);
      setText("region-list", "Regional statistics are unavailable.");
    }
  }

  async function loadTopCountries() {
    try {
      const countries = await API.getTopCountries();

      const html = countries.map((country, index) => `
        <div class="ranking-row">
          <span>${index + 1}</span>
          <strong>${safe(country.name)}</strong>
          <span>${safe(formatCompact(country.value))}</span>
          <small>${safe(country.year)}</small>
        </div>
      `).join("");

      setHTML("top-countries", html);
    } catch (error) {
      console.error("Country ranking error:", error);
      setText("top-countries", "Country rankings are temporarily unavailable.");
    }
  }

  async function loadEconomyTable() {
    const table = $("economy-table");
    if (!table) return;

    try {
      const countries = await API.getTopCountries();

      table.innerHTML = `
        <thead><tr>
          <th>Country</th><th>GDP (current USD)</th><th>Year</th>
        </tr></thead>
        <tbody>
          ${countries.map(country => `
            <tr>
              <td>${safe(country.name)}</td>
              <td>${safe(formatMoney(country.value))}</td>
              <td>${safe(country.year)}</td>
            </tr>
          `).join("")}
        </tbody>
      `;
    } catch (error) {
      console.error("Economy table error:", error);
      table.innerHTML = "<tbody><tr><td>Economic data unavailable.</td></tr></tbody>";
    }
  }

  function loadMarketDirectory() {
    const exchanges = [
      ["NYSE", "New York Stock Exchange", "United States"],
      ["NASDAQ", "NASDAQ", "United States"],
      ["LSE", "London Stock Exchange", "United Kingdom"],
      ["JPX", "Japan Exchange Group", "Japan"],
      ["SSE", "Shanghai Stock Exchange", "China"],
      ["HKEX", "Hong Kong Exchanges", "Hong Kong"],
      ["Euronext", "Euronext", "Europe"],
      ["SIX", "SIX Swiss Exchange", "Switzerland"],
      ["FWB", "Frankfurt Stock Exchange", "Germany"],
      ["NSE", "National Stock Exchange", "India"],
      ["BSE", "BSE India", "India"],
      ["KRX", "Korea Exchange", "South Korea"],
      ["ASX", "Australian Securities Exchange", "Australia"],
      ["TSX", "Toronto Stock Exchange", "Canada"],
      ["B3", "B3 Brasil Bolsa Balcão", "Brazil"],
      ["JSE", "Johannesburg Stock Exchange", "South Africa"]
    ];

    const html = exchanges.map(exchange => `
      <div class="exchange-row">
        <strong>${safe(exchange[0])}</strong>
        <span>${safe(exchange[1])}</span>
        <small>${safe(exchange[2])}</small>
      </div>
    `).join("");

    setHTML("exchange-directory", html);

    const indexRows = [
      ["S&P 500", "US large-cap equities"],
      ["NASDAQ Composite", "US technology-heavy index"],
      ["Dow Jones Industrial Average", "US blue-chip equities"],
      ["DAX", "Germany"],
      ["FTSE 100", "United Kingdom"],
      ["CAC 40", "France"],
      ["Nikkei 225", "Japan"],
      ["Hang Seng", "Hong Kong"],
      ["SSE Composite", "China"],
      ["S&P/ASX 200", "Australia"]
    ];

    const table = $("indices-table");
    if (table) {
      table.innerHTML = `
        <thead><tr><th>Index</th><th>Market</th><th>Live quote</th></tr></thead>
        <tbody>${indexRows.map(row => `
          <tr><td>${safe(row[0])}</td><td>${safe(row[1])}</td>
          <td>Requires market-data provider</td></tr>
        `).join("")}</tbody>
      `;
    }

    setText("index-sp", "—");
    setText("index-nasdaq", "—");
    setText("index-dow", "—");
    setText("index-dax", "—");
    setText("index-ftse", "—");
    setText("index-cac", "—");

    setText("index-sp-change", "Live feed not connected");
    setText("index-nasdaq-change", "Live feed not connected");
    setText("index-dow-change", "Live feed not connected");
    setText("index-dax-change", "Live feed not connected");
    setText("index-ftse-change", "Live feed not connected");
    setText("index-cac-change", "Live feed not connected");
  }

  function loadCommodities() {
    const items = [
      ["Gold", "XAU", "Live quote requires a market-data provider"],
      ["Silver", "XAG", "Live quote requires a market-data provider"],
      ["Crude Oil WTI", "WTI", "Live quote requires a market-data provider"],
      ["Brent Crude", "BRENT", "Live quote requires a market-data provider"],
      ["Natural Gas", "NG", "Live quote requires a market-data provider"],
      ["Copper", "HG", "Live quote requires a market-data provider"]
    ];

    const cards = items.map(item => `
      <article class="data-card">
        <span>${safe(item[0])}</span>
        <strong>${safe(item[1])}</strong>
        <small>${safe(item[2])}</small>
      </article>
    `).join("");

    setHTML("commodity-grid", cards);

    const table = $("commodity-table");
    if (table) {
      table.innerHTML = `
        <thead><tr><th>Commodity</th><th>Symbol</th><th>Quote status</th></tr></thead>
        <tbody>${items.map(item => `
          <tr><td>${safe(item[0])}</td><td>${safe(item[1])}</td>
          <td>Provider required</td></tr>
        `).join("")}</tbody>
      `;
    }
  }

  async function loadFX() {
    try {
      state.fx = await API.getFX("USD");

      const rates = state.fx.rates;
      const popular = ["EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "PLN", "CNY"];

      const html = popular.filter(code => rates[code] != null).map(code => `
        <div class="currency-row">
          <strong>${safe(code)}</strong>
          <span>${safe(number(rates[code], 4))}</span>
          <small>per 1 USD</small>
        </div>
      `).join("");

      setHTML("currency-list", html);

      const table = $("fx-table");
      if (table) {
        table.innerHTML = `
          <thead><tr><th>Currency</th><th>Rate</th><th>Base</th></tr></thead>
          <tbody>${popular.filter(code => rates[code] != null).map(code => `
            <tr><td>${safe(code)}</td><td>${safe(number(rates[code], 4))}</td><td>USD</td></tr>
          `).join("")}</tbody>
        `;
      }

      setText("fx-source", "Frankfurter / ECB reference rates · " + state.fx.date);
    } catch (error) {
      console.error("FX data error:", error);
      setText("fx-source", "Currency rates temporarily unavailable.");
    }
  }

  function number(value, digits = 2) {
    return new Intl.NumberFormat("en-US", {
      maximumFractionDigits: digits
    }).format(Number(value));
  }

  function initConverter() {
    const from = $("convert-from");
    const to = $("convert-to");
    const button = $("convert-button");
    const swap = $("swap-currencies");

    const currencies = [
      "USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD",
      "PLN", "CNY", "INR", "BRL", "SGD", "HKD", "SEK",
      "NOK", "DKK", "NZD", "KRW", "MXN", "ZAR"
    ];

    [from, to].forEach(select => {
      if (!select) return;

      if (!select.options.length) {
        select.innerHTML = currencies.map(code =>
          `<option value="${code}">${code}</option>`
        ).join("");
      }
    });

    if (from && !from.value) from.value = "USD";
    if (to && !to.value) to.value = "EUR";

    if (button) {
      button.addEventListener("click", async () => {
        const amount = $("convert-amount");
        const result = $("convert-result");

        if (!amount || !from || !to || !result) return;

        result.textContent = "Converting…";
        button.disabled = true;

        try {
          const conversion = await API.convertCurrency(
            amount.value,
            from.value,
            to.value
          );

          result.textContent =
            number(conversion.result, 4) + " " + to.value +
            " · Rate date: " + conversion.date;
        } catch (error) {
          console.error("Currency conversion error:", error);
          result.textContent = "Conversion unavailable. Please try again.";
        } finally {
          button.disabled = false;
        }
      });
    }

    if (swap) {
      swap.addEventListener("click", () => {
        if (!from || !to) return;
        const oldFrom = from.value;
        from.value = to.value;
        to.value = oldFrom;
      });
    }
  }

  async function loadChart() {
    const canvas = $("market-chart");
    const empty = $("chart-empty");

    if (!canvas) return;

    try {
      const history = await API.getCryptoHistory(
        state.chartAsset,
        state.chartInterval,
        40
      );

      state.chartHistory = history;
      drawChart();

      if (empty) empty.hidden = true;

      const first = history[0];
      const last = history[history.length - 1];

      setText("chart-start", first ? new Date(first.time).toLocaleDateString() : "—");
      setText("chart-end", last ? new Date(last.time).toLocaleDateString() : "—");
      setText("chart-source", "Source: Binance · " + state.chartInterval);
      setText("chart-price", last ? formatMoney(last.close) : "—");

      if (first && last && first.close) {
        setText("chart-change", formatPercent(
          ((last.close - first.close) / first.close) * 100
        ));
      }
    } catch (error) {
      console.error("Chart error:", error);
      if (empty) {
        empty.hidden = false;
        empty.textContent = "Chart data unavailable for this asset.";
      }
      drawChart();
    }
  }

  function drawChart() {
    const canvas = $("market-chart");
    if (!canvas) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const width = Math.max(canvas.clientWidth, 300);
    const height = Math.max(canvas.clientHeight, 180);
    const ratio = window.devicePixelRatio || 1;

    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const values = state.chartHistory.map(item => item.close).filter(Number.isFinite);

    if (values.length < 2) {
      context.fillStyle = "#b9a477";
      context.font = "13px sans-serif";
      context.fillText("No chart data available", 18, 30);
      return;
    }

    const min = Math.min(...values);
    const max = Math.max(...values);
    const spread = max - min || 1;
    const padding = 22;

    context.strokeStyle = "rgba(190, 158, 95, 0.18)";
    context.lineWidth = 1;

    for (let i = 0; i < 5; i++) {
      const y = padding + (height - padding * 2) * i / 4;
      context.beginPath();
      context.moveTo(padding, y);
      context.lineTo(width - padding, y);
      context.stroke();
    }

    const points = values.map((value, index) => ({
      x: padding + (width - padding * 2) * index / (values.length - 1),
      y: height - padding -
        ((value - min) / spread) * (height - padding * 2)
    }));

    context.beginPath();
    points.forEach((point, index) => {
      if (index === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    });

    context.strokeStyle = "#c6a15c";
    context.lineWidth = 2;
    context.stroke();

    const gradient = context.createLinearGradient(0, padding, 0, height);
    gradient.addColorStop(0, "rgba(198, 161, 92, 0.24)");
    gradient.addColorStop(1, "rgba(198, 161, 92, 0)");

    context.lineTo(points[points.length - 1].x, height - padding);
    context.lineTo(points[0].x, height - padding);
    context.closePath();
    context.fillStyle = gradient;
    context.fill();
  }

  function initChartControls() {
    const tabs = $("chart-tabs");
    const periods = $("chart-periods");

    if (tabs) {
      tabs.addEventListener("click", event => {
        const button = event.target.closest("[data-asset]");
        if (!button) return;

        const asset = button.dataset.asset;

        if (!["BTCUSDT", "ETHUSDT"].includes(asset)) {
          toast("Historical chart currently supports BTC and ETH.");
          return;
        }

        state.chartAsset = asset;

        tabs.querySelectorAll("[data-asset]").forEach(item => {
          item.classList.toggle("active", item === button);
        });

        loadChart();
      });
    }

    if (periods) {
      periods.addEventListener("click", event => {
        const button = event.target.closest("[data-period]");
        if (!button) return;

        const period = button.dataset.period;
        const mapping = {
          "1H": "1h",
          "4H": "4h",
          "1D": "1d",
          "1W": "1w"
        };

        if (!mapping[period]) return;

        state.chartInterval = mapping[period];

        periods.querySelectorAll("[data-period]").forEach(item => {
          item.classList.toggle("active", item === button);
        });

        loadChart();
      });
    }

    window.addEventListener("resize", drawChart);
  }

  async function loadNews() {
    try {
      const result = await API.getNews();
      const message = result.message || "No news feed is connected.";

      setText("news-list", message);
      setText("full-news-list", message);
    } catch (error) {
      console.error("News loading error:", error);
      setText("news-list", "News feed unavailable.");
      setText("full-news-list", "News feed unavailable.");
    }
  }

  async function loadAnalytics() {
    const target = $("analytics-grid");
    if (!target) return;

    target.innerHTML = `
      <div class="data-card">
        <span>Crypto market</span>
        <strong>${state.crypto.length ? "Connected" : "Loading"}</strong>
        <small>Binance public market API</small>
      </div>
      <div class="data-card">
        <span>Currency reference rates</span>
        <strong>${state.fx ? "Connected" : "Loading"}</strong>
        <small>Frankfurter / ECB</small>
      </div>
      <div class="data-card">
        <span>Macroeconomic statistics</span>
        <strong>World Bank</strong>
        <small>Latest available reporting periods</small>
      </div>
      <div class="data-card">
        <span>Stock index quotes</span>
        <strong>Not connected</strong>
        <small>A market-data provider is required</small>
      </div>
      <div class="data-card">
        <span>Commodities quotes</span>
        <strong>Not connected</strong>
        <small>A market-data provider is required</small>
      </div>
      <div class="data-card">
        <span>News feed</span>
        <strong>Unavailable</strong>
        <small>Previous GDELT request was blocked by CORS</small>
      </div>
    `;
  }

  function initSearch() {
    const search = document.querySelector(
      'input[type="search"], #global-search, #search-input'
    );

    if (!search) return;

    search.addEventListener("keydown", event => {
      if (event.key !== "Enter") return;

      const query = search.value.trim().toLowerCase();
      if (!query) return;

      const country = API.countries.find(item =>
        item.name.toLowerCase().includes(query) ||
        item.code.toLowerCase() === query
      );

      if (country) {
        selectCountryByName(country.name);
        return;
      }

      const pageMap = {
        "crypto": "crypto",
        "bitcoin": "crypto",
        "currency": "currencies",
        "currencies": "currencies",
        "forex": "currencies",
        "stock": "stocks",
        "stocks": "stocks",
        "exchange": "stocks",
        "economy": "economy",
        "commodities": "commodities",
        "gold": "commodities",
        "oil": "commodities",
        "news": "news",
        "analytics": "analytics"
      };

      const page = Object.keys(pageMap).find(key => query.includes(key));

      if (page) {
        showPage(pageMap[page]);
      } else {
        toast("No matching country or section found.");
      }
    });
  }

  function setLastUpdated() {
    const now = new Date();
    setText("last-updated", "Last checked: " + now.toLocaleString());
  }

  async function refreshLiveData() {
    await Promise.allSettled([
      loadCrypto(),
      loadFX(),
      loadWorld(),
      loadRegionalData(),
      loadTopCountries(),
      loadEconomyTable(),
      loadNews()
    ]);

    setLastUpdated();
  }

  function init() {
    initNavigation();
    fillCountrySelect();
    initGlobeEvents();
    initConverter();
    initChartControls();
    initSearch();

    loadMarketDirectory();
    loadCommodities();

    if (state.selectedCountry) {
      loadCountry(state.selectedCountry);
    }

    refreshLiveData();
    loadChart();

    // Refresh crypto tickers periodically; macro and reference FX data
    // are not tick-by-tick market feeds.
    setInterval(loadCrypto, 60000);
    setInterval(setLastUpdated, 60000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
