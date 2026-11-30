"use strict";

(() => {
  const state = {
    rates: {},
    bitcoin: null,
    gold: null,
    ethereum: null,
    chartData: [],
    chartPeriod: "30",
    chartReady: false,
    refreshTimer: null
  };

  const COUNTRIES = [
    { code: "PL", name: "Польша", flag: "🇵🇱" },
    { code: "US", name: "США", flag: "🇺🇸" },
    { code: "DE", name: "Германия", flag: "🇩🇪" },
    { code: "FR", name: "Франция", flag: "🇫🇷" },
    { code: "GB", name: "Великобритания", flag: "🇬🇧" },
    { code: "CN", name: "Китай", flag: "🇨🇳" },
    { code: "JP", name: "Япония", flag: "🇯🇵" },
    { code: "CH", name: "Швейцария", flag: "🇨🇭" },
    { code: "IT", name: "Италия", flag: "🇮🇹" },
    { code: "ES", name: "Испания", flag: "🇪🇸" },
    { code: "CA", name: "Канада", flag: "🇨🇦" },
    { code: "AU", name: "Австралия", flag: "🇦🇺" },
    { code: "IN", name: "Индия", flag: "🇮🇳" },
    { code: "BR", name: "Бразилия", flag: "🇧🇷" },
    { code: "NL", name: "Нидерланды", flag: "🇳🇱" },
    { code: "SE", name: "Швеция", flag: "🇸🇪" },
    { code: "NO", name: "Норвегия", flag: "🇳🇴" },
    { code: "KR", name: "Южная Корея", flag: "🇰🇷" },
    { code: "SG", name: "Сингапур", flag: "🇸🇬" },
    { code: "MX", name: "Мексика", flag: "🇲🇽" }
  ];

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const $$ = (selector, root = document) =>
    [...root.querySelectorAll(selector)];

  function setText(selector, value) {
    const element = $(selector);
    if (element) element.textContent = value;
  }

  function money(value, currency = "USD", digits = 2) {
    return window.ArchiveData.format(value, currency, digits);
  }

  function number(value, digits = 2) {
    return window.ArchiveData.formatNumber(value, digits);
  }

  function toast(message) {
    const element = $("#toast");

    if (!element) return;

    element.textContent = message;
    element.classList.add("visible");

    clearTimeout(toast.timer);

    toast.timer = setTimeout(() => {
      element.classList.remove("visible");
    }, 3500);
  }

  // ==================================================
  // NAVIGATION
  // ==================================================

  function openPage(name) {
    const page = document.getElementById(`page-${name}`);

    if (!page) {
      console.warn(`Страница page-${name} не найдена.`);
      return;
    }

    $$(".page-view").forEach(section => {
      section.classList.remove("active");
      section.hidden = true;
    });

    page.hidden = false;
    page.classList.add("active");

    $$("[data-page]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.page === name
      );
    });

    if (name === "globe") {
      requestAnimationFrame(() => {
        window.ArchiveGlobe?.initAtlas();
        window.ArchiveGlobe?.resize();
      });

      setTimeout(() => {
        window.ArchiveGlobe?.resize();
      }, 350);
    }

    if (name === "inflation") {
      loadIndicators($("#indicator-country")?.value || "PL");
    }

    if (name === "archive") {
      renderArchive();
    }

    window.dispatchEvent(
      new CustomEvent("archive:page-changed", {
        detail: { page: name }
      })
    );
  }

  function bindNavigation() {
    $$("[data-page]").forEach(button => {
      button.addEventListener("click", event => {
        event.preventDefault();

        openPage(button.dataset.page);

        const sidebar = $("#sidebar");

        if (sidebar) {
          sidebar.classList.remove("open");
        }
      });
    });

    const menuButton = $("#menu-toggle");

    if (menuButton) {
      menuButton.addEventListener("click", () => {
        $("#sidebar")?.classList.toggle("open");
      });
    }
  }

  // ==================================================
  // CLOCK
  // ==================================================

  function updateClock() {
    const clock = $("#clock");

    if (!clock) return;

    const now = new Date();

    const time = now.toLocaleTimeString("en-GB", {
      hour12: false
    });

    const date = now.toLocaleDateString("en-GB");

    clock.innerHTML = "";

    const timeText = document.createElement("span");
    timeText.textContent = time;

    const dateText = document.createElement("small");
    dateText.textContent = date;

    clock.append(timeText, dateText);
  }

  // ==================================================
  // FINANCIAL DATA
  // ==================================================

  async function loadRates() {
    try {
      state.rates = await ArchiveData.getFx();

      const usd = state.rates.USD;
      const eur = state.rates.EUR;
      const gbp = state.rates.GBP;

      setText(
        "#hero-usd",
        usd ? number(usd.rate, 4) + " PLN" : "—"
      );

      setText(
        "#hero-eur",
        eur ? number(eur.rate, 4) + " PLN" : "—"
      );

      setText(
        "#hero-gbp",
        gbp ? number(gbp.rate, 4) + " PLN" : "—"
      );

      setText(
        "#top-eur",
        eur ? number(eur.rate, 4) + " PLN" : "—"
      );

      populateCurrencySelects();
      updateCurrencyConverters();

      return state.rates;
    } catch (error) {
      console.error("Ошибка курсов валют:", error);
      setText("#hero-usd", "Нет данных");
      setText("#hero-eur", "Нет данных");
      setText("#hero-gbp", "Нет данных");
      setText("#top-eur", "Нет данных");

      return null;
    }
  }

  async function loadBitcoin() {
    try {
      state.bitcoin = await ArchiveData.getBitcoin();

      const btc = state.bitcoin;
      const price = money(btc.usd, "USD", 2);

      setText("#top-btc", price);
      setText("#hero-btc", price);
      setText("#btc-current", price);

      const change = Number(btc.change24h);

      const changeText = Number.isFinite(change)
        ? `${change >= 0 ? "+" : ""}${change.toFixed(2)}%`
        : "—";

      setText("#hero-btc-change", changeText);
      setText("#btc-change", changeText);

      const changeElement = $("#btc-change");
      const heroChange = $("#hero-btc-change");

      [changeElement, heroChange].forEach(element => {
        if (!element) return;

        element.classList.toggle("positive", change >= 0);
        element.classList.toggle("negative", change < 0);
        element.classList.toggle("neutral", !Number.isFinite(change));
      });

      const note = $("#btc-note");

      if (note) {
        note.textContent =
          `Источник: ${btc.source}. Обновлено: ${new Date(btc.updatedAt).toLocaleTimeString()}`;
      }

      return btc;
    } catch (error) {
      console.error("Ошибка Bitcoin:", error);

      setText("#top-btc", "Нет данных");
      setText("#hero-btc", "Нет данных");
      setText("#btc-current", "Нет данных");

      return null;
    }
  }

  async function loadGold() {
    try {
      state.gold = await ArchiveData.getGold();

      const price = money(state.gold.pricePLN, "PLN", 2);

      setText("#top-gold", price);

      return state.gold;
    } catch (error) {
      console.error("Ошибка золота:", error);
      setText("#top-gold", "Нет данных");
      return null;
    }
  }

  async function loadEthereum() {
    try {
      state.ethereum = await ArchiveData.getEthereum();

      const row = [...$$(".quote-row")].find(element =>
        element.textContent.includes("ETH")
      );

      if (row) {
        const value = row.querySelector("span");

        if (value) {
          value.textContent = money(state.ethereum.usd, "USD");
        }

        const change = row.querySelector("em");

        if (change) {
          const percentage = state.ethereum.change24h;
          change.textContent =
            `${percentage >= 0 ? "+" : ""}${percentage.toFixed(2)}%`;

          change.classList.toggle("positive", percentage >= 0);
          change.classList.toggle("negative", percentage < 0);
        }
      }

      return state.ethereum;
    } catch (error) {
      console.warn("Ethereum:", error);
      return null;
    }
  }

  // ==================================================
  // CURRENCY SELECTS AND CONVERTERS
  // ==================================================

  function populateSelect(select) {
    if (!select) return;

    const previous = select.value;

    const codes = Object.keys(state.rates).sort();

    select.innerHTML = "";

    codes.forEach(code => {
      const option = document.createElement("option");

      option.value = code;
      option.textContent = code;

      select.appendChild(option);
    });

    if (codes.includes(previous)) {
      select.value = previous;
    }
  }

  function populateCurrencySelects() {
    [
      "#convert-from",
      "#convert-to",
      "#calc-from",
      "#calc-to"
    ].forEach(selector => populateSelect($(selector)));

    const from = $("#convert-from");
    const to = $("#convert-to");
    const calcFrom = $("#calc-from");
    const calcTo = $("#calc-to");

    if (from && !from.value) from.value = "EUR";
    if (to && !to.value) to.value = "PLN";

    if (calcFrom && !calcFrom.value) calcFrom.value = "USD";
    if (calcTo && !calcTo.value) calcTo.value = "PLN";

    updateCurrencyConverters();
  }

  function calculateConversion(amount, from, to) {
    return ArchiveData.convert(
      amount,
      from,
      to,
      state.rates
    );
  }

  function updateMainConverter() {
    const amount = Number($("#convert-amount")?.value);
    const from = $("#convert-from")?.value;
    const to = $("#convert-to")?.value;
    const output = $("#convert-result");

    if (!output || !from || !to) return;

    try {
      const result = calculateConversion(amount, from, to);
      output.textContent = number(result, 4);
    } catch {
      output.textContent = "—";
    }
  }

  function updateCalculatorConverter() {
    const amount = Number($("#calc-amount")?.value);
    const from = $("#calc-from")?.value;
    const to = $("#calc-to")?.value;

    const output = $("#calc-result");

    if (!output || !from || !to) return;

    try {
      const result = calculateConversion(amount, from, to);

      output.textContent =
        `${number(result, 4)} ${to}`;
    } catch {
      output.textContent = "Курс недоступен";
    }
  }

  function updateCurrencyConverters() {
    updateMainConverter();
    updateCalculatorConverter();
  }

  function bindCurrencyConverters() {
    [
      "#convert-amount",
      "#convert-from",
      "#convert-to",
      "#calc-amount",
      "#calc-from",
      "#calc-to"
    ].forEach(selector => {
      const element = $(selector);

      if (!element) return;

      element.addEventListener("input", updateCurrencyConverters);
      element.addEventListener("change", updateCurrencyConverters);
    });

    const convertButton = $("#convert-button");

    convertButton?.addEventListener("click", updateMainConverter);

    const swapButton = $("#swap-currencies");

    swapButton?.addEventListener("click", () => {
      const from = $("#convert-from");
      const to = $("#convert-to");

      if (!from || !to) return;

      const previous = from.value;

      from.value = to.value;
      to.value = previous;

      updateMainConverter();
    });

    $("#calc-convert")?.addEventListener(
      "click",
      updateCalculatorConverter
    );
  }

  // ==================================================
  // BITCOIN CHART
  // ==================================================

  let chartTooltip = null;
  let chartHoverIndex = null;

  function ensureChartTooltip() {
    const wrap = $(".chart-wrap");

    if (!wrap) return null;

    wrap.style.position = "relative";

    if (!chartTooltip) {
      chartTooltip = document.createElement("div");

      chartTooltip.className = "archive-chart-tooltip";

      chartTooltip.style.cssText = [
        "position:absolute",
        "z-index:10",
        "display:none",
        "pointer-events:none",
        "padding:8px 11px",
        "background:#11100d",
        "border:1px solid rgba(190,157,94,.55)",
        "color:#d8c18f",
        "font:11px/1.6 Inter,Arial,sans-serif",
        "box-shadow:0 5px 20px rgba(0,0,0,.4)",
        "white-space:nowrap"
      ].join(";");

      wrap.appendChild(chartTooltip);
    }

    return chartTooltip;
  }

  function drawBitcoinChart() {
    const canvas = $("#btc-chart");

    if (!canvas) return;

    const context = canvas.getContext("2d");

    if (!context) return;

    const rect = canvas.getBoundingClientRect();

    const width = Math.max(rect.width, 280);
    const height = Math.max(rect.height, 150);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);

    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    context.clearRect(0, 0, width, height);

    const points = state.chartData;

    if (!points.length) {
      context.fillStyle = "#bba477";
      context.font = "12px Inter, Arial";
      context.fillText("Исторические данные пока недоступны", 12, 30);
      return;
    }

    const left = 12;
    const right = 76;
    const top = 14;
    const bottom = 25;

    const chartWidth = width - left - right;
    const chartHeight = height - top - bottom;

    const prices = points.map(item => item.price);

    let min = Math.min(...prices);
    let max = Math.max(...prices);

    if (min === max) {
      min -= 1;
      max += 1;
    }

    const padding = (max - min) * 0.12;

    min -= padding;
    max += padding;

    const x = index =>
      left + index / Math.max(points.length - 1, 1) * chartWidth;

    const y = price =>
      top + (max - price) / (max - min) * chartHeight;

    // Horizontal grid
    context.strokeStyle = "rgba(190,157,94,0.13)";
    context.lineWidth = 1;

    for (let i = 0; i <= 4; i++) {
      const lineY = top + chartHeight * i / 4;

      context.beginPath();
      context.moveTo(left, lineY);
      context.lineTo(width - right + 8, lineY);
      context.stroke();

      const value = max - (max - min) * i / 4;

      context.fillStyle = "#9c8b6b";
      context.font = "10px Inter, Arial";
      context.textAlign = "left";

      context.fillText(
        "$" + value.toLocaleString("en-US", {
          maximumFractionDigits: 0
        }),
        width - right + 12,
        lineY + 3
      );
    }

    // Gradient
    const gradient = context.createLinearGradient(
      0,
      top,
      0,
      top + chartHeight
    );

    gradient.addColorStop(0, "rgba(193,157,94,0.25)");
    gradient.addColorStop(1, "rgba(193,157,94,0.005)");

    context.beginPath();

    points.forEach((point, index) => {
      if (index === 0) {
        context.moveTo(x(index), y(point.price));
      } else {
        context.lineTo(x(index), y(point.price));
      }
    });

    context.lineTo(x(points.length - 1), top + chartHeight);
    context.lineTo(x(0), top + chartHeight);
    context.closePath();

    context.fillStyle = gradient;
    context.fill();

    // Price line
    context.beginPath();

    points.forEach((point, index) => {
      if (index === 0) {
        context.moveTo(x(index), y(point.price));
      } else {
        context.lineTo(x(index), y(point.price));
      }
    });

    context.strokeStyle = "#c5a36b";
    context.lineWidth = 2;
    context.lineJoin = "round";
    context.lineCap = "round";
    context.stroke();

    // Hover crosshair
    if (
      chartHoverIndex !== null &&
      chartHoverIndex >= 0 &&
      chartHoverIndex < points.length
    ) {
      const index = chartHoverIndex;
      const point = points[index];
      const px = x(index);
      const py = y(point.price);

      context.beginPath();
      context.setLineDash([4, 4]);
      context.strokeStyle = "rgba(222,194,139,.65)";
      context.moveTo(px, top);
      context.lineTo(px, top + chartHeight);
      context.stroke();
      context.setLineDash([]);

      context.beginPath();
      context.arc(px, py, 4, 0, Math.PI * 2);
      context.fillStyle = "#e3c58d";
      context.fill();

      context.beginPath();
      context.arc(px, py, 7, 0, Math.PI * 2);
      context.strokeStyle = "rgba(227,197,141,.45)";
      context.stroke();
    }

    // Date labels
    context.fillStyle = "#9c8b6b";
    context.font = "10px Inter, Arial";
    context.textAlign = "left";

    const firstDate = new Date(points[0].time);
    const lastDate = new Date(points[points.length - 1].time);

    context.fillText(
      firstDate.toLocaleDateString("en-GB"),
      left,
      height - 5
    );

    context.textAlign = "right";

    context.fillText(
      lastDate.toLocaleDateString("en-GB"),
      width - right + 5,
      height - 5
    );
  }

  function updateChartTooltip(event) {
    const canvas = $("#btc-chart");
    const tooltip = ensureChartTooltip();

    if (!canvas || !tooltip || !state.chartData.length) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;

    const left = 12;
    const right = 76;
    const chartWidth = rect.width - left - right;

    const relative = Math.max(
      0,
      Math.min(1, (mouseX - left) / chartWidth)
    );

    const index = Math.round(
      relative * (state.chartData.length - 1)
    );

    chartHoverIndex = index;

    const point = state.chartData[index];

    const date = new Date(point.time);

    tooltip.innerHTML = "";

    const priceLine = document.createElement("strong");
    priceLine.textContent = money(point.price, "USD", 2);

    const dateLine = document.createElement("div");
    dateLine.textContent = date.toLocaleString("en-GB");

    tooltip.append(priceLine, dateLine);

    const wrap = $(".chart-wrap");
    const wrapRect = wrap.getBoundingClientRect();

    const xPosition = event.clientX - wrapRect.left;
    const yPosition = event.clientY - wrapRect.top;

    tooltip.style.display = "block";
    tooltip.style.left = `${Math.max(
      4,
      Math.min(xPosition + 12, wrapRect.width - 170)
    )}px`;

    tooltip.style.top = `${Math.max(
      4,
      Math.min(yPosition - 55, wrapRect.height - 65)
    )}px`;

    drawBitcoinChart();
  }

  function bindChartHover() {
    const canvas = $("#btc-chart");

    if (!canvas) return;

    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "190px";
    canvas.style.cursor = "crosshair";

    canvas.addEventListener("mousemove", updateChartTooltip);

    canvas.addEventListener("mouseleave", () => {
      chartHoverIndex = null;

      if (chartTooltip) {
        chartTooltip.style.display = "none";
      }

      drawBitcoinChart();
    });

    window.addEventListener("resize", drawBitcoinChart);
  }

  async function loadBitcoinHistory(period = "30") {
    state.chartPeriod = period;

    const note = $("#btc-note");

    if (note) {
      note.textContent = "Загрузка исторических данных Bitcoin…";
    }

    try {
      const history = await ArchiveData.getBitcoinHistory(period);

      state.chartData = history.filter(point =>
        Number.isFinite(point.price) &&
        Number.isFinite(point.time)
      );

      chartHoverIndex = null;

      drawBitcoinChart();

      if (note) {
        note.textContent =
          `Исторические данные Bitcoin · ${state.chartData.length} точек · источник CoinGecko/Binance`;
      }

      const tooltip = ensureChartTooltip();

      if (tooltip) tooltip.style.display = "none";

      return state.chartData;
    } catch (error) {
      console.error("История Bitcoin:", error);

      state.chartData = [];
      drawBitcoinChart();

      if (note) {
        note.textContent =
          "История временно недоступна. Попробуйте обновить страницу.";
      }

      return [];
    }
  }

  function bindChartPeriods() {
    $$("#btc-periods button").forEach(button => {
      button.addEventListener("click", () => {
        const period = button.dataset.days;

        $$("#btc-periods button").forEach(item => {
          item.classList.toggle("selected", item === button);
          item.classList.toggle("active", item === button);
        });

        loadBitcoinHistory(period);
      });
    });
  }

  // ==================================================
  // ECONOMIC INDICATORS
  // ==================================================

  function renderMainEconomy(data) {
    const inflation = data.inflation;
    const growth = data.gdpGrowth;
    const unemployment = data.unemployment;

    setText(
      "#economy-inflation",
      inflation ? `${number(inflation.value)}%` : "—"
    );

    setText(
      "#economy-gdp",
      growth ? `${number(growth.value)}%` : "—"
    );

    setText(
      "#economy-unemployment",
      unemployment ? `${number(unemployment.value)}%` : "—"
    );

    const note = $("#economy-note");

    if (note) {
      const years = [
        inflation?.year,
        growth?.year,
        unemployment?.year
      ].filter(Boolean);

      note.textContent = years.length
        ? `World Bank · последние доступные годы: ${[...new Set(years)].join(", ")}`
        : "World Bank · данные пока недоступны";
    }
  }

  async function loadIndicators(countryCode = "PL") {
    const container = $("#large-indicators");

    if (container) {
      container.innerHTML =
        "<div><span>Загрузка показателей…</span><b>…</b></div>";
    }

    try {
      const data = await ArchiveData.getEconomy(countryCode);

      renderMainEconomy(data);

      if (container) {
        const entries = [
          ["Инфляция", data.inflation, "%"],
          ["Рост ВВП", data.gdpGrowth, "%"],
          ["Безработица", data.unemployment, "%"],
          ["ВВП", data.gdp, "USD"],
          ["Население", data.population, ""]
        ];

        container.innerHTML = "";

        entries.forEach(([label, item, unit]) => {
          const row = document.createElement("div");
          const name = document.createElement("span");
          const value = document.createElement("b");

          name.textContent = label;

          if (!item) {
            value.textContent = "Нет опубликованных данных";
          } else if (unit === "USD") {
            value.textContent = money(item.value, "USD", 0);
          } else {
            value.textContent =
              `${number(item.value, 2)}${unit}`;
          }

          if (item?.year) {
            value.title = `Год данных: ${item.year}`;
          }

          row.append(name, value);
          container.appendChild(row);
        });
      }

      const selectedCountry = COUNTRIES.find(
        country => country.code === countryCode
      );

      setText(
        "#country-title",
        selectedCountry?.name || countryCode
      );

      setText(
        "#country-description",
        "Последние доступные макроэкономические данные World Bank."
      );

      const stats = $("#country-stats");

      if (stats) {
        stats.innerHTML = "";

        [
          ["ВВП", data.gdp, "USD"],
          ["Инфляция", data.inflation, "%"],
          ["Безработица", data.unemployment, "%"]
        ].forEach(([label, item, unit]) => {
          const row = document.createElement("div");
          const title = document.createElement("span");
          const value = document.createElement("b");

          title.textContent = label;

          value.textContent = !item
            ? "—"
            : unit === "USD"
              ? money(item.value, "USD", 0)
              : `${number(item.value)}${unit}`;

          row.append(title, value);
          stats.appendChild(row);
        });
      }

      setText(
        "#indicator-source",
        `Источник: World Bank API · ${countryCode}`
      );

      return data;
    } catch (error) {
      console.error("Показатели экономики:", error);

      if (container) {
        container.textContent =
          "Не удалось получить экономические показатели.";
      }

      return null;
    }
  }

  function bindIndicatorCountry() {
    $("#indicator-country")?.addEventListener("change", event => {
      loadIndicators(event.target.value);
    });
  }

  // ==================================================
  // COUNTRY DIRECTORY AND SEARCH
  // ==================================================

  function renderCountryList(filter = "") {
    const container = $("#country-list");

    if (!container) return;

    const query = filter.toLowerCase();

    container.innerHTML = "";

    COUNTRIES
      .filter(country =>
        country.name.toLowerCase().includes(query) ||
        country.code.toLowerCase().includes(query)
      )
      .slice(0, 10)
      .forEach(country => {
        const button = document.createElement("button");
        const flag = document.createTextNode(`${country.flag} `);
        const label = document.createElement("span");

        button.type = "button";
        button.dataset.country = country.code;
        label.textContent = country.name;

        button.append(flag, label);

        button.addEventListener("click", () => {
          loadIndicators(country.code);
          openPage("inflation");
        });

        container.appendChild(button);
      });
  }

  function renderArchive(filter = "") {
    const container = $("#archive-directory");

    if (!container) return;

    const query = filter.toLowerCase();

    container.innerHTML = "";

    const matches = COUNTRIES.filter(country =>
      country.name.toLowerCase().includes(query) ||
      country.code.toLowerCase().includes(query)
    );

    matches.forEach(country => {
      const button = document.createElement("button");

      button.type = "button";
      button.className = "archive-country-item";

      const name = document.createElement("span");
      name.textContent = `${country.flag} ${country.name}`;

      const code = document.createElement("b");
      code.textContent = country.code;

      button.append(name, code);

      button.addEventListener("click", () => {
        loadIndicators(country.code);
        openPage("inflation");
      });

      container.appendChild(button);
    });

    if (!matches.length) {
      container.textContent = "Страна не найдена.";
    }
  }

  function bindSearch() {
    $("#country-search")?.addEventListener("input", event => {
      renderCountryList(event.target.value);
    });

    $("#archive-search")?.addEventListener("input", event => {
      renderArchive(event.target.value);
    });

    $("#search-toggle")?.addEventListener("click", () => {
      const search = $("#archive-search");

      openPage("archive");

      setTimeout(() => {
        search?.focus();
      }, 100);
    });
  }

  // ==================================================
  // GLOBE COUNTRY SELECTION
  // ==================================================

  function bindGlobeCountrySelection() {
    document.addEventListener(
      "archive:country-selected",
      event => {
        const name = event.detail?.name;

        if (!name) return;

        setText("#country-title", name);
        setText(
          "#country-description",
          "Загружаем доступные экономические показатели…"
        );

        const known = COUNTRIES.find(country =>
          country.name.toLowerCase() === name.toLowerCase()
        );

        if (known) {
          loadIndicators(known.code);
        } else {
          setText(
            "#country-description",
            "Для этой страны пока не настроено сопоставление с кодом World Bank. Выберите страну в списке экономических показателей."
          );
        }
      }
    );
  }

  // ==================================================
  // CALCULATORS
  // ==================================================

  function calculateInflation() {
    const amount = Number($("#inflation-amount")?.value);
    const rate = Number($("#inflation-rate")?.value);
    const years = Number($("#inflation-years")?.value);
    const output = $("#inflation-result");

    if (!output) return;

    if (
      !Number.isFinite(amount) ||
      !Number.isFinite(rate) ||
      !Number.isFinite(years) ||
      amount < 0 ||
      years < 0
    ) {
      output.textContent = "Проверьте введённые значения.";
      return;
    }

    const futureValue = amount * Math.pow(
      1 + rate / 100,
      years
    );

    const purchasingPower = amount / Math.pow(
      1 + rate / 100,
      years
    );

    output.textContent =
      `Будущая стоимость: ${number(futureValue, 2)} · ` +
      `Покупательная способность: ${number(purchasingPower, 2)}`;
  }

  function calculateCompound() {
    const principal = Number($("#compound-principal")?.value);
    const rate = Number($("#compound-rate")?.value);
    const years = Number($("#compound-years")?.value);
    const output = $("#compound-result");

    if (!output) return;

    if (
      !Number.isFinite(principal) ||
      !Number.isFinite(rate) ||
      !Number.isFinite(years) ||
      principal < 0 ||
      years < 0
    ) {
      output.textContent = "Проверьте введённые значения.";
      return;
    }

    const total = principal * Math.pow(
      1 + rate / 100,
      years
    );

    const difference = total - principal;

    output.textContent =
      `Итоговая сумма: ${number(total, 2)} · ` +
      `Изменение: ${number(difference, 2)}`;
  }

  function bindCalculators() {
    $("#inflation-calculate")?.addEventListener(
      "click",
      calculateInflation
    );

    $("#compound-calculate")?.addEventListener(
      "click",
      calculateCompound
    );
  }

  // ==================================================
  // UPDATE
  // ==================================================

  async function refreshAllData() {
    setText("#last-updated", "DATA STATUS: UPDATING");

    await Promise.allSettled([
      loadRates(),
      loadBitcoin(),
      loadGold(),
      loadEthereum()
    ]);

    setText(
      "#last-updated",
      `DATA STATUS: UPDATED ${new Date().toLocaleTimeString()}`
    );
  }

  function startRefresh() {
    if (state.refreshTimer) {
      clearInterval(state.refreshTimer);
    }

    // Обновление цен раз в минуту.
    // Курсы НБП и золото могут меняться реже — это зависит от публикации источника.
    state.refreshTimer = setInterval(() => {
      refreshAllData();
    }, 60 * 1000);
  }

  // ==================================================
  // INITIALIZATION
  // ==================================================

  async function init() {
    bindNavigation();
    bindCurrencyConverters();
    bindChartPeriods();
    bindChartHover();
    bindIndicatorCountry();
    bindSearch();
    bindGlobeCountrySelection();
    bindCalculators();

    updateClock();
    setInterval(updateClock, 1000);

    renderCountryList();
    renderArchive();

    await refreshAllData();

    await Promise.allSettled([
      loadBitcoinHistory("30"),
      loadIndicators("PL")
    ]);

    startRefresh();

    window.ArchiveGlobe?.initHero();

    // Главная страница должна оставаться видимой.
    openPage("overview");
  }

  window.ArchiveApp = Object.freeze({
    refresh: refreshAllData,
    openPage,
    loadIndicators,
    loadBitcoinHistory
  });

  document.addEventListener("DOMContentLoaded", init);
})();
