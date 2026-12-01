
"use strict";

(() => {
  const API = window.ArchiveData;

  if (!API) {
    console.error("ArchiveData not found. Check script order in index.html.");
    return;
  }

  const $ = id => document.getElementById(id);

  const state = {
    selectedAsset: "BTC",
    selectedPeriod: "1D",
    crypto: [],
    fx: null,
    selectedCountry: "USA"
  };

  const ASSETS = {
    BTC: { symbol: "BINANCE:BTCUSDT", name: "BITCOIN", icon: "₿" },
    ETH: { symbol: "BINANCE:ETHUSDT", name: "ETHEREUM", icon: "Ξ" },
    "S&P 500": { symbol: "SP:SPX", name: "S&P 500", icon: "S&P" },
    GOLD: { symbol: "OANDA:XAUUSD", name: "GOLD", icon: "Au" },
    OIL: { symbol: "TVC:USOIL", name: "CRUDE OIL", icon: "OIL" },
    FOREX: { symbol: "FX:EURUSD", name: "EUR / USD", icon: "FX" }
  };

  const INDEXES = [
    { id: "index-sp", change: "index-sp-change", symbol: "SP:SPX" },
    { id: "index-nasdaq", change: "index-nasdaq-change", symbol: "NASDAQ:NDX" },
    { id: "index-dow", change: "index-dow-change", symbol: "DJ:DJI" },
    { id: "index-dax", change: null, symbol: "XETR:DAX" },
    { id: "index-ftse", change: null, symbol: "FTSE:UKX" },
    { id: "index-cac", change: null, symbol: "EURONEXT:PX1" }
  ];

  const $safe = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[ch]);

  function text(id, value) {
    const element = $(id);
    if (element) element.textContent = value == null ? "—" : String(value);
  }

  function html(id, value) {
    const element = $(id);
    if (element) element.innerHTML = value;
  }

  function money(value) {
    return API.money(value, "USD");
  }

  function percent(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return (n > 0 ? "+" : "") + n.toFixed(2) + "%";
  }

  function compact(value) {
    return API.compact(value);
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

  // ---------- TradingView widgets ----------

  function createTVWidget(target, scriptName, config, minHeight = 65) {
    if (!target) return;

    const holder = document.createElement("div");
    holder.className = "archive-tv-widget";
    holder.style.width = "100%";
    holder.style.minWidth = "0";
    holder.style.minHeight = minHeight + "px";
    holder.style.overflow = "hidden";

    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container";
    widget.style.width = "100%";
    widget.style.height = "100%";

    const inner = document.createElement("div");
    inner.className = "tradingview-widget-container__widget";
    inner.style.width = "100%";
    inner.style.minHeight = minHeight + "px";

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.src = "https://s3.tradingview.com/external-embedding/" +
      scriptName + ".js";
    script.async = true;
    script.textContent = JSON.stringify(config);

    widget.append(inner, script);
    holder.appendChild(widget);
    target.appendChild(holder);
  }

  function addSingleTicker(valueId, symbol, height = 60) {
    const value = $(valueId);
    if (!value || value.dataset.tvAdded === "yes") return;

    value.dataset.tvAdded = "yes";
    const parent = value.parentElement;
    if (!parent) return;

    const changeId = valueId.replace("top-", "") + "-change";
    const change = $(changeId);

    value.style.display = "none";
    if (change) change.style.display = "none";

    const holder = document.createElement("div");
    holder.className = "archive-quote-widget";
    holder.style.width = "100%";
    holder.style.minWidth = "0";
    holder.style.height = height + "px";

    parent.appendChild(holder);

    createTVWidget(holder, "embed-widget-single-ticker", {
      symbol,
      width: "100%",
      height,
      locale: "en",
      colorTheme: "dark",
      isTransparent: true,
      displayMode: "regular",
      largeChartUrl: ""
    }, height);
  }

  function loadMarketQuotes() {
    // The top strip's S&P 500, gold and oil values.
    addSingleTicker("top-sp", "SP:SPX", 58);
    addSingleTicker("top-gold", "OANDA:XAUUSD", 58);
    addSingleTicker("top-oil", "TVC:USOIL", 58);

    // Six index cards underneath the main chart.
    INDEXES.forEach(item => {
      const value = $(item.id);
      if (!value || value.dataset.tvAdded === "yes") return;

      value.dataset.tvAdded = "yes";
      const card = value.parentElement;
      if (!card) return;

      value.style.display = "none";
      const change = item.change ? $(item.change) : null;
      if (change) change.style.display = "none";

      const holder = document.createElement("div");
      holder.className = "archive-index-widget";
      holder.style.width = "100%";
      holder.style.minWidth = "0";
      holder.style.height = "62px";
      card.appendChild(holder);

      createTVWidget(holder, "embed-widget-single-ticker", {
        symbol: item.symbol,
        width: "100%",
        height: 62,
        locale: "en",
        colorTheme: "dark",
        isTransparent: true,
        displayMode: "regular",
        largeChartUrl: ""
      }, 62);
    });
  }

  function loadTickerTape() {
    const target = $("ticker-track");
    if (!target || target.dataset.tvAdded === "yes") return;

    target.dataset.tvAdded = "yes";
    target.innerHTML = "";

    createTVWidget(target, "embed-widget-ticker-tape", {
      symbols: [
        { proName: "BINANCE:BTCUSDT", title: "Bitcoin" },
        { proName: "BINANCE:ETHUSDT", title: "Ethereum" },
        { proName: "SP:SPX", title: "S&P 500" },
        { proName: "NASDAQ:NDX", title: "NASDAQ 100" },
        { proName: "DJ:DJI", title: "Dow Jones" },
        { proName: "OANDA:XAUUSD", title: "Gold" },
        { proName: "TVC:USOIL", title: "WTI Oil" },
        { proName: "FX:EURUSD", title: "EUR/USD" }
      ],
      showSymbolLogo: false,
      colorTheme: "dark",
      isTransparent: true,
      displayMode: "adaptive",
      locale: "en"
    }, 70);
  }

  function renderChartWidget() {
    const canvas = $("market-chart");
    if (!canvas) return;

    const asset = ASSETS[state.selectedAsset] || ASSETS.BTC;
    const period = API.periods[state.selectedPeriod] || API.periods["1D"];

    // Replace the old canvas with a real interactive TradingView chart.
    let container = $("archive-market-chart");

    if (!container) {
      container = document.createElement("div");
      container.id = "archive-market-chart";
      container.style.width = "100%";
      container.style.height = "430px";
      container.style.minHeight = "360px";
      container.style.position = "relative";
      container.style.overflow = "hidden";
      container.style.background = "transparent";

      canvas.replaceWith(container);
    } else {
      container.innerHTML = "";
    }

    const chart = document.createElement("div");
    chart.className = "tradingview-widget-container";
    chart.style.width = "100%";
    chart.style.height = "100%";

    const inner = document.createElement("div");
    inner.className = "tradingview-widget-container__widget";
    inner.style.width = "100%";
    inner.style.height = "100%";

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.src =
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;

    script.textContent = JSON.stringify({
      autosize: true,
      symbol: asset.symbol,
      interval: period.interval,
      range: period.range,
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      enable_publishing: false,
      allow_symbol_change: false,
      hide_top_toolbar: true,
      hide_legend: false,
      hide_side_toolbar: true,
      save_image: false,
      calendar: false,
      backgroundColor: "rgba(10, 9, 6, 1)",
      gridColor: "rgba(180, 145, 78, 0.12)",
      withdateranges: true,
      details: true,
      hotlist: false,
      studies: [],
      support_host: "https://www.tradingview.com"
    });

    chart.append(inner, script);
    container.appendChild(chart);

    text("chart-icon", asset.icon);
    text("chart-source", "Market chart · " + asset.symbol);
    text("chart-start", "Historical range: " + state.selectedPeriod);
    text("chart-end", "Interactive chart · TradingView");
    text("chart-price", "Live chart data");
    text("chart-change", "Hover over the chart for historical values");

    const empty = $("chart-empty");
    if (empty) empty.hidden = true;
  }

  function setChartAsset(asset) {
    if (!ASSETS[asset]) return;

    state.selectedAsset = asset;

    const tabs = $("chart-tabs");
    if (tabs) {
      tabs.querySelectorAll("[data-asset]").forEach(button => {
        const value = button.dataset.asset;
        const normalized = value === "BTCUSDT" ? "BTC"
          : value === "ETHUSDT" ? "ETH"
          : value === "SPX" ? "S&P 500"
          : value;

        button.classList.toggle("active", normalized === asset);
      });
    }

    renderChartWidget();
  }

  function setChartPeriod(period) {
    if (!API.periods[period]) return;
    state.selectedPeriod = period;

    const buttons = $("chart-periods");
    if (buttons) {
      buttons.querySelectorAll("[data-period]").forEach(button => {
        button.classList.toggle("active", button.dataset.period === period);
      });
    }

    renderChartWidget();
  }

  function initChartControls() {
    const tabs = $("chart-tabs");
    const periods = $("chart-periods");

    if (tabs) {
      tabs.addEventListener("click", event => {
        const button = event.target.closest("[data-asset]");
        if (!button) return;

        let asset = button.dataset.asset;

        const aliases = {
          BTCUSDT: "BTC",
          ETHUSDT: "ETH",
          SPX: "S&P 500",
          "S&P500": "S&P 500",
          "S&P 500": "S&P 500",
          GOLD: "GOLD",
          OIL: "OIL",
          FOREX: "FOREX"
        };

        asset = aliases[asset] || asset;
        setChartAsset(asset);
      });
    }

    if (periods) {
      periods.addEventListener("click", event => {
        const button = event.target.closest("[data-period]");
        if (!button) return;
        setChartPeriod(button.dataset.period);
      });
    }

    renderChartWidget();
  }

  // ---------- Navigation ----------

  function showPage(name) {
    const page = $("page-" + name);
    if (!page) return;

    document.querySelectorAll(".page-view").forEach(element => {
      const active = element === page;
      element.classList.toggle("active", active);
      element.hidden = !active;
    });

    document.querySelectorAll(".nav-item[data-page]").forEach(button => {
      button.classList.toggle("active", button.dataset.page === name);
    });

    if (location.hash !== "#" + name) {
      history.replaceState(null, "", "#" + name);
    }

    if (window.ArchiveGlobe) {
      setTimeout(window.ArchiveGlobe.resize, 150);
    }

    if (name === "countries") loadCountry(state.selectedCountry);
    if (name === "analytics") loadAnalytics();
  }

  function initNavigation() {
    document.querySelectorAll(".nav-item[data-page]").forEach(button => {
      button.addEventListener("click", () => showPage(button.dataset.page));
    });

    const hash = location.hash.slice(1);
    showPage($("page-" + hash) ? hash : "global");
  }

  // ---------- Crypto ----------

  async function loadCrypto() {
    try {
      state.crypto = await API.getCrypto();
      if (!state.crypto.length) throw new Error("No crypto quotes returned.");

      const btc = state.crypto.find(item => item.symbol === "BTC");
      const eth = state.crypto.find(item => item.symbol === "ETH");

      if (btc) {
        text("top-btc", money(btc.price));
        text("top-btc-change", percent(btc.change));
      }

      if (eth) {
        text("top-eth", money(eth.price));
        text("top-eth-change", percent(eth.change));
      }

      const grid = $("crypto-grid");
      if (grid) {
        grid.innerHTML = state.crypto.map(item => `
          <article class="data-card">
            <div class="data-card-top">
              <span>${$safe(item.symbol)}</span>
              <span>24H</span>
            </div>
            <strong>${$safe(money(item.price))}</strong>
            <span class="${item.change >= 0 ? "positive" : "negative"}">
              ${$safe(percent(item.change))}
            </span>
          </article>
        `).join("");
      }

      const table = $("crypto-table");
      if (table) {
        table.innerHTML = `
          <thead><tr>
            <th>Asset</th><th>Price</th><th>24h change</th>
            <th>High</th><th>Low</th><th>Volume</th>
          </tr></thead>
          <tbody>${state.crypto.map(item => `
            <tr>
              <td>${$safe(item.symbol)}</td>
              <td>${$safe(money(item.price))}</td>
              <td class="${item.change >= 0 ? "positive" : "negative"}">
                ${$safe(percent(item.change))}
              </td>
              <td>${$safe(money(item.high))}</td>
              <td>${$safe(money(item.low))}</td>
              <td>${$safe(compact(item.volume))}</td>
            </tr>
          `).join("")}</tbody>
        `;
      }

      text("crypto-source", "Binance · 24-hour market data");
    } catch (error) {
      console.error("Crypto loading error:", error);
      text("crypto-source", "Crypto market data temporarily unavailable.");
    }
  }

  // ---------- World economy ----------

  async function loadWorld() {
    try {
      const world = await API.getWorld();
      const stats = world.stats || {};

      const gdp = stats.gdp?.value;
      const population = stats.population?.value;
      const trade = stats.trade?.value;
      const inflation = stats.inflation?.value;
      const growth = stats.growth?.value;

      text("world-gdp", gdp == null ? "—" : money(gdp));
      text("world-population", population == null ? "—" : compact(population));
      text("world-trade", trade == null ? "—" : Number(trade).toFixed(1) + "%");
      text("world-inflation", inflation == null ? "—" : percent(inflation));
      text("world-growth", growth == null ? "—" : percent(growth));
      text("world-source", "World Bank · Latest available reporting year");
    } catch (error) {
      console.error("World data error:", error);
      text("world-source", "World Bank data temporarily unavailable.");
    }
  }

  async function loadRegionalData() {
    try {
      const rows = await API.getRegionalData();

      const markup = rows.map(row => `
        <div class="region-row">
          <span>${$safe(row.name)}</span>
          <strong>${row.gdp == null ? "—" : $safe(money(row.gdp))}</strong>
          <small>${$safe(row.year || "")}</small>
        </div>
      `).join("");

      html("region-list", markup);
      html("economy-regions", markup);
    } catch (error) {
      console.error("Regional data error:", error);
      text("region-list", "Regional data temporarily unavailable.");
    }
  }

  async function loadTopCountries() {
    try {
      const rows = await API.getTopCountries();

      html("top-countries", rows.map((row, index) => `
        <div class="ranking-row">
          <span>${index + 1}</span>
          <strong>${$safe(row.name)}</strong>
          <span>${$safe(compact(row.value))}</span>
          <small>${$safe(row.year)}</small>
        </div>
      `).join(""));
    } catch (error) {
      console.error("Country ranking error:", error);
      text("top-countries", "Country ranking temporarily unavailable.");
    }
  }

  async function loadEconomyTable() {
    const table = $("economy-table");
    if (!table) return;

    try {
      const rows = await API.getTopCountries();

      table.innerHTML = `
        <thead><tr><th>Country</th><th>GDP (USD)</th><th>Year</th></tr></thead>
        <tbody>${rows.map(row => `
          <tr>
            <td>${$safe(row.name)}</td>
            <td>${$safe(money(row.value))}</td>
            <td>${$safe(row.year)}</td>
          </tr>
        `).join("")}</tbody>
      `;
    } catch (error) {
      console.error("Economy table error:", error);
      table.innerHTML = "<tbody><tr><td>Economic data unavailable.</td></tr></tbody>";
    }
  }

  // ---------- Countries ----------

  function initCountrySelect() {
    const select = $("country-select");
    if (!select) return;

    select.innerHTML = API.countries.map(country =>
      `<option value="${$safe(country.code)}">${$safe(country.name)}</option>`
    ).join("");

    select.value = state.selectedCountry;

    select.addEventListener("change", () => loadCountry(select.value));
  }

  async function loadCountry(code) {
    if (!code) return;

    state.selectedCountry = code;
    text("country-name", "Loading country data…");
    text("country-source", "Connecting to World Bank…");

    try {
      const country = await API.getCountry(code);
      text("country-name", country.name);

      const labels = [
        ["gdp", "GDP", "money"],
        ["gdpPerCapita", "GDP per capita", "money"],
        ["growth", "GDP growth", "percent"],
        ["inflation", "Inflation", "percent"],
        ["population", "Population", "compact"],
        ["unemployment", "Unemployment", "percent"],
        ["trade", "Trade (% of GDP)", "percent"],
        ["debt", "Government debt (% of GDP)", "percent"]
      ];

      html("country-stats", labels.map(([key, label, format]) => {
        const item = country.stats[key] || {};
        let value = "—";

        if (item.value != null) {
          if (format === "money") value = money(item.value);
          if (format === "compact") value = compact(item.value);
          if (format === "percent") value = Number(item.value).toFixed(2) + "%";
        }

        return `
          <div class="stat-card">
            <span>${$safe(label)}</span>
            <strong>${$safe(value)}</strong>
            <small>${$safe(item.year || "Latest available year")}</small>
          </div>
        `;
      }).join(""));

      text("country-source", "World Bank · Latest available data; years may differ by indicator.");
    } catch (error) {
      console.error("Country loading error:", error);
      text("country-name", "Country data unavailable");
      text("country-source", "Could not retrieve statistics. Try again later.");
      html("country-stats", "");
    }
  }

  function selectCountryByName(name) {
    const country = API.countryByName(name);
    if (!country) {
      toast("Economic profile not available for " + name + ".");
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
      if (event.detail?.name) selectCountryByName(event.detail.name);
    });
  }

  // ---------- Exchanges and commodities ----------

  function loadMarketDirectory() {
    const exchanges = [
      ["NYSE","New York Stock Exchange","United States"],
      ["NASDAQ","NASDAQ","United States"],
      ["LSE","London Stock Exchange","United Kingdom"],
      ["JPX","Japan Exchange Group","Japan"],
      ["SSE","Shanghai Stock Exchange","China"],
      ["HKEX","Hong Kong Exchanges","Hong Kong"],
      ["EURONEXT","Euronext","Europe"],
      ["SIX","SIX Swiss Exchange","Switzerland"],
      ["FWB","Frankfurt Stock Exchange","Germany"],
      ["NSE","National Stock Exchange","India"],
      ["BSE","BSE India","India"],
      ["KRX","Korea Exchange","South Korea"],
      ["ASX","Australian Securities Exchange","Australia"],
      ["TSX","Toronto Stock Exchange","Canada"],
      ["B3","B3 Brasil Bolsa Balcão","Brazil"],
      ["JSE","Johannesburg Stock Exchange","South Africa"]
    ];

    html("exchange-directory", exchanges.map(row => `
      <div class="exchange-row">
        <strong>${$safe(row[0])}</strong>
        <span>${$safe(row[1])}</span>
        <small>${$safe(row[2])}</small>
      </div>
    `).join(""));

    const indexes = [
      ["S&P 500","United States","SP:SPX"],
      ["NASDAQ 100","United States","NASDAQ:NDX"],
      ["Dow Jones","United States","DJ:DJI"],
      ["DAX","Germany","XETR:DAX"],
      ["FTSE 100","United Kingdom","FTSE:UKX"],
      ["CAC 40","France","EURONEXT:PX1"],
      ["Nikkei 225","Japan","TVC:NI225"],
      ["Hang Seng","Hong Kong","HSI:HSI"],
      ["SSE Composite","China","SSE:000001"],
      ["S&P/ASX 200","Australia","ASX:XJO"]
    ];

    const table = $("indices-table");
    if (table) {
      table.innerHTML = `
        <thead><tr><th>Index</th><th>Market</th><th>Symbol</th></tr></thead>
        <tbody>${indexes.map(row => `
          <tr><td>${$safe(row[0])}</td><td>${$safe(row[1])}</td>
          <td>${$safe(row[2])}</td></tr>
        `).join("")}</tbody>
      `;
    }
  }

  function loadCommodities() {
    const rows = [
      ["Gold","XAUUSD","OANDA:XAUUSD"],
      ["Silver","XAGUSD","OANDA:XAGUSD"],
      ["WTI Crude Oil","USOIL","TVC:USOIL"],
      ["Brent Crude","UKOIL","TVC:UKOIL"],
      ["Natural Gas","NATGAS","CAPITALCOM:NATURALGAS"],
      ["Copper","COPPER","COMEX:HG1!"]
    ];

    html("commodity-grid", rows.map(row => `
      <article class="data-card">
        <span>${$safe(row[0])}</span>
        <strong>${$safe(row[1])}</strong>
        <small>${$safe(row[2])}</small>
      </article>
    `).join(""));

    const table = $("commodity-table");
    if (table) {
      table.innerHTML = `
        <thead><tr><th>Commodity</th><th>Symbol</th><th>Market symbol</th></tr></thead>
        <tbody>${rows.map(row => `
          <tr><td>${$safe(row[0])}</td><td>${$safe(row[1])}</td>
          <td>${$safe(row[2])}</td></tr>
        `).join("")}</tbody>
      `;
    }
  }

  // ---------- FX converter ----------

  async function loadFX() {
    try {
      state.fx = await API.getFX("USD");
      const rates = state.fx.rates;
      const popular = ["EUR","GBP","JPY","CHF","CAD","AUD","PLN","CNY"];

      html("currency-list", popular.filter(code => rates[code] != null).map(code => `
        <div class="currency-row">
          <strong>${$safe(code)}</strong>
          <span>${$safe(API.fmt(rates[code], 4))}</span>
          <small>per 1 USD</small>
        </div>
      `).join(""));

      const table = $("fx-table");
      if (table) {
        table.innerHTML = `
          <thead><tr><th>Currency</th><th>Rate</th><th>Base</th></tr></thead>
          <tbody>${popular.filter(code => rates[code] != null).map(code => `
            <tr><td>${$safe(code)}</td><td>${$safe(API.fmt(rates[code], 4))}</td><td>USD</td></tr>
          `).join("")}</tbody>
        `;
      }

      text("fx-source", "Frankfurter / ECB reference rates · " + state.fx.date);
    } catch (error) {
      console.error("FX error:", error);
      text("fx-source", "Currency rates temporarily unavailable.");
    }
  }

  function initConverter() {
    const from = $("convert-from");
    const to = $("convert-to");
    const button = $("convert-button");
    const swap = $("swap-currencies");

    const codes = [
      "USD","EUR","GBP","JPY","CHF","CAD","AUD","PLN","CNY",
      "INR","BRL","SGD","HKD","SEK","NOK","DKK","NZD","KRW","MXN","ZAR"
    ];

    [from, to].forEach(select => {
      if (!select) return;
      if (!select.options.length) {
        select.innerHTML = codes.map(code =>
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
            amount.value, from.value, to.value
          );

          result.textContent =
            API.fmt(conversion.result, 4) + " " + to.value +
            " · " + conversion.date;
        } catch (error) {
          console.error("Conversion error:", error);
          result.textContent = "Conversion unavailable.";
        } finally {
          button.disabled = false;
        }
      });
    }

    if (swap) {
      swap.addEventListener("click", () => {
        if (!from || !to) return;
        const old = from.value;
        from.value = to.value;
        to.value = old;
      });
    }
  }

  // ---------- News and analytics ----------

  function loadNews() {
    text("news-list", "A live news provider has not been connected.");
    text("full-news-list", "A live news provider has not been connected.");
  }

  function loadAnalytics() {
    html("analytics-grid", `
      <div class="data-card"><span>Crypto market</span>
        <strong>Binance</strong><small>Public market API</small></div>
      <div class="data-card"><span>Market charts and quotes</span>
        <strong>TradingView</strong><small>Interactive market widgets</small></div>
      <div class="data-card"><span>Currency reference rates</span>
        <strong>Frankfurter</strong><small>ECB reference data</small></div>
      <div class="data-card"><span>Macroeconomic statistics</span>
        <strong>World Bank</strong><small>Latest available reporting periods</small></div>
      <div class="data-card"><span>News</span>
        <strong>Not connected</strong><small>No headlines are fabricated</small></div>
    `);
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

      const pages = {
        bitcoin: "crypto", ethereum: "crypto", crypto: "crypto",
        currency: "currencies", currencies: "currencies", forex: "currencies",
        stock: "stocks", stocks: "stocks", exchange: "stocks",
        economy: "economy", commodities: "commodities", gold: "commodities",
        oil: "commodities", news: "news", analytics: "analytics"
      };

      const key = Object.keys(pages).find(item => query.includes(item));
      if (key) showPage(pages[key]);
      else toast("No matching country or section found.");
    });
  }

  function updateTimestamp() {
    text("last-updated", "Last checked: " + new Date().toLocaleString());
  }

  async function refreshData() {
    await Promise.allSettled([
      loadCrypto(),
      loadFX(),
      loadWorld(),
      loadRegionalData(),
      loadTopCountries(),
      loadEconomyTable()
    ]);

    updateTimestamp();
  }

  function init() {
    initNavigation();
    initCountrySelect();
    initGlobeEvents();
    initConverter();
    initSearch();
    initChartControls();

    loadMarketDirectory();
    loadCommodities();
    loadMarketQuotes();
    loadTickerTape();
    loadNews();

    loadCountry(state.selectedCountry);
    refreshData();

    setInterval(loadCrypto, 60000);
    setInterval(updateTimestamp, 60000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
/* =========================================
   THE MONETARY ARCHIVE
   EXPANDABLE INTERACTIVE CHARTS
   ========================================= */

(() => {
  "use strict";

  const ASSETS = {
    BTC: {
      title: "BITCOIN / USD",
      symbol: "BINANCE:BTCUSDT"
    },
    ETH: {
      title: "ETHEREUM / USD",
      symbol: "BINANCE:ETHUSDT"
    },
    "S&P 500": {
      title: "S&P 500",
      symbol: "SP:SPX"
    },
    NASDAQ: {
      title: "NASDAQ 100",
      symbol: "NASDAQ:NDX"
    },
    "DOW JONES": {
      title: "DOW JONES",
      symbol: "DJ:DJI"
    },
    DAX: {
      title: "DAX GERMANY",
      symbol: "XETR:DAX"
    },
    FTSE: {
      title: "FTSE 100",
      symbol: "FTSE:UKX"
    },
    CAC: {
      title: "CAC 40",
      symbol: "EURONEXT:PX1"
    },
    GOLD: {
      title: "GOLD / USD",
      symbol: "OANDA:XAUUSD"
    },
    OIL: {
      title: "CRUDE OIL",
      symbol: "TVC:USOIL"
    },
    FOREX: {
      title: "EUR / USD",
      symbol: "FX:EURUSD"
    },
    SILVER: {
      title: "SILVER / USD",
      symbol: "OANDA:XAGUSD"
    }
  };

  const PERIODS = {
    "1D": { range: "1D", interval: "60" },
    "1W": { range: "5D", interval: "60" },
    "1M": { range: "1M", interval: "D" },
    "3M": { range: "3M", interval: "D" },
    "1Y": { range: "12M", interval: "W" },
    "ALL": { range: "ALL", interval: "M" }
  };

  let currentAsset = "BTC";
  let currentPeriod = "1D";
  let modal;
  let chartContainer;

  function createModal() {
    if (document.getElementById("archive-expanded-modal")) {
      modal = document.getElementById("archive-expanded-modal");
      chartContainer = modal.querySelector(".archive-modal-chart");
      return;
    }

    modal = document.createElement("div");
    modal.id = "archive-expanded-modal";
    modal.className = "archive-modal";

    modal.innerHTML = `
      <section class="archive-modal-window"
        role="dialog"
        aria-modal="true"
        aria-label="Expanded market chart">

        <header class="archive-modal-header">
          <div>
            <div class="archive-modal-title" id="archive-modal-title">
              BITCOIN / USD
            </div>
            <div class="archive-modal-subtitle">
              INTERACTIVE MARKET HISTORY · TRADINGVIEW
            </div>
          </div>

          <button type="button"
            class="archive-modal-close"
            aria-label="Close chart">
            ×
          </button>
        </header>

        <nav class="archive-modal-periods" aria-label="Chart period">
          <button type="button" data-modal-period="1D">1D</button>
          <button type="button" data-modal-period="1W">1W</button>
          <button type="button" data-modal-period="1M">1M</button>
          <button type="button" data-modal-period="3M">3M</button>
          <button type="button" data-modal-period="1Y">1Y</button>
          <button type="button" data-modal-period="ALL">ALL</button>
        </nav>

        <div class="archive-modal-chart"
          id="archive-modal-chart"></div>

        <footer class="archive-modal-note">
          Move the cursor over the chart to inspect historical prices
          and timestamps. Available history depends on the selected
          market and the data provider.
        </footer>
      </section>
    `;

    document.body.appendChild(modal);

    chartContainer = modal.querySelector("#archive-modal-chart");

    modal.querySelector(".archive-modal-close")
      .addEventListener("click", closeModal);

    modal.addEventListener("click", event => {
      if (event.target === modal) closeModal();
    });

    modal.querySelectorAll("[data-modal-period]").forEach(button => {
      button.addEventListener("click", () => {
        currentPeriod = button.dataset.modalPeriod;
        updatePeriodButtons();
        renderExpandedChart();
      });
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && modal.classList.contains("is-open")) {
        closeModal();
      }
    });
  }

  function updatePeriodButtons() {
    if (!modal) return;

    modal.querySelectorAll("[data-modal-period]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.modalPeriod === currentPeriod
      );
    });
  }

  function renderExpandedChart() {
    if (!chartContainer) return;

    const asset = ASSETS[currentAsset] || ASSETS.BTC;
    const period = PERIODS[currentPeriod] || PERIODS["1D"];

    chartContainer.innerHTML = "";

    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container";
    widget.style.width = "100%";
    widget.style.height = "100%";

    const inner = document.createElement("div");
    inner.className = "tradingview-widget-container__widget";
    inner.style.width = "100%";
    inner.style.height = "100%";

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.async = true;
    script.src =
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";

    script.textContent = JSON.stringify({
      autosize: true,
      symbol: asset.symbol,
      interval: period.interval,
      range: period.range,
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      enable_publishing: false,
      allow_symbol_change: true,
      hide_top_toolbar: false,
      hide_legend: false,
      hide_side_toolbar: false,
      save_image: false,
      calendar: false,
      backgroundColor: "rgba(10, 9, 6, 1)",
      gridColor: "rgba(190, 145, 65, 0.13)",
      withdateranges: true,
      details: true,
      hotlist: false,
      studies: [],
      support_host: "https://www.tradingview.com"
    });

    widget.append(inner, script);
    chartContainer.appendChild(widget);
  }

  function openModal(assetName) {
    if (!ASSETS[assetName]) assetName = "BTC";

    currentAsset = assetName;
    currentPeriod = "1D";

    createModal();

    const title = modal.querySelector("#archive-modal-title");
    title.textContent = ASSETS[currentAsset].title;

    updatePeriodButtons();

    modal.classList.add("is-open");
    document.body.style.overflow = "hidden";

    renderExpandedChart();
  }

  function closeModal() {
    if (!modal) return;

    modal.classList.remove("is-open");
    document.body.style.overflow = "";

    if (chartContainer) chartContainer.innerHTML = "";
  }

  function detectAsset(element) {
    const content = (element.innerText || "").toUpperCase();

    if (content.includes("BITCOIN") || /\bBTC\b/.test(content)) return "BTC";
    if (content.includes("ETHEREUM") || /\bETH\b/.test(content)) return "ETH";
    if (content.includes("S&P 500") || content.includes("S&P500")) return "S&P 500";
    if (content.includes("NASDAQ")) return "NASDAQ";
    if (content.includes("DOW JONES")) return "DOW JONES";
    if (content.includes("DAX")) return "DAX";
    if (content.includes("FTSE")) return "FTSE";
    if (content.includes("CAC 40") || /\bCAC\b/.test(content)) return "CAC";
    if (content.includes("GOLD") || content.includes("ЗОЛОТО")) return "GOLD";
    if (content.includes("OIL") || content.includes("НЕФТЬ")) return "OIL";
    if (content.includes("SILVER") || content.includes("СЕРЕБРО")) return "SILVER";
    if (content.includes("FOREX") || content.includes("EUR/USD")) return "FOREX";

    return null;
  }

  function addExpandButton(container, assetName) {
    if (!container || !ASSETS[assetName]) return;
    if (container.querySelector(".archive-expand-button")) return;

    if (getComputedStyle(container).position === "static") {
      container.style.position = "relative";
    }

    const button = document.createElement("button");
    button.type = "button";
    button.className = "archive-expand-button";
    button.title = "Open expanded chart";
    button.setAttribute("aria-label", "Open expanded chart");
    button.textContent = "⛶";

    button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      openModal(assetName);
    });

    container.appendChild(button);
  }

  function styleExpandButton(button) {
    Object.assign(button.style, {
      position: "absolute",
      top: "10px",
      right: "10px",
      zIndex: "20",
      width: "34px",
      height: "34px",
      border: "1px solid rgba(205, 158, 75, .7)",
      borderRadius: "4px",
      color: "#e5bd70",
      background: "rgba(12, 9, 5, .94)",
      fontSize: "19px",
      cursor: "pointer",
      lineHeight: "1"
    });
  }

  function addStyledExpandButton(container, assetName) {
    addExpandButton(container, assetName);

    const button = container?.querySelector(".archive-expand-button");
    if (button) styleExpandButton(button);
  }

  function attachMainChart() {
    const chart =
      document.getElementById("archive-market-chart") ||
      document.getElementById("market-chart");

    if (!chart) return;

    addStyledExpandButton(chart, currentAsset);
  }

  function attachAssetCards() {
    const cards = document.querySelectorAll(
      ".data-card, .index-card, .quote-card, .market-card"
    );

    cards.forEach(card => {
      const asset = detectAsset(card);
      if (!asset) return;

      addStyledExpandButton(card, asset);
      card.classList.add("archive-expandable");
    });
  }

  function attachChartTabs() {
    const tabs = document.getElementById("chart-tabs");
    if (!tabs || tabs.dataset.expandBound === "yes") return;

    tabs.dataset.expandBound = "yes";

    tabs.addEventListener("dblclick", event => {
      const button = event.target.closest("[data-asset]");
      if (!button) return;

      const value = button.dataset.asset.toUpperCase();
      const aliases = {
        BTCUSDT: "BTC",
        ETHUSDT: "ETH",
        SPX: "S&P 500",
        "S&P500": "S&P 500"
      };

      openModal(aliases[value] || value);
    });
  }

  function init() {
    createModal();
    attachMainChart();
    attachAssetCards();
    attachChartTabs();

    // Watch for cards created later by the data-loading scripts.
    const observer = new MutationObserver(() => {
      attachMainChart();
      attachAssetCards();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    // Reattach the expand button after switching chart assets.
    const tabs = document.getElementById("chart-tabs");

    if (tabs) {
      tabs.addEventListener("click", () => {
        setTimeout(attachMainChart, 300);
      });
    }

    window.ArchiveExpandedCharts = {
      open: openModal,
      close: closeModal
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
