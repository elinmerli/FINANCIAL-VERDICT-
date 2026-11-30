"use strict";

(() => {
  const state = {
    rates: {},
    bitcoin: null,
    gold: null,
    currentPage: "overview",
    currentSymbol: "BINANCE:BTCUSDT",
    currentInterval: "D",
    refreshTimer: null
  };

  const ASSETS = [
    { name: "Bitcoin", symbol: "BINANCE:BTCUSDT" },
    { name: "Ethereum", symbol: "BINANCE:ETHUSDT" },
    { name: "Gold", symbol: "OANDA:XAUUSD" },
    { name: "Silver", symbol: "OANDA:XAGUSD" },
    { name: "EUR / USD", symbol: "FX:EURUSD" },
    { name: "GBP / USD", symbol: "FX:GBPUSD" },
    { name: "USD / PLN", symbol: "FX_IDC:USDPLN" },
    { name: "US Dollar Index", symbol: "TVC:DXY" },
    { name: "S&P 500", symbol: "SP:SPX" },
    { name: "NASDAQ 100", symbol: "NASDAQ:NDX" },
    { name: "Dow Jones", symbol: "DJ:DJI" },
    { name: "Apple", symbol: "NASDAQ:AAPL" },
    { name: "Microsoft", symbol: "NASDAQ:MSFT" },
    { name: "NVIDIA", symbol: "NASDAQ:NVDA" },
    { name: "Tesla", symbol: "NASDAQ:TSLA" },
    { name: "Amazon", symbol: "NASDAQ:AMZN" },
    { name: "Alphabet", symbol: "NASDAQ:GOOGL" },
    { name: "Coca-Cola", symbol: "NYSE:KO" },
    { name: "JPMorgan", symbol: "NYSE:JPM" }
  ];

  const INTERVALS = [
    { label: "1m", value: "1" },
    { label: "5m", value: "5" },
    { label: "15m", value: "15" },
    { label: "1H", value: "60" },
    { label: "4H", value: "240" },
    { label: "1D", value: "D" },
    { label: "1W", value: "W" },
    { label: "1M", value: "M" }
  ];

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const $$ = (selector, root = document) =>
    [...root.querySelectorAll(selector)];

  function setText(selectors, value) {
    for (const selector of selectors) {
      const element = $(selector);
      if (element) element.textContent = value;
    }
  }

  function setStatus(message) {
    const element = $("#data-status");

    if (element) {
      element.textContent = message;
    }
  }

  function showError(message) {
    console.error(message);
    setStatus(message);
  }

  // --------------------------------------------------
  // NAVIGATION
  // --------------------------------------------------

  function openPage(pageName) {
    if (!pageName) return;

    state.currentPage = pageName;

    $$("[data-page]").forEach(button => {
      const active = button.dataset.page === pageName;

      button.classList.toggle("active", active);
      button.setAttribute("aria-current", active ? "page" : "false");
    });

    const pageSections = $$(
      "[data-page-content], main section[id], .page-section"
    );

    pageSections.forEach(section => {
      const sectionName =
        section.dataset.pageContent ||
        section.id ||
        "";

      const active = sectionName === pageName;

      section.hidden = !active;
      section.classList.toggle("active", active);
    });

    const target = document.getElementById(pageName);

    if (target) {
      target.hidden = false;
      target.classList.add("active");
    }

    if (pageName === "globe") {
      document.dispatchEvent(
        new Event("archive:open-atlas")
      );

      setTimeout(() => {
        window.ArchiveGlobe?.initAtlas();
        window.ArchiveGlobe?.resize();
      }, 100);
    }

    window.dispatchEvent(
      new CustomEvent("archive:page-changed", {
        detail: { page: pageName }
      })
    );
  }

  function bindNavigation() {
    $$("[data-page]").forEach(button => {
      button.addEventListener("click", event => {
        event.preventDefault();
        openPage(button.dataset.page);
      });
    });

    $$("[data-open-page]").forEach(button => {
      button.addEventListener("click", () => {
        openPage(button.dataset.openPage);
      });
    });
  }

  // --------------------------------------------------
  // FINANCIAL DATA
  // --------------------------------------------------

  async function loadRates() {
    try {
      state.rates = await ArchiveData.getFx();

      const usd = state.rates.USD;
      const eur = state.rates.EUR;
      const gbp = state.rates.GBP;

      setText(
        ["#usd-rate", "#usd-pln", "[data-rate='USD']"],
        usd ? usd.rate.toFixed(4) : "—"
      );

      setText(
        ["#eur-rate", "#eur-pln", "[data-rate='EUR']"],
        eur ? eur.rate.toFixed(4) : "—"
      );

      setText(
        ["#gbp-rate", "#gbp-pln", "[data-rate='GBP']"],
        gbp ? gbp.rate.toFixed(4) : "—"
      );

      setText(
        ["#fx-date", "[data-fx-date]"],
        usd?.date || "—"
      );

      renderCurrencyTable();
      updateConverter();

      return state.rates;
    } catch (error) {
      showError("Не удалось загрузить курсы валют.");
      return null;
    }
  }

  async function loadBitcoin() {
    try {
      state.bitcoin = await ArchiveData.getBitcoin();

      const btc = state.bitcoin;

      setText(
        ["#btc-price", "#bitcoin-price", "[data-btc-price]"],
        ArchiveData.format(btc.usd, "USD", 2)
      );

      setText(
        ["#btc-eur"],
        ArchiveData.format(btc.eur, "EUR", 2)
      );

      setText(
        ["#btc-pln"],
        ArchiveData.format(btc.pln, "PLN", 2)
      );

      setText(
        ["#btc-market-cap"],
        ArchiveData.format(btc.marketCap, "USD", 0)
      );

      setText(
        ["#btc-volume"],
        ArchiveData.format(btc.volume24h, "USD", 0)
      );

      const change = $("#btc-change");

      if (change) {
        const percentage = btc.change24h;
        change.textContent =
          `${percentage >= 0 ? "+" : ""}${percentage.toFixed(2)}%`;

        change.classList.toggle("positive", percentage >= 0);
        change.classList.toggle("negative", percentage < 0);
      }

      setText(
        ["#btc-updated", "[data-btc-updated]"],
        new Date(btc.updatedAt).toLocaleTimeString()
      );

      return btc;
    } catch (error) {
      showError("Не удалось получить цену Bitcoin.");
      return null;
    }
  }

  async function loadGold() {
    try {
      state.gold = await ArchiveData.getGold();

      setText(
        ["#gold-price", "#gold-pln", "[data-gold-price]"],
        ArchiveData.format(state.gold.pricePLN, "PLN", 2)
      );

      setText(
        ["#gold-date", "[data-gold-date]"],
        state.gold.date
      );

      return state.gold;
    } catch (error) {
      showError("Не удалось получить цену золота.");
      return null;
    }
  }

  function renderCurrencyTable() {
    const body = $("#currency-table-body");
    if (!body) return;

    const important = [
      "USD", "EUR", "GBP", "CHF", "JPY",
      "CAD", "AUD", "CNY", "SEK", "NOK"
    ];

    body.innerHTML = "";

    important.forEach(code => {
      const rate = state.rates[code];
      if (!rate) return;

      const row = document.createElement("tr");

      const nameCell = document.createElement("td");
      nameCell.textContent = rate.name;

      const codeCell = document.createElement("td");
      codeCell.textContent = code;

      const valueCell = document.createElement("td");
      valueCell.textContent = rate.rate.toFixed(4);

      const dateCell = document.createElement("td");
      dateCell.textContent = rate.date;

      row.append(nameCell, codeCell, valueCell, dateCell);
      body.appendChild(row);
    });
  }

  // --------------------------------------------------
  // CURRENCY CONVERTER
  // --------------------------------------------------

  function updateConverter() {
    const amountInput = $("#convert-amount");
    const fromInput = $("#convert-from");
    const toInput = $("#convert-to");
    const output = $("#convert-result");

    if (!amountInput || !fromInput || !toInput || !output) {
      return;
    }

    const amount = Number(amountInput.value);
    const from = fromInput.value;
    const to = toInput.value;

    if (!Number.isFinite(amount)) {
      output.textContent = "—";
      return;
    }

    try {
      const result = ArchiveData.convert(
        amount,
        from,
        to,
        state.rates
      );

      output.textContent = ArchiveData.formatNumber(result, 4);
    } catch {
      output.textContent = "Курс недоступен";
    }
  }

  function bindConverter() {
    [
      "#convert-amount",
      "#convert-from",
      "#convert-to"
    ].forEach(selector => {
      const element = $(selector);

      if (!element) return;

      element.addEventListener("input", updateConverter);
      element.addEventListener("change", updateConverter);
    });

    const swap = $("#convert-swap");

    if (swap) {
      swap.addEventListener("click", () => {
        const from = $("#convert-from");
        const to = $("#convert-to");

        if (!from || !to) return;

        const oldFrom = from.value;
        from.value = to.value;
        to.value = oldFrom;

        updateConverter();
      });
    }
  }

  // --------------------------------------------------
  // TRADINGVIEW MARKET TERMINAL
  // --------------------------------------------------

  function createMarketTerminal() {
    const canvas = $("#btc-chart");
    if (!canvas) {
      console.warn("Не найден элемент #btc-chart.");
      return;
    }

    const wrapper = canvas.closest(".chart-wrap") || canvas.parentElement;

    if (!wrapper) return;

    canvas.style.display = "none";

    let terminal = $("#market-terminal");

    if (!terminal) {
      terminal = document.createElement("div");
      terminal.id = "market-terminal";

      terminal.style.cssText = [
        "width:100%",
        "min-height:440px",
        "height:440px",
        "position:relative",
        "background:#101113"
      ].join(";");

      wrapper.appendChild(terminal);
    }

    let toolbar = $("#market-toolbar");

    if (!toolbar) {
      toolbar = document.createElement("div");
      toolbar.id = "market-toolbar";

      toolbar.style.cssText = [
        "display:flex",
        "flex-wrap:wrap",
        "gap:8px",
        "align-items:center",
        "margin:0 0 12px",
        "font-family:Arial,sans-serif"
      ].join(";");

      wrapper.insertBefore(toolbar, terminal);
    }

    buildMarketToolbar(toolbar);
    renderTradingView();
  }

  function buildMarketToolbar(toolbar) {
    toolbar.innerHTML = "";

    const select = document.createElement("select");
    select.id = "market-asset-select";

    select.style.cssText = controlStyle();

    ASSETS.forEach(asset => {
      const option = document.createElement("option");
      option.value = asset.symbol;
      option.textContent = asset.name;
      option.selected = asset.symbol === state.currentSymbol;
      select.appendChild(option);
    });

    select.addEventListener("change", () => {
      state.currentSymbol = select.value;
      renderTradingView();
    });

    const search = document.createElement("input");
    search.id = "market-symbol-search";
    search.type = "text";
    search.placeholder = "Symbol, e.g. NASDAQ:AAPL";
    search.style.cssText = controlStyle();
    search.style.minWidth = "190px";

    const searchButton = document.createElement("button");
    searchButton.type = "button";
    searchButton.textContent = "LOAD";
    searchButton.style.cssText = controlStyle();

    searchButton.addEventListener("click", () => {
      const symbol = search.value.trim().toUpperCase();

      if (!symbol) return;

      state.currentSymbol = symbol;
      renderTradingView();
    });

    search.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        searchButton.click();
      }
    });

    const intervalGroup = document.createElement("div");
    intervalGroup.id = "market-intervals";

    intervalGroup.style.cssText = [
      "display:flex",
      "flex-wrap:wrap",
      "gap:4px"
    ].join(";");

    INTERVALS.forEach(interval => {
      const button = document.createElement("button");

      button.type = "button";
      button.textContent = interval.label;
      button.dataset.interval = interval.value;
      button.style.cssText = controlStyle();

      button.addEventListener("click", () => {
        state.currentInterval = interval.value;

        $$("#market-intervals button").forEach(item => {
          item.style.borderColor =
            item === button ? "#b99a61" : "rgba(185,154,97,.25)";
          item.style.color =
            item === button ? "#e1c58e" : "#aaa";
        });

        renderTradingView();
      });

      if (interval.value === state.currentInterval) {
        button.style.borderColor = "#b99a61";
        button.style.color = "#e1c58e";
      }

      intervalGroup.appendChild(button);
    });

    toolbar.append(select, search, searchButton, intervalGroup);
  }

  function controlStyle() {
    return [
      "background:#151719",
      "color:#cbb78f",
      "border:1px solid rgba(185,154,97,.3)",
      "border-radius:2px",
      "padding:8px 10px",
      "font-size:11px",
      "letter-spacing:.04em",
      "cursor:pointer",
      "outline:none"
    ].join(";");
  }

  function renderTradingView() {
    const terminal = $("#market-terminal");
    if (!terminal) return;

    terminal.innerHTML = "";

    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container";
    widget.style.cssText = "width:100%;height:100%;";

    const chart = document.createElement("div");
    chart.className = "tradingview-widget-container__widget";
    chart.style.cssText = "width:100%;height:100%;";

    const copyright = document.createElement("div");
    copyright.className = "tradingview-widget-copyright";
    copyright.style.cssText = "display:none";

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.src =
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;

    const config = {
      autosize: true,
      symbol: state.currentSymbol,
      interval: state.currentInterval,
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "#101113",
      gridColor: "rgba(185,154,97,0.08)",
      hide_top_toolbar: false,
      hide_legend: false,
      allow_symbol_change: true,
      save_image: true,
      calendar: false,
      withdateranges: true,
      details: true,
      hotlist: false,
      support_host: "https://www.tradingview.com"
    };

    script.textContent = JSON.stringify(config);

    widget.append(chart, copyright, script);
    terminal.appendChild(widget);
  }

  // --------------------------------------------------
  // BITCOIN HISTORICAL DATA
  // --------------------------------------------------

  async function loadBitcoinHistory(days = "30") {
    const chartContainer = $("#btc-history-chart");

    if (!chartContainer) return;

    chartContainer.textContent = "Loading historical data…";

    try {
      const history = await ArchiveData.getBitcoinHistory(days);

      if (!history.length) {
        throw new Error("Исторические данные отсутствуют.");
      }

      const table = document.createElement("table");
      table.style.cssText = [
        "width:100%",
        "border-collapse:collapse",
        "color:#cbb78f",
        "font-size:12px"
      ].join(";");

      const head = document.createElement("thead");
      head.innerHTML =
        "<tr><th>Date</th><th>Bitcoin price (USD)</th></tr>";

      const body = document.createElement("tbody");

      history.slice(-100).reverse().forEach(item => {
        const row = document.createElement("tr");

        const date = document.createElement("td");
        date.textContent = item.date.toLocaleString();

        const price = document.createElement("td");
        price.textContent = ArchiveData.format(item.price, "USD", 2);

        row.append(date, price);
        body.appendChild(row);
      });

      table.append(head, body);
      chartContainer.replaceChildren(table);
    } catch (error) {
      chartContainer.textContent =
        "Не удалось загрузить исторические данные Bitcoin.";
      console.error(error);
    }
  }

  function bindBitcoinPeriods() {
    $$("#btc-periods [data-days]").forEach(button => {
      button.addEventListener("click", () => {
        const days = button.dataset.days;
        loadBitcoinHistory(days);

        $$("#btc-periods [data-days]").forEach(item => {
          item.classList.toggle("active", item === button);
        });
      });
    });
  }

  // --------------------------------------------------
  // ECONOMY
  // --------------------------------------------------

  async function loadEconomy(country = "POL") {
    try {
      const data = await ArchiveData.getEconomy(country);

      const mappings = {
        "#economy-gdp-growth": data.gdpGrowth,
        "#economy-inflation": data.inflation,
        "#economy-unemployment": data.unemployment,
        "#economy-gdp": data.gdp,
        "#economy-population": data.population
      };

      Object.entries(mappings).forEach(([selector, item]) => {
        const element = $(selector);

        if (!element) return;

        if (!item) {
          element.textContent = "—";
          return;
        }

        const value = item.value;
        const isMoney = selector === "#economy-gdp";
        const isPopulation = selector === "#economy-population";

        element.textContent = isMoney
          ? ArchiveData.format(value, "USD", 0)
          : isPopulation
            ? ArchiveData.formatNumber(value, 0)
            : `${value.toFixed(2)}%`;
      });

      return data;
    } catch (error) {
      console.error("Economy data:", error);
      return null;
    }
  }

  // --------------------------------------------------
  // COUNTRY SELECTION
  // --------------------------------------------------

  function bindCountrySelection() {
    document.addEventListener(
      "archive:country-selected",
      event => {
        const country = event.detail;
        if (!country) return;

        const name = country.name || "Unknown country";

        setText(
          ["#selected-country", "#country-name"],
          name
        );

        const panel = $("#country-profile");

        if (panel) {
          panel.hidden = false;
          panel.classList.add("active");
        }

        const title = $("#country-profile-title");

        if (title) {
          title.textContent = name;
        }

        const code = country.properties?.["iso_a3"] ||
          country.properties?.["ISO_A3"] ||
          "";

        if (code && code !== "-99") {
          loadEconomy(code);
        }
      }
    );
  }

  // --------------------------------------------------
  // DATA REFRESH
  // --------------------------------------------------

  async function refreshData() {
    setStatus("Updating financial data…");

    await Promise.allSettled([
      loadRates(),
      loadBitcoin(),
      loadGold()
    ]);

    setStatus(
      `Last update: ${new Date().toLocaleTimeString()}`
    );
  }

  function startAutoRefresh() {
    if (state.refreshTimer) {
      clearInterval(state.refreshTimer);
    }

    state.refreshTimer = setInterval(() => {
      refreshData();
    }, 60 * 1000);
  }

  // --------------------------------------------------
  // INITIALIZATION
  // --------------------------------------------------

  async function init() {
    bindNavigation();
    bindConverter();
    bindBitcoinPeriods();
    bindCountrySelection();

    createMarketTerminal();

    await refreshData();

    loadEconomy("POL");
    loadBitcoinHistory("30");

    startAutoRefresh();

    window.ArchiveGlobe?.initHero();

    const initialPage =
      document.querySelector("[data-page].active")?.dataset.page ||
      "overview";

    openPage(initialPage);
  }

  document.addEventListener("DOMContentLoaded", init);

  window.ArchiveApp = Object.freeze({
    refreshData,
    openPage,
    loadEconomy,
    loadBitcoinHistory
  });
})();
