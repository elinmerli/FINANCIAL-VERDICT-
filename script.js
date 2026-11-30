
"use strict";

(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) =>
    Array.from(root.querySelectorAll(selector));

  const state = {
    fx: null,
    bitcoin: null,
    gold: null,
    chartPoints: [],
    chartRange: "30",
    chartHover: -1,
    chartLoading: false,
    economyCountry: "PL",
    marketTimer: null,
    clockTimer: null
  };

  const numberFormat = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2
  });

  function setText(selectors, value) {
    for (const selector of selectors.split(",")) {
      $$(selector.trim()).forEach(element => {
        element.textContent = value;
      });
    }
  }

  function setStatus(message, good = false) {
    setText("#sidebar-status", message.toUpperCase());

    const dot = $(".status-dot");
    if (dot) {
      dot.style.background = good ? "#8baf75" : "#b58b4b";
      dot.style.boxShadow = good
        ? "0 0 8px rgba(139,175,117,.7)"
        : "0 0 8px rgba(181,139,75,.5)";
    }
  }

  function money(value, currency = "USD", digits = 2) {
    return window.ArchiveData.format(value, currency, digits);
  }

  function dateText(value) {
    if (!value) return "Date unavailable";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Date unavailable";

    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  function timeText(value) {
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    }).format(new Date(value));
  }

  function updateClock() {
    const now = new Date();

    setText("#clock-time", now.toLocaleTimeString("en-GB"));
    setText("#clock-date", now.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "long",
      year: "numeric"
    }));
  }

  function updateTicker() {
    if (state.bitcoin) {
      setText("#ticker-btc", money(state.bitcoin.usd, "USD", 0));
    }

    if (state.gold) {
      setText("#ticker-gold", money(state.gold.plnPerGram, "PLN", 2));
    }

    if (state.fx) {
      const rates = state.fx.rates;

      if (rates.EUR) setText("#ticker-eur", money(rates.EUR, "PLN", 4));
      if (rates.USD) setText("#ticker-usd", money(rates.USD, "PLN", 4));
    }
  }

  function updateMarketCards() {
    if (state.bitcoin) {
      const btc = state.bitcoin;

      setText("#btc-price, #bitcoin-price, [data-value='bitcoin']", money(btc.usd));
      setText("#btc-price-pln, #bitcoin-price-pln", money(btc.pln, "PLN", 2));
      setText("#btc-change, #bitcoin-change", `${btc.change24h >= 0 ? "+" : ""}${numberFormat.format(btc.change24h)}%`);
      setText("#btc-market-cap", money(btc.marketCap, "USD", 0));
      setText("#btc-volume", money(btc.volume24h, "USD", 0));
      setText("#btc-updated", timeText(btc.updatedAt));

      const changeElements = $$("#btc-change, #bitcoin-change");
      changeElements.forEach(element => {
        element.classList.toggle("positive", btc.change24h >= 0);
        element.classList.toggle("negative", btc.change24h < 0);
      });
    }

    if (state.gold) {
      setText("#gold-price, #gold-value, [data-value='gold']", money(state.gold.plnPerGram, "PLN", 2));
      setText("#gold-date", dateText(state.gold.date));
    }

    if (state.fx) {
      const rates = state.fx.rates;

      if (rates.EUR) {
        setText("#eur-rate, #currency-eur", money(rates.EUR, "PLN", 4));
      }

      if (rates.USD) {
        setText("#usd-rate, #currency-usd", money(rates.USD, "PLN", 4));
      }

      if (rates.GBP) {
        setText("#gbp-rate", money(rates.GBP, "PLN", 4));
      }

      setText("#fx-date, #currency-date", dateText(state.fx.date));
    }

    updateTicker();
  }

  async function loadMarket(force = false) {
    setStatus("Updating data");

    const tasks = await Promise.allSettled([
      window.ArchiveData.getBitcoin(force),
      window.ArchiveData.getGold(force),
      window.ArchiveData.getFx(force)
    ]);

    let successCount = 0;

    if (tasks[0].status === "fulfilled") {
      state.bitcoin = tasks[0].value;
      successCount++;
    } else {
      console.error("Bitcoin data:", tasks[0].reason);
    }

    if (tasks[1].status === "fulfilled") {
      state.gold = tasks[1].value;
      successCount++;
    } else {
      console.error("Gold data:", tasks[1].reason);
    }

    if (tasks[2].status === "fulfilled") {
      state.fx = tasks[2].value;
      successCount++;
    } else {
      console.error("Currency data:", tasks[2].reason);
    }

    updateMarketCards();

    if (successCount === 3) {
      setStatus("Live feeds connected", true);
    } else if (successCount > 0) {
      setStatus("Partially connected");
    } else {
      setStatus("Data unavailable");
    }

    return successCount;
  }

  function getChartDays(range) {
    if (range === "1h") return "1h";
    if (range === "1d") return "1";
    if (range === "7d") return "7";
    if (range === "30d") return "30";
    if (range === "90d") return "90";
    if (range === "1y") return "365";
    if (range === "max") return "365";

    return String(range || "30");
  }

  function getChartLabel(range) {
    const labels = {
      "1h": "LAST HOUR",
      "1d": "LAST 24 HOURS",
      "7d": "LAST 7 DAYS",
      "30d": "LAST 30 DAYS",
      "90d": "LAST 90 DAYS",
      "1y": "LAST YEAR",
      "365": "LAST YEAR",
      "max": "AVAILABLE HISTORY",
      "1": "LAST 24 HOURS",
      "7": "LAST 7 DAYS",
      "30": "LAST 30 DAYS",
      "90": "LAST 90 DAYS"
    };

    return labels[String(range)] || "BITCOIN HISTORY";
  }

  function chartElements() {
    const canvas = $("#btc-chart");
    if (!canvas) return null;

    const wrapper = canvas.parentElement;
    if (!wrapper) return null;

    let tooltip = $("#btc-chart-tooltip");

    if (!tooltip) {
      tooltip = document.createElement("div");
      tooltip.id = "btc-chart-tooltip";
      tooltip.className = "chart-tooltip";

      Object.assign(tooltip.style, {
        display: "none",
        position: "absolute",
        zIndex: "10",
        pointerEvents: "none",
        minWidth: "145px",
        padding: "10px 12px",
        background: "rgba(12,10,7,.96)",
        border: "1px solid rgba(201,164,93,.65)",
        color: "#ead6aa",
        fontFamily: "Inter, sans-serif",
        fontSize: "11px",
        lineHeight: "1.6",
        boxShadow: "0 8px 24px rgba(0,0,0,.4)"
      });

      wrapper.appendChild(tooltip);
    }

    return { canvas, wrapper, tooltip };
  }

  function chartGeometry(width, height) {
    return {
      left: 12,
      right: width - 12,
      top: 12,
      bottom: height - 27
    };
  }

  function drawChart() {
    const elements = chartElements();
    if (!elements) return;

    const { canvas } = elements;
    const rect = canvas.getBoundingClientRect();

    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const dpr = Math.max(1, window.devicePixelRatio || 1);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const points = state.chartPoints;

    if (!points.length) {
      ctx.fillStyle = "#b49a6c";
      ctx.font = "12px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Historical data unavailable", width / 2, height / 2);
      return;
    }

    const area = chartGeometry(width, height);
    const values = points.map(point => point.price);

    let min = Math.min(...values);
    let max = Math.max(...values);

    if (min === max) {
      min -= 1;
      max += 1;
    }

    const padding = (max - min) * 0.12;
    min -= padding;
    max += padding;

    const x = index =>
      area.left +
      (index / Math.max(1, points.length - 1)) *
      (area.right - area.left);

    const y = value =>
      area.bottom -
      ((value - min) / (max - min)) *
      (area.bottom - area.top);

    ctx.strokeStyle = "rgba(194,157,94,.14)";
    ctx.lineWidth = 1;

    for (let i = 0; i < 4; i++) {
      const gy = area.top + (i / 3) * (area.bottom - area.top);

      ctx.beginPath();
      ctx.moveTo(area.left, gy);
      ctx.lineTo(area.right, gy);
      ctx.stroke();
    }

    const gradient = ctx.createLinearGradient(0, area.top, 0, area.bottom);
    gradient.addColorStop(0, "rgba(202,164,91,.30)");
    gradient.addColorStop(1, "rgba(202,164,91,0)");

    ctx.beginPath();
    points.forEach((point, index) => {
      const px = x(index);
      const py = y(point.price);

      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });

    ctx.lineTo(area.right, area.bottom);
    ctx.lineTo(area.left, area.bottom);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.beginPath();

    points.forEach((point, index) => {
      const px = x(index);
      const py = y(point.price);

      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });

    ctx.strokeStyle = GOLD_COLOR;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    const last = points[points.length - 1];

    ctx.beginPath();
    ctx.arc(x(points.length - 1), y(last.price), 3.5, 0, Math.PI * 2);
    ctx.fillStyle = "#e4c17e";
    ctx.fill();

    if (state.chartHover >= 0 && state.chartHover < points.length) {
      const point = points[state.chartHover];
      const px = x(state.chartHover);
      const py = y(point.price);

      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = "rgba(229,195,126,.75)";
      ctx.lineWidth = 1;

      ctx.beginPath();
      ctx.moveTo(px, area.top);
      ctx.lineTo(px, area.bottom);
      ctx.stroke();

      ctx.restore();

      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#e4c17e";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(228,193,126,.5)";
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(208,184,139,.75)";
    ctx.font = "10px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("OLD", area.left, height - 5);
    ctx.textAlign = "right";
    ctx.fillText("LATEST", area.right, height - 5);

    const change = last.price - points[0].price;
    const percent = points[0].price
      ? (change / points[0].price) * 100
      : 0;

    setText("#btc-chart-change", `${change >= 0 ? "+" : ""}${percent.toFixed(2)}%`);
    setText("#btc-chart-period-label", getChartLabel(state.chartRange));
  }

  function hideChartTooltip() {
    const elements = chartElements();
    if (!elements) return;

    elements.tooltip.style.display = "none";
    state.chartHover = -1;
    drawChart();
  }

  function handleChartPointer(event) {
    const elements = chartElements();
    if (!elements || !state.chartPoints.length) return;

    const { canvas, wrapper, tooltip } = elements;
    const rect = canvas.getBoundingClientRect();
    const localX = event.clientX - rect.left;

    const width = rect.width;
    const height = rect.height;
    const area = chartGeometry(width, height);

    const boundedX = Math.max(area.left, Math.min(area.right, localX));
    const fraction = (boundedX - area.left) / (area.right - area.left);

    const index = Math.round(
      fraction * (state.chartPoints.length - 1)
    );

    state.chartHover = Math.max(
      0,
      Math.min(state.chartPoints.length - 1, index)
    );

    const point = state.chartPoints[state.chartHover];

    tooltip.innerHTML = "";

    const priceLine = document.createElement("strong");
    priceLine.textContent = money(point.price, "USD", 2);
    priceLine.style.display = "block";
    priceLine.style.fontSize = "14px";
    priceLine.style.color = "#f0d39a";

    const dateLine = document.createElement("span");
    dateLine.textContent = timeText(point.time);
    dateLine.style.color = "#b9a783";

    tooltip.append(priceLine, dateLine);
    tooltip.style.display = "block";

    const wrapperRect = wrapper.getBoundingClientRect();

    const left = Math.max(
      0,
      Math.min(
        wrapperRect.width - tooltip.offsetWidth,
        event.clientX - wrapperRect.left + 12
      )
    );

    const top = Math.max(
      0,
      Math.min(
        wrapperRect.height - tooltip.offsetHeight,
        event.clientY - wrapperRect.top - tooltip.offsetHeight - 12
      )
    );

    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;

    drawChart();
  }

  function bindChartPointer() {
    const canvas = $("#btc-chart");
    if (!canvas || canvas.dataset.pointerBound === "true") return;

    canvas.dataset.pointerBound = "true";
    canvas.style.cursor = "crosshair";
    canvas.style.touchAction = "pan-y";

    canvas.addEventListener("pointermove", handleChartPointer);
    canvas.addEventListener("pointerleave", hideChartTooltip);

    canvas.addEventListener("touchstart", event => {
      if (event.touches.length) {
        const touch = event.touches[0];
        handleChartPointer({
          clientX: touch.clientX,
          clientY: touch.clientY
        });
      }
    }, { passive: true });

    canvas.addEventListener("touchend", hideChartTooltip, { passive: true });
  }

  async function loadChart(range = state.chartRange, force = false) {
    if (state.chartLoading) return;

    const canvas = $("#btc-chart");
    if (!canvas) return;

    state.chartLoading = true;
    state.chartRange = String(range);

    const days = getChartDays(range);

    setText("#btc-chart-status", "Loading historical data…");

    try {
      const points = await window.ArchiveData.getBitcoinHistory(days, force);

      state.chartPoints = points;
      state.chartHover = -1;

      bindChartPointer();
      drawChart();

      setText("#btc-chart-status", `${points.length} historical points`);
      setText("#btc-chart-updated", `Updated ${new Date().toLocaleTimeString("en-GB")}`);

      const tooltip = $("#btc-chart-tooltip");
      if (tooltip) tooltip.style.display = "none";

    } catch (error) {
      console.error("Bitcoin chart:", error);

      state.chartPoints = [];
      drawChart();

      setText("#btc-chart-status", "Historical data could not be loaded");
    } finally {
      state.chartLoading = false;
    }
  }

  function bindPeriodButtons() {
    const buttons = $$("#btc-periods button, [data-chart-period]");

    buttons.forEach(button => {
      if (button.dataset.periodBound === "true") return;
      button.dataset.periodBound = "true";

      button.addEventListener("click", () => {
        const range =
          button.dataset.range ||
          button.dataset.days ||
          button.dataset.chartPeriod ||
          button.textContent.trim().toLowerCase();

        buttons.forEach(item => item.classList.remove("active"));
        button.classList.add("active");

        loadChart(range);
      });
    });
  }

  function fillCurrencySelects() {
    if (!state.fx) return;

    const selectors = [
      "#currency-from", "#currency-to",
      "#fx-from", "#fx-to",
      "[data-currency-from]", "[data-currency-to]"
    ];

    const unique = new Set();

    selectors.forEach(selector => {
      $$(selector).forEach(select => {
        if (unique.has(select)) return;
        unique.add(select);

        if (select.tagName !== "SELECT") return;

        const previous = select.value;
        const currencies = Object.keys(state.fx.rates).sort();

        select.innerHTML = "";

        currencies.forEach(code => {
          const option = document.createElement("option");
          option.value = code;
          option.textContent = code;
          select.appendChild(option);
        });

        if (currencies.includes(previous)) {
          select.value = previous;
        } else if (select.matches("#currency-to, #fx-to, [data-currency-to]")) {
          select.value = "PLN";
        } else {
          select.value = "USD";
        }
      });
    });
  }

  function convertCurrency() {
    const amountElement =
      $("#currency-amount") ||
      $("#fx-amount") ||
      $("[data-convert-amount]");

    const fromElement =
      $("#currency-from") ||
      $("#fx-from") ||
      $("[data-currency-from]");

    const toElement =
      $("#currency-to") ||
      $("#fx-to") ||
      $("[data-currency-to]");

    const resultElement =
      $("#currency-result") ||
      $("#fx-result") ||
      $("[data-convert-result]");

    if (!amountElement || !fromElement || !toElement || !resultElement) {
      return;
    }

    if (!state.fx) {
      resultElement.textContent = "Exchange rates unavailable";
      return;
    }

    try {
      const result = window.ArchiveData.convert(
        amountElement.value,
        fromElement.value,
        toElement.value,
        state.fx
      );

      resultElement.textContent =
        `${numberFormat.format(result)} ${toElement.value}`;
    } catch (error) {
      resultElement.textContent = error.message;
    }
  }

  function bindConverter() {
    const convertButton =
      $("#convert-button") ||
      $("#currency-convert") ||
      $("#fx-convert");

    if (convertButton && convertButton.dataset.bound !== "true") {
      convertButton.dataset.bound = "true";
      convertButton.addEventListener("click", convertCurrency);
    }

    const amount =
      $("#currency-amount") ||
      $("#fx-amount") ||
      $("[data-convert-amount]");

    if (amount && amount.dataset.bound !== "true") {
      amount.dataset.bound = "true";
      amount.addEventListener("input", convertCurrency);
    }

    const from =
      $("#currency-from") ||
      $("#fx-from") ||
      $("[data-currency-from]");

    const to =
      $("#currency-to") ||
      $("#fx-to") ||
      $("[data-currency-to]");

    [from, to].filter(Boolean).forEach(select => {
      if (select.dataset.bound === "true") return;
      select.dataset.bound = "true";
      select.addEventListener("change", convertCurrency);
    });

    const swap =
      $("#currency-swap") ||
      $("#fx-swap") ||
      $("[data-currency-swap]");

    if (swap && swap.dataset.bound !== "true") {
      swap.dataset.bound = "true";

      swap.addEventListener("click", () => {
        if (!from || !to) return;

        const oldFrom = from.value;
        from.value = to.value;
        to.value = oldFrom;

        convertCurrency();
      });
    }
  }

  async function loadEconomy(country = state.economyCountry) {
    state.economyCountry = country;

    const status = $("#economy-status");
    if (status) status.textContent = "Loading World Bank indicators…";

    try {
      const data = await window.ArchiveData.getEconomy(country);

      function displayMetric(key, selectors) {
        const item = data[key];

        if (!item) {
          setText(selectors, "Not available");
          return;
        }

        setText(selectors, `${item.value.toFixed(2)}%`);
        setText(
          selectors.split(",").map(selector => `${selector}-year`).join(","),
          item.year
        );
      }

      displayMetric("gdp", "#gdp-growth, #economy-gdp");
      displayMetric("inflation", "#inflation-rate, #economy-inflation");
      displayMetric("unemployment", "#unemployment-rate, #economy-unemployment");

      setText("#economy-country-code", country);
      setText("#economy-updated", `World Bank · ${new Date().toLocaleTimeString("en-GB")}`);

      if (status) status.textContent = "World Bank data loaded";

    } catch (error) {
      console.error("Economy data:", error);
      if (status) status.textContent = "Economic indicators unavailable";
    }
  }

  function bindEconomySelector() {
    const selector =
      $("#economy-country") ||
      $("#country-select") ||
      $("[data-economy-country]");

    if (!selector || selector.dataset.bound === "true") return;

    selector.dataset.bound = "true";
    selector.addEventListener("change", () => {
      loadEconomy(selector.value);
    });
  }

  function bindNavigation() {
    const buttons = $$("[data-page]");

    buttons.forEach(button => {
      if (button.dataset.navBound === "true") return;
      button.dataset.navBound = "true";

      button.addEventListener("click", event => {
        event.preventDefault();

        const page = button.dataset.page;

        buttons.forEach(item => item.classList.remove("active"));
        button.classList.add("active");

        const views = $$(
          ".page-view, .page-section, [data-page-view]"
        );

        views.forEach(view => {
          const matches =
            view.dataset.pageView === page ||
            view.id === `page-${page}` ||
            view.id === page;

          view.hidden = !matches;
          view.classList.toggle("active", matches);
        });

        if (page === "globe") {
          requestAnimationFrame(() => {
            window.dispatchEvent(new Event("archive:open-atlas"));
            if (window.ArchiveGlobe) {
              window.ArchiveGlobe.initAtlas();
            }
          });
        }

        if (page === "markets" || page === "overview") {
          requestAnimationFrame(drawChart);
        }

        window.dispatchEvent(new CustomEvent("archive:page-changed", {
          detail: { page }
        }));
      });
    });
  }

  function bindRefresh() {
    const refreshButtons = $$("#refresh-data, [data-refresh-data]");

    refreshButtons.forEach(button => {
      if (button.dataset.refreshBound === "true") return;
      button.dataset.refreshBound = "true";

      button.addEventListener("click", async () => {
        button.disabled = true;

        try {
          await loadMarket(true);
          await loadChart(state.chartRange, true);
          await loadEconomy(state.economyCountry);
        } finally {
          button.disabled = false;
        }
      });
    });
  }

  function bindCountryGlobe() {
    window.addEventListener("archive:country-selected", event => {
      const country = event.detail && event.detail.name;
      if (!country) return;

      setText("#selected-country, #atlas-country-name", country);
    });
  }

  function setupResize() {
    let resizeTimer;

    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(drawChart, 120);

      if (window.ArchiveGlobe) {
        window.ArchiveGlobe.resize();
      }
    });
  }

  async function init() {
    if (!window.ArchiveData) {
      console.error("ArchiveData is missing. Check data.js.");
      setStatus("Data script missing");
      return;
    }

    updateClock();

    if (state.clockTimer) clearInterval(state.clockTimer);
    state.clockTimer = setInterval(updateClock, 1000);

    bindNavigation();
    bindPeriodButtons();
    bindConverter();
    bindEconomySelector();
    bindRefresh();
    bindCountryGlobe();
    setupResize();

    await loadMarket();

    fillCurrencySelects();
    convertCurrency();

    await Promise.allSettled([
      loadEconomy("PL"),
      loadChart("30")
    ]);

    if (state.marketTimer) clearInterval(state.marketTimer);

    // Bitcoin and other available feeds are checked every minute.
    // NBP and World Bank responses are cached according to their publication cadence.
    state.marketTimer = setInterval(async () => {
      await loadMarket();
    }, 60 * 1000);
  }

  const GOLD_COLOR = "#d2ad68";

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

})();
