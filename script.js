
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
