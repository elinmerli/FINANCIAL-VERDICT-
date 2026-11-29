
"use strict";

/*
  THE MONETARY ARCHIVE
  script.js — application controller

  Requires:
  - data.js
  - globe.js
  - Chart.js
*/

(() => {
  const Data = window.ArchiveData;

  if (!Data) {
    console.error("ArchiveData is missing. Check data.js and script order.");
    return;
  }

  const state = {
    rates: {},
    currencies: {},
    ratesDate: null,
    bitcoin: null,
    bitcoinHistory: [],
    gold: null,
    goldHistory: [],
    exchanges: [],
    displayCurrency: "USD",
    chartRange: 30,
    charts: {},
    sourceStatus: {},
    toastTimer: null
  };

  const $ = id => document.getElementById(id);

  const currencySymbols = {
    USD: "$", EUR: "€", PLN: "zł",
    GBP: "£", CHF: "CHF", JPY: "¥"
  };

  const countryFlags = {
    USA: "🇺🇸", POL: "🇵🇱", DEU: "🇩🇪",
    FRA: "🇫🇷", GBR: "🇬🇧", JPN: "🇯🇵",
    CHN: "🇨🇳", IND: "🇮🇳", BRA: "🇧🇷",
    CAN: "🇨🇦", ITA: "🇮🇹", ESP: "🇪🇸",
    AUS: "🇦🇺", CHE: "🇨🇭"
  };

  const currencyNames = {
    USD: "US Dollar", EUR: "Euro", PLN: "Polish Zloty",
    GBP: "British Pound", CHF: "Swiss Franc",
    JPY: "Japanese Yen"
  };

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value ?? "—";
  }

  function safeNumber(value) {
    const result = Number(value);
    return Number.isFinite(result) ? result : null;
  }

  function formatNumber(value, digits = 2) {
    const number = safeNumber(value);
    if (number === null) return "—";

    return number.toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function formatMoney(value, currency = "USD") {
    const number = safeNumber(value);
    if (number === null) return "—";

    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits: currency === "JPY" ? 0 : 2
      }).format(number);
    } catch {
      return `${formatNumber(number)} ${currency}`;
    }
  }

  function formatCompactMoney(value) {
    const number = safeNumber(value);
    if (number === null) return "—";

    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 2
    }).format(number);
  }

  function showToast(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("visible");

    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      toast.classList.remove("visible");
    }, 3500);
  }

  function setSourceStatus(name, success, message = "") {
    state.sourceStatus[name] = {
      success,
      message,
      time: Date.now()
    };

    updateConnectionStatus();
  }

  function updateConnectionStatus() {
    const values = Object.values(state.sourceStatus);
    const dot = $("connection-dot");
    const label = $("connection-label");
    const time = $("connection-time");

    if (!values.length) return;

    const online = values.filter(item => item.success).length;
    const failed = values.length - online;

    if (dot) {
      dot.classList.remove("online", "offline");
      dot.classList.add(online ? "online" : "offline");
    }

    if (label) {
      label.textContent = failed === 0
        ? "DATA SOURCES CONNECTED"
        : online
          ? `${online} SOURCES AVAILABLE`
          : "DATA SOURCES UNAVAILABLE";
    }

    if (time) {
      time.textContent =
        `Last check: ${new Date().toLocaleTimeString()}`;
    }
  }

  async function loadSource(name, callback) {
    try {
      const result = await callback();
      setSourceStatus(name, true);
      return result;
    } catch (error) {
      console.error(`${name}:`, error);
      setSourceStatus(name, false, error.message);
      return null;
    }
  }

  function switchPage(name) {
    const target = $(`page-${name}`);
    if (!target) {
      showToast("This section is not available.");
      return;
    }

    document.querySelectorAll(".page").forEach(page => {
      page.classList.remove("active");
    });

    document.querySelectorAll(".nav-button").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.page === name
      );
    });

    target.classList.add("active");

    if (name === "atlas") {
      requestAnimationFrame(() => {
        window.ArchiveGlobe?.initAtlas();
      });
    }

    if (name === "history") {
      renderHistoryCharts();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function initNavigation() {
    document.querySelectorAll(".nav-button").forEach(button => {
      button.addEventListener("click", () => {
        switchPage(button.dataset.page);
      });
    });

    document.querySelectorAll("[data-go]").forEach(button => {
      button.addEventListener("click", () => {
        switchPage(button.dataset.go);
      });
    });
  }

  /* ---------------- CHARTS ---------------- */

  function createLineChart(id, labels, values, label, options = {}) {
    const canvas = $(id);
    if (!canvas || typeof Chart === "undefined") return;

    if (state.charts[id]) {
      state.charts[id].destroy();
    }

    const context = canvas.getContext("2d");
    const gradient = context.createLinearGradient(0, 0, 0, 190);

    gradient.addColorStop(0, "rgba(208,158,78,0.28)");
    gradient.addColorStop(1, "rgba(208,158,78,0.005)");

    state.charts[id] = new Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets: [{
          label,
          data: values,
          borderColor: options.color || "#d3a354",
          backgroundColor: gradient,
          borderWidth: options.width || 2,
          fill: true,
          tension: 0.28,
          pointRadius: 0,
          pointHoverRadius: 4,
          spanGaps: true
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: {
          intersect: false,
          mode: "index"
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#100b06",
            borderColor: "#a77b3d",
            borderWidth: 1,
            titleColor: "#e5c58e",
            bodyColor: "#ead9b9",
            displayColors: false
          }
        },
        scales: {
          x: {
            grid: { color: "rgba(183,137,72,0.09)" },
            ticks: {
              color: "#9b8562",
              maxTicksLimit: options.ticks || 6,
              maxRotation: 0
            },
            border: { color: "rgba(183,137,72,0.2)" }
          },
          y: {
            grid: { color: "rgba(183,137,72,0.10)" },
            ticks: {
              color: "#9b8562",
              maxTicksLimit: 5,
              callback: value => Number(value).toLocaleString("en-US")
            },
            border: { color: "rgba(183,137,72,0.2)" }
          }
        }
      }
    });
  }

  function createSparkline(id, values, color = "#dca348") {
    const canvas = $(id);
    if (!canvas || typeof Chart === "undefined" || !values.length) return;

    if (state.charts[id]) state.charts[id].destroy();

    state.charts[id] = new Chart(canvas, {
      type: "line",
      data: {
        labels: values.map((_, index) => index),
        datasets: [{
          data: values,
          borderColor: color,
          borderWidth: 1.7,
          pointRadius: 0,
          fill: false,
          tension: 0.35
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false }
        },
        scales: {
          x: { display: false },
          y: { display: false }
        }
      }
    });
  }

  function renderBitcoinCharts() {
    if (!state.bitcoinHistory.length) return;

    const history = state.bitcoinHistory;
    const labels = history.map(item => item.date.slice(0, 10));
    const values = history.map(item => item.price);

    createLineChart(
      "overview-chart",
      labels,
      values,
      "Bitcoin · USD"
    );

    createLineChart(
      "bitcoin-chart",
      labels,
      values,
      "Bitcoin · USD"
    );

    createLineChart(
      "market-chart",
      labels,
      values,
      "Bitcoin · USD"
    );

    createSparkline("spark-btc", values.slice(-24));
  }

  function renderGoldCharts() {
    if (!state.goldHistory.length) return;

    const labels = state.goldHistory.map(item => item.date);
    const values = state.goldHistory.map(item => item.price);

    createLineChart(
      "gold-chart",
      labels,
      values,
      "Gold · PLN per gram"
    );

    createLineChart(
      "history-gold-chart",
      labels,
      values,
      "Gold · PLN per gram"
    );

    createSparkline("spark-gold", values.slice(-24));
  }

  function renderHistoryCharts() {
    if (state.bitcoinHistory.length) {
      createLineChart(
        "history-btc-chart",
        state.bitcoinHistory.map(item => item.date.slice(0, 10)),
        state.bitcoinHistory.map(item => item.price),
        "Bitcoin · USD"
      );
    }

    if (state.goldHistory.length) {
      createLineChart(
        "history-gold-chart",
        state.goldHistory.map(item => item.date),
        state.goldHistory.map(item => item.price),
        "Gold · PLN per gram"
      );
    }
  }

  function renderRange(days) {
    const count = Number(days);
    const allowed = [1, 7, 30, 90, 365];

    if (!allowed.includes(count)) return;

    state.chartRange = count;

    document.querySelectorAll("[data-range]").forEach(button => {
      button.classList.toggle(
        "selected",
        Number(button.dataset.range) === count
      );
    });

    if (!state.bitcoinHistory.length) {
      showToast("Bitcoin history has not loaded yet.");
      return;
    }

    const selected = state.bitcoinHistory.slice(-count);

    createLineChart(
      "overview-chart",
      selected.map(item => item.date.slice(0, 10)),
      selected.map(item => item.price),
      "Bitcoin · USD"
    );
  }

  function initChartControls() {
    document.querySelectorAll("[data-range]").forEach(button => {
      button.addEventListener("click", () => {
        renderRange(button.dataset.range);
      });
    });
  }

  /* ---------------- CURRENCIES ---------------- */

  async function loadCurrencyData() {
    const [currencies, rates] = await Promise.all([
      Data.getCurrencies(),
      Data.getLatestRates("USD")
    ]);

    state.currencies = currencies;
    state.rates = rates.rates;
    state.ratesDate = rates.date;

    populateCurrencySelects();

    setText("rates-date", `Published: ${rates.date}`);

    renderCurrencyTable();
    updateCurrencyTicker();
    updateConverter();
    updateAllConvertedValues();

    setSourceStatus("Currency rates", true);
  }

  function populateSelect(select, selectedValue) {
    if (!select) return;

    const codes = Object.keys(state.currencies).sort();
    select.innerHTML = "";

    codes.forEach(code => {
      const option = document.createElement("option");
      option.value = code;
      option.textContent =
        `${code} · ${state.currencies[code]}`;
      select.appendChild(option);
    });

    if (codes.includes(selectedValue)) {
      select.value = selectedValue;
    }
  }

  function populateCurrencySelects() {
    populateSelect($("convert-from"), "EUR");
    populateSelect($("convert-to"), "USD");
    populateSelect($("calc-from"), "EUR");
    populateSelect($("calc-to"), "USD");
  }

  function renderCurrencyTable() {
    const body = $("currency-table");
    if (!body) return;

    const codes = Object.keys(state.currencies).sort();
    const eurRate = state.rates.EUR;

    body.replaceChildren();

    codes.forEach(code => {
      const perUSD = state.rates[code];
      const perEUR = Number.isFinite(perUSD) && Number.isFinite(eurRate)
        ? perUSD / eurRate
        : null;

      const row = document.createElement("tr");

      [
        code,
        state.currencies[code],
        formatNumber(perUSD, 4),
        formatNumber(perEUR, 4)
      ].forEach(value => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      row.dataset.search =
        `${code} ${state.currencies[code]}`.toLowerCase();

      body.appendChild(row);
    });
  }

  function updateCurrencyTicker() {
    const rates = state.rates;

    setText("ticker-eur", rates.EUR ? formatNumber(1 / rates.EUR, 4) : "—");
    setText("ticker-gbp", rates.GBP ? formatNumber(1 / rates.GBP, 4) : "—");
    setText("ticker-pln", rates.PLN ? formatNumber(rates.PLN, 4) : "—");

    setText("hero-eur", rates.EUR ? formatNumber(1 / rates.EUR, 4) : "—");
    setText("hero-gbp", rates.GBP ? formatNumber(1 / rates.GBP, 4) : "—");

    createSparkline("spark-eur", [1, 1, 1, 1, 1, 1, 1], "#7e9fd5");
    createSparkline("spark-gbp", [1, 1, 1, 1, 1, 1, 1], "#d5b17a");
  }

  function updateConverter() {
    const amount = $("convert-amount");
    const from = $("convert-from");
    const to = $("convert-to");
    const result = $("convert-result");

    if (!amount || !from || !to || !result) return;
    if (!Object.keys(state.rates).length) {
      result.textContent = "Rates unavailable";
      return;
    }

    try {
      const converted = Data.convertCurrency(
        amount.value,
        from.value,
        to.value,
        state.rates
      );

      result.textContent =
        `${formatNumber(converted.result, 2)} ${converted.to}`;
    } catch (error) {
      result.textContent = error.message;
    }
  }

  function swapCurrencies() {
    const from = $("convert-from");
    const to = $("convert-to");

    if (!from || !to) return;

    const previousFrom = from.value;
    from.value = to.value;
    to.value = previousFrom;

    updateConverter();
  }

  function convertToDisplayCurrency(valueUSD) {
    const rate = state.rates[state.displayCurrency];
    if (!Number.isFinite(rate)) return null;
    return valueUSD * rate;
  }

  function updateAllConvertedValues() {
    if (!state.bitcoin) return;

    const price = convertToDisplayCurrency(state.bitcoin.price);
    const currency = state.displayCurrency;

    setText(
      "hero-btc",
      price === null ? "—" : formatMoney(price, currency)
    );

    if (state.gold) {
      const plnRate = state.rates.PLN;
      const targetRate = state.rates[currency];

      if (plnRate && targetRate) {
        const goldConverted =
          state.gold.pricePLNPerGram * targetRate / plnRate;

        setText(
          "hero-gold",
          `${formatNumber(goldConverted, 2)} ${currency}/g`
        );
        setText(
          "gold-price",
          formatNumber(goldConverted, 2)
        );
        setText("gold-unit", `${currency} / gram`);
      }
    }
  }

  function setDisplayCurrency(code) {
    const supported = ["USD", "EUR", "PLN", "GBP", "CHF", "JPY"];

    if (!supported.includes(code)) {
      showToast("Unsupported display currency.");
      return;
    }

    if (!Number.isFinite(state.rates[code])) {
      showToast("The selected currency rate is unavailable.");
      return;
    }

    state.displayCurrency = code;

    const selector = $("display-currency");
    if (selector) selector.value = code;

    const settings = $("settings-currency");
    if (settings) settings.value = code;

    updateAllConvertedValues();
    showToast(`Display currency changed to ${code}.`);
  }

  function initCurrencyControls() {
    ["convert-amount", "convert-from", "convert-to"].forEach(id => {
      const element = $(id);
      if (!element) return;

      element.addEventListener("input", updateConverter);
      element.addEventListener("change", updateConverter);
    });

    $("convert-button")?.addEventListener("click", updateConverter);
    $("swap-currencies")?.addEventListener("click", swapCurrencies);

    $("display-currency")?.addEventListener("change", event => {
      setDisplayCurrency(event.target.value);
    });

    $("currency-search")?.addEventListener("input", event => {
      const query = event.target.value.trim().toLowerCase();

      document.querySelectorAll("#currency-table tr").forEach(row => {
        row.hidden = !row.dataset.search?.includes(query);
      });
    });

    $("calc-currency-button")?.addEventListener("click", () => {
      try {
        const converted = Data.convertCurrency(
          $("calc-amount").value,
          $("calc-from").value,
          $("calc-to").value,
          state.rates
        );

        setText(
          "calc-currency-result",
          `${formatNumber(converted.result, 2)} ${converted.to}`
        );
      } catch (error) {
        setText("calc-currency-result", error.message);
      }
    });
  }

  /* ---------------- BITCOIN ---------------- */

  async function loadBitcoin() {
    const ticker = await Data.getBitcoinTicker();

    state.bitcoin = ticker;

    const price = ticker.price;
    const change = ticker.change24h;
    const changeText = change === null
      ? "Unavailable"
      : `${change >= 0 ? "+" : ""}${formatNumber(change, 2)}%`;

    setText("ticker-btc", formatMoney(price, "USD"));
    setText("ticker-btc-change", changeText);

    setText("overview-btc", formatMoney(price, "USD"));
    setText("bitcoin-price", formatMoney(price, "USD"));

    setText("hero-btc-change", changeText);
    setText("overview-change", changeText);
    setText("bitcoin-change", changeText);

    setText("market-btc-price", formatMoney(price, "USD"));
    setText("market-btc-change", changeText);
    setText("market-btc-cap", formatCompactMoney(ticker.marketCap));
    setText("market-btc-volume", formatCompactMoney(ticker.volume24h));
    setText("market-btc-updated", ticker.lastUpdated || "Not supplied");

    setText("bitcoin-source", `CoinPaprika · ${ticker.lastUpdated || "timestamp unavailable"}`);
    setText("overview-chart-source", `CoinPaprika · last update ${ticker.lastUpdated || "unavailable"}`);

    if (change !== null) {
      const elements = [
        $("ticker-btc-change"),
        $("hero-btc-change"),
        $("overview-change"),
        $("bitcoin-change"),
        $("market-btc-change")
      ];

      elements.forEach(element => {
        if (!element) return;
        element.classList.toggle("positive", change >= 0);
        element.classList.toggle("negative", change < 0);
      });
    }

    updateAllConvertedValues();

    const history = await Data.getBitcoinHistory(365);
    state.bitcoinHistory = history;

    renderBitcoinCharts();
    renderRange(state.chartRange);

    setSourceStatus("Bitcoin", true);
  }

  /* ---------------- GOLD ---------------- */

  async function loadGold() {
    const [latest, history] = await Promise.all([
      Data.getGoldLatest(),
      Data.getGoldHistory(90)
    ]);

    state.gold = latest;
    state.goldHistory = history;

    const latestPrice = latest.pricePLNPerGram;

    setText("ticker-gold", `${formatNumber(latestPrice, 2)} PLN/g`);
    setText("gold-source", `NBP · publication date: ${latest.date}`);

    if (history.length >= 2) {
      const previous = history[history.length - 2].price;
      const change = previous
        ? ((latestPrice - previous) / previous) * 100
        : null;

      const changeText = change === null
        ? "—"
        : `${change >= 0 ? "+" : ""}${formatNumber(change, 2)}%`;

      setText("ticker-gold-change", changeText);
      setText("hero-gold-change", changeText);

      $("ticker-gold-change")?.classList.toggle("positive", change >= 0);
      $("ticker-gold-change")?.classList.toggle("negative", change < 0);
    }

    updateAllConvertedValues();
    renderGoldCharts();

    setSourceStatus("NBP gold", true);
  }

  /* ---------------- ECONOMY ---------------- */

  function displayIndicator(indicator) {
    if (!indicator || indicator.value === null) return "Unavailable";

    if (indicator.unit === "USD") {
      return formatMoney(indicator.value, "USD");
    }

    return `${formatNumber(indicator.value, 2)}%`;
  }

  function setIndicatorValue(valueId, yearId, indicator) {
    setText(valueId, displayIndicator(indicator));
    setText(
      yearId,
      indicator?.year ? `Observation year: ${indicator.year}` : "No observation"
    );
  }

  async function loadEconomy(country = "USA", countryName = null) {
    const result = await Data.getCountryEconomy(country);
    const indicators = result.indicators;

    if (country === "USA") {
      setText("overview-flag", countryFlags.USA);
      setText("overview-country", "UNITED STATES");

      setText("overview-inflation", displayIndicator(indicators.inflation));
      setText("overview-gdp", displayIndicator(indicators.gdpGrowth));
      setText("overview-unemployment", displayIndicator(indicators.unemployment));
      setText("overview-gdppc", displayIndicator(indicators.gdpPerCapita));

      const years = Object.values(indicators)
        .map(item => item.year)
        .filter(Boolean);

      setText(
        "overview-economy-source",
        years.length
          ? `World Bank · observations: ${[...new Set(years)].join(", ")}`
          : "World Bank · observations unavailable"
      );
    }

    setIndicatorValue("econ-inflation", "econ-inflation-year", indicators.inflation);
    setIndicatorValue("econ-gdp", "econ-gdp-year", indicators.gdpGrowth);
    setIndicatorValue("econ-unemployment", "econ-unemployment-year", indicators.unemployment);
    setIndicatorValue("econ-gdppc", "econ-gdppc-year", indicators.gdpPerCapita);

    setText(
      "economy-source",
      `World Bank Open Data · ${countryName || country}`
    );

    setSourceStatus(`World Bank ${country}`, true);

    return result;
  }

  async function loadAtlasCountry(code, name) {
    const profile = $("atlas-country-profile");

    if (profile) {
      profile.textContent = "Loading country indicators…";
    }

    try {
      const result = await Data.getCountryEconomy(code);
      const indicators = result.indicators;

      if (profile) {
        profile.replaceChildren();

        const heading = document.createElement("h3");
        heading.textContent = name;
        profile.appendChild(heading);

        const grid = document.createElement("div");
        grid.className = "stat-grid";

        Object.values(indicators).forEach(item => {
          const card = document.createElement("div");
          card.className = "stat-card";

          const label = document.createElement("span");
          label.textContent = item.label;

          const value = document.createElement("strong");
          value.textContent = displayIndicator(item);

          const year = document.createElement("small");
          year.textContent = item.year
            ? `Observation year: ${item.year}`
            : "No observation available";

          card.append(label, value, year);
          grid.appendChild(card);
        });

        profile.appendChild(grid);

        const source = document.createElement("small");
        source.className = "source-line";
        source.textContent = "Source: World Bank Open Data";
        profile.appendChild(source);
      }
    } catch (error) {
      if (profile) {
        profile.textContent = `Country data unavailable: ${error.message}`;
      }
    }
  }

  function initEconomyControls() {
    $("economy-country")?.addEventListener("change", event => {
      const country = event.target.value;
      loadEconomy(country).catch(error => {
        console.error(error);
        showToast("Could not load country data.");
      });
    });
  }

  /* ---------------- EXCHANGES ---------------- */

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function safeWebsite(value) {
    if (!value) return null;

    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
  }

  function renderExchanges() {
    const body = $("exchange-table");
    if (!body) return;

    const query = ($("exchange-search")?.value || "").trim().toLowerCase();

    const filtered = state.exchanges
      .filter(item => item.name.toLowerCase().includes(query))
      .slice(0, 100);

    body.replaceChildren();

    if (!filtered.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 3;
      cell.textContent = "No matching exchanges found.";
      row.appendChild(cell);
      body.appendChild(row);
      return;
    }

    filtered.forEach(item => {
      const row = document.createElement("tr");

      const name = document.createElement("td");
      name.textContent = item.name;

      const website = document.createElement("td");
      const safeUrl = safeWebsite(item.website);

      if (safeUrl) {
        const link = document.createElement("a");
        link.href = safeUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Visit website ↗";
        website.appendChild(link);
      } else {
        website.textContent = "Not listed";
      }

      const volume = document.createElement("td");
      volume.textContent = item.volume24h === null
        ? "Unavailable"
        : formatMoney(item.volume24h, "USD");

      row.append(name, website, volume);
      body.appendChild(row);
    });
  }

  async function loadExchanges() {
    state.exchanges = await Data.getExchanges();
    renderExchanges();
    setSourceStatus("Exchange directory", true);
  }

  function initExchangeSearch() {
    $("exchange-search")?.addEventListener("input", renderExchanges);
  }

  /* ---------------- CALCULATORS ---------------- */

  function readNonNegative(id) {
    const value = safeNumber($(id)?.value);
    if (value === null || value < 0) {
      throw new Error("Please enter a valid non-negative number.");
    }
    return value;
  }

  function calculateInterest() {
    try {
      const principal = readNonNegative("principal");
      const rate = readNonNegative("interest-rate") / 100;
      const years = readNonNegative("interest-years");
      const periods = Number($("compound-period").value);

      if (!Number.isFinite(periods) || periods <= 0) {
        throw new Error("Choose a valid compounding period.");
      }

      const result = principal * Math.pow(
        1 + rate / periods,
        periods * years
      );

      setText("interest-result", formatMoney(result, "USD"));
    } catch (error) {
      setText("interest-result", error.message);
    }
  }

  function calculateInflation() {
    try {
      const amount = readNonNegative("inflation-amount");
      const rate = safeNumber($("inflation-rate").value);

      if (rate === null || rate <= -100) {
        throw new Error("Enter an inflation rate greater than -100%.");
      }

      const years = readNonNegative("inflation-years");
      const result = amount * Math.pow(1 + rate / 100, years);

      setText("inflation-result", formatMoney(result, "USD"));
    } catch (error) {
      setText("inflation-result", error.message);
    }
  }

  function initCalculators() {
    $("interest-button")?.addEventListener("click", calculateInterest);
    $("inflation-button")?.addEventListener("click", calculateInflation);
  }

  /* ---------------- SEARCH AND SETTINGS ---------------- */

  const searchablePages = [
    { name: "Overview", keywords: "home dashboard main", page: "overview" },
    { name: "Global Atlas", keywords: "globe world countries map", page: "atlas" },
    { name: "Currencies", keywords: "currency rates exchange money", page: "currencies" },
    { name: "Markets & Bitcoin", keywords: "bitcoin crypto markets", page: "markets" },
    { name: "Economy", keywords: "inflation gdp unemployment economy", page: "economy" },
    { name: "Calculators", keywords: "calculator interest inflation conversion", page: "calculators" },
    { name: "Historical Records", keywords: "history archive gold bitcoin", page: "history" },
    { name: "Exchanges", keywords: "exchange trading directory", page: "exchanges" }
  ];

  function initDialogs() {
    const searchDialog = $("search-dialog");
    const settingsDialog = $("settings-dialog");

    $("search-button")?.addEventListener("click", () => {
      if (searchDialog?.showModal) {
        searchDialog.showModal();
        $("global-search")?.focus();
      }
    });

    $("settings-button")?.addEventListener("click", () => {
      if (settingsDialog?.showModal) {
        $("settings-currency").value = state.displayCurrency;
        settingsDialog.showModal();
      }
    });

    $("settings-save")?.addEventListener("click", () => {
      setDisplayCurrency($("settings-currency").value);
      settingsDialog?.close();
    });

    $("global-search")?.addEventListener("input", event => {
      const query = event.target.value.trim().toLowerCase();
      const results = $("search-results");
      if (!results) return;

      results.replaceChildren();

      const matches = searchablePages.filter(item =>
        `${item.name} ${item.keywords}`.toLowerCase().includes(query)
      );

      matches.forEach(item => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = item.name;

        button.addEventListener("click", () => {
          switchPage(item.page);
          searchDialog.close();
        });

        results.appendChild(button);
      });

      if (!matches.length && query) {
        const message = document.createElement("p");
        message.textContent = "No matching archive section.";
        results.appendChild(message);
      }
    });
  }

  /* ---------------- DATE ---------------- */

  function updateDate() {
    setText(
      "current-date",
      new Date().toLocaleDateString("en-GB", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric"
      }).toUpperCase()
    );
  }

  /* ---------------- STARTUP AND REFRESH ---------------- */

  async function startApplication() {
    updateDate();

    initNavigation();
    initChartControls();
    initCurrencyControls();
    initEconomyControls();
    initExchangeSearch();
    initCalculators();
    initDialogs();

    if (window.ArchiveGlobe) {
      window.ArchiveGlobe.initHero();
    }

    const jobs = [
      loadSource("Currency rates", loadCurrencyData),
      loadSource("Bitcoin", loadBitcoin),
      loadSource("NBP gold", loadGold),
      loadSource("World Bank USA", () => loadEconomy("USA")),
      loadSource("Exchange directory", loadExchanges)
    ];

    await Promise.all(jobs);

    if (state.bitcoinHistory.length) {
      renderRange(state.chartRange);
    }

    updateAllConvertedValues();

    console.info("The Monetary Archive initialized.", {
      currencyRates: Object.keys(state.rates).length,
      bitcoinLoaded: Boolean(state.bitcoin),
      goldLoaded: Boolean(state.gold),
      exchangesLoaded: state.exchanges.length
    });
  }

  function scheduleRefresh() {
    // Crypto ticker: refresh every 5 minutes.
    setInterval(() => {
      loadSource("Bitcoin", loadBitcoin);
    }, 5 * 60 * 1000);

    // Reference FX rates: refresh hourly.
    setInterval(() => {
      loadSource("Currency rates", loadCurrencyData);
    }, 60 * 60 * 1000);

    // NBP publishes official gold observations, not a second-by-second feed.
    setInterval(() => {
      loadSource("NBP gold", loadGold);
    }, 60 * 60 * 1000);

    // World Bank indicators are annual; refresh infrequently.
    setInterval(() => {
      const selected = $("economy-country")?.value || "USA";
      loadSource(`World Bank ${selected}`, () => loadEconomy(selected));
    }, 24 * 60 * 60 * 1000);
  }

  window.ArchiveApp = Object.freeze({
    switchPage,
    loadAtlasCountry,
    refresh: startApplication
  });

  document.addEventListener("DOMContentLoaded", async () => {
    await startApplication();
    scheduleRefresh();
  });

})();
