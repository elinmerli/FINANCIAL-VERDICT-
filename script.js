
"use strict";

(() => {
  const Data = window.ArchiveData;

  if (!Data) {
    console.error("ArchiveData is missing. Check data.js load order.");
    return;
  }

  const state = {
    page: "overview",
    rates: null,
    bitcoin: null,
    gold: null,
    charts: {},
    refreshTimer: null,
    refreshInterval: 300000,
    displayCurrency: "USD",
    loading: false
  };

  const $ = id => document.getElementById(id);

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value ?? "—";
  }

  function setHTML(id, value) {
    const element = $(id);
    if (element) element.innerHTML = value;
  }

  function showToast(message) {
    const toast = $("app-toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("visible");

    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => {
      toast.classList.remove("visible");
    }, 3500);
  }

  function setStatus(message) {
    setText("last-updated", message);
    setText("footer-data-status", message.toUpperCase());
  }

  function formatNumber(value, digits = 2) {
    if (!Number.isFinite(Number(value))) return "—";

    return Number(value).toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function setChange(element, value) {
    if (!element) return;

    element.classList.remove("negative", "positive");

    if (!Number.isFinite(Number(value))) {
      element.textContent = "—";
      return;
    }

    const number = Number(value);
    element.textContent = `${number > 0 ? "+" : ""}${number.toFixed(2)}%`;
    element.classList.add(number < 0 ? "negative" : "positive");
  }

  function createChart(id, config) {
    const canvas = $(id);

    if (!canvas || typeof Chart !== "function") return null;

    if (state.charts[id]) {
      state.charts[id].destroy();
      delete state.charts[id];
    }

    const chart = new Chart(canvas, config);
    state.charts[id] = chart;
    return chart;
  }

  function chartOptions(extra = {}) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 350 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#17130c",
          borderColor: "rgba(184,148,89,.4)",
          borderWidth: 1,
          titleColor: "#d1b078",
          bodyColor: "#e7dcc5",
          padding: 10
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: "#827762",
            maxTicksLimit: 7,
            font: { family: "DM Mono", size: 9 }
          },
          border: { color: "rgba(184,148,89,.2)" }
        },
        y: {
          grid: { color: "rgba(184,148,89,.10)" },
          ticks: {
            color: "#827762",
            font: { family: "DM Mono", size: 9 }
          },
          border: { display: false }
        }
      },
      ...extra
    };
  }

  function lineDataset(label, values) {
    return {
      label,
      data: values,
      borderColor: "#b89459",
      backgroundColor: "rgba(184,148,89,.10)",
      borderWidth: 1.6,
      pointRadius: 0,
      pointHoverRadius: 4,
      fill: true,
      tension: .28
    };
  }

  function renderLineChart(id, labels, values, label = "Value", extraOptions = {}) {
    if (!labels.length || !values.length) return null;

    return createChart(id, {
      type: "line",
      data: {
        labels,
        datasets: [lineDataset(label, values)]
      },
      options: chartOptions(extraOptions)
    });
  }

  function showChartMessage(id, message) {
    const canvas = $(id);
    if (!canvas) return;

    const parent = canvas.parentElement;
    if (!parent) return;

    let notice = parent.querySelector(".chart-notice");

    if (!notice) {
      notice = document.createElement("div");
      notice.className = "chart-notice";
      notice.style.cssText =
        "display:grid;place-items:center;min-height:75px;color:#827762;font:10px 'DM Mono',monospace;text-align:center;padding:12px";
      parent.appendChild(notice);
    }

    notice.textContent = message;
    canvas.style.display = "none";
  }

  function clearChartMessage(id) {
    const canvas = $(id);
    if (!canvas) return;

    canvas.style.display = "block";
    const notice = canvas.parentElement?.querySelector(".chart-notice");
    if (notice) notice.remove();
  }

  function navigate(page) {
    const target = $(`page-${page}`);
    if (!target) return;

    state.page = page;

    document.querySelectorAll(".page-section").forEach(section => {
      section.classList.toggle("active", section === target);
    });

    document.querySelectorAll(".nav-link").forEach(button => {
      button.classList.toggle("active", button.dataset.page === page);
    });

    if (page === "atlas") {
      requestAnimationFrame(() => {
        window.ArchiveGlobe?.initAtlas();
        window.ArchiveGlobe?.resizeAtlas();
      });
    }

    if (page === "markets" && state.bitcoin) {
      loadBitcoinHistory(90);
    }

    if (page === "history") {
      loadHistoryCharts();
    }

    if (page === "economy") {
      loadEconomy($("economy-country")?.value || "USA");
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function initNavigation() {
    document.querySelectorAll("[data-page]").forEach(button => {
      button.addEventListener("click", () => {
        navigate(button.dataset.page);
      });
    });

    document.querySelectorAll("[data-page-link]").forEach(button => {
      button.addEventListener("click", () => {
        navigate(button.dataset.pageLink);
      });
    });
  }

  function fillCurrencySelect(select, selected = "USD") {
    if (!select) return;

    select.replaceChildren();

    Data.CURRENCIES.forEach(code => {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = code;
      select.appendChild(option);
    });

    select.value = Data.CURRENCIES.includes(selected) ? selected : "USD";
  }

  function initCurrencySelects() {
    fillCurrencySelect($("convert-from"), "USD");
    fillCurrencySelect($("convert-to"), "EUR");
    fillCurrencySelect($("calc-fx-from"), "USD");
    fillCurrencySelect($("calc-fx-to"), "EUR");
  }

  function convertCurrency(amount, from, to) {
    if (!state.rates?.rates) {
      throw new Error("Exchange rates have not loaded yet.");
    }

    if (!Number.isFinite(amount) || amount < 0) {
      throw new Error("Enter a valid non-negative amount.");
    }

    const rates = state.rates.rates;
    const base = state.rates.base;

    if (from === to) return amount;

    if (!rates[from] || !rates[to]) {
      throw new Error("A rate for one of the selected currencies is unavailable.");
    }

    // Rates are quoted as units of currency per 1 EUR.
    const amountInBase = amount / rates[from];
    return amountInBase * rates[to];
  }

  function runConverter() {
    const amount = Number($("convert-amount")?.value);
    const from = $("convert-from")?.value;
    const to = $("convert-to")?.value;

    try {
      const result = convertCurrency(amount, from, to);
      setText("convert-result", formatNumber(result, 4));
      setText("converter-status", `Reference rate date: ${state.rates.date || "not supplied"}`);
    } catch (error) {
      setText("convert-result", "—");
      setText("converter-status", error.message);
    }
  }

  function runCalculatorConverter() {
    const amount = Number($("calc-fx-amount")?.value);
    const from = $("calc-fx-from")?.value;
    const to = $("calc-fx-to")?.value;

    try {
      const result = convertCurrency(amount, from, to);
      setText("calc-fx-output", `${formatNumber(result, 4)} ${to}`);
    } catch (error) {
      setText("calc-fx-output", error.message);
    }
  }

  function initConverter() {
    $("convert-button")?.addEventListener("click", runConverter);

    $("swap-currencies")?.addEventListener("click", () => {
      const from = $("convert-from");
      const to = $("convert-to");

      if (!from || !to) return;

      const previous = from.value;
      from.value = to.value;
      to.value = previous;

      runConverter();
    });

    $("calc-fx-run")?.addEventListener("click", runCalculatorConverter);

    ["convert-amount", "convert-from", "convert-to"].forEach(id => {
      $(id)?.addEventListener("change", runConverter);
    });
  }

  function calculateCompoundInterest() {
    const principal = Number($("compound-principal")?.value);
    const rate = Number($("compound-rate")?.value);
    const years = Number($("compound-years")?.value);
    const frequency = Number($("compound-frequency")?.value);

    if (
      !Number.isFinite(principal) || principal < 0 ||
      !Number.isFinite(rate) || rate <= -100 ||
      !Number.isFinite(years) || years < 0 ||
      !Number.isInteger(frequency) || frequency < 1
    ) {
      setText("compound-output", "Check the entered values.");
      return;
    }

    const result = principal * Math.pow(
      1 + (rate / 100) / frequency,
      frequency * years
    );

    setText(
      "compound-output",
      `${result.toLocaleString("en-US", {
        style: "currency",
        currency: state.displayCurrency,
        maximumFractionDigits: 2
      })} · final value`
    );
  }

  function calculateInflation() {
    const amount = Number($("inflation-amount")?.value);
    const rate = Number($("inflation-rate")?.value);
    const years = Number($("inflation-years")?.value);

    if (
      !Number.isFinite(amount) || amount < 0 ||
      !Number.isFinite(rate) || rate <= -100 ||
      !Number.isFinite(years) || years < 0
    ) {
      setText("inflation-output", "Check the entered values.");
      return;
    }

    const futureCost = amount * Math.pow(1 + rate / 100, years);

    setText(
      "inflation-output",
      `${futureCost.toLocaleString("en-US", {
        style: "currency",
        currency: state.displayCurrency,
        maximumFractionDigits: 2
      })} · estimated future cost`
    );
  }

  function initCalculators() {
    $("compound-run")?.addEventListener("click", calculateCompoundInterest);
    $("inflation-run")?.addEventListener("click", calculateInflation);
  }

  async function loadRates() {
    try {
      state.rates = await Data.getExchangeRates("EUR");

      const usdPerEur = state.rates.rates.USD;
      const eurPerUsd = usdPerEur ? 1 / usdPerEur : null;

      setText(
        "ticker-eurusd",
        eurPerUsd ? formatNumber(usdPerEur, 4) : "—"
      );

      setText(
        "hero-eurusd-price",
        usdPerEur ? formatNumber(usdPerEur, 4) : "—"
      );

      setText("hero-eurusd-change", "Daily reference");
      setText("ticker-eurusd-change", "Reference");

      renderCurrencyTable();
      runConverter();
      runCalculatorConverter();

      return true;
    } catch (error) {
      console.error("Currency rates:", error);
      setText("ticker-eurusd", "Unavailable");
      setText("hero-eurusd-price", "Unavailable");
      setText("currency-source-note", `Exchange-rate source error: ${error.message}`);
      setText("converter-status", "Exchange rates could not be loaded.");
      setHTML(
        "currency-table-body",
        '<tr><td colspan="5" class="empty-cell">Exchange-rate data is unavailable. Try again later.</td></tr>'
      );
      return false;
    }
  }

  function renderCurrencyTable() {
    const body = $("currency-table-body");
    if (!body || !state.rates) return;

    const filter = ($("currency-search")?.value || "").trim().toLowerCase();
    const rates = state.rates.rates;
    const rows = Object.entries(rates)
      .filter(([code]) => code.toLowerCase().includes(filter))
      .sort(([a], [b]) => a.localeCompare(b));

    body.replaceChildren();

    rows.forEach(([code, perEUR]) => {
      const perUSD = rates.USD ? perEUR / rates.USD : null;
      const row = document.createElement("tr");

      [
        code,
        currencyName(code),
        formatNumber(perEUR, 5),
        perUSD === null ? "—" : formatNumber(perUSD, 5),
        state.rates.date || "—"
      ].forEach(value => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      body.appendChild(row);
    });

    if (!rows.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 5;
      cell.className = "empty-cell";
      cell.textContent = "No matching currencies.";
      row.appendChild(cell);
      body.appendChild(row);
    }

    setText("currency-source-note", `Frankfurter reference rates · ${state.rates.date || "date not supplied"}`);
  }

  function currencyName(code) {
    try {
      return new Intl.DisplayNames(["en"], { type: "currency" }).of(code) || code;
    } catch {
      return code;
    }
  }

  async function loadBitcoin() {
    try {
      state.bitcoin = await Data.getBitcoin();
      const btc = state.bitcoin;

      const price = Data.formatMoney(btc.price, "USD", 2);
      const cap = Data.formatCompact(btc.marketCap, "USD");
      const volume = Data.formatCompact(btc.volume24h, "USD");

      setText("ticker-btc", price);
      setText("hero-btc-price", price);
      setText("btc-large-price", price);
      setText("markets-btc-price", price);

      setText("markets-btc-cap", cap);
      setText("markets-btc-volume", volume);
      setText("markets-btc-rank", btc.rank ? `#${btc.rank}` : "—");

      setChange($("ticker-btc-change"), btc.change24h);
      setChange($("hero-btc-change"), btc.change24h);
      setChange($("btc-large-change"), btc.change24h);
      setChange($("markets-btc-change"), btc.change24h);

      return true;
    } catch (error) {
      console.error("Bitcoin:", error);
      [
        "ticker-btc",
        "hero-btc-price",
        "btc-large-price",
        "markets-btc-price",
        "markets-btc-cap",
        "markets-btc-volume",
        "markets-btc-rank"
      ].forEach(id => setText(id, "Unavailable"));

      setText("btc-history-status", "Bitcoin data unavailable.");
      return false;
    }
  }

  async function loadBitcoinHistory(days = 30) {
    const chartIds = [
      "bitcoin-chart",
      "markets-btc-chart",
      "history-btc-chart"
    ];

    try {
      const history = await Data.getBitcoinHistory(days);

      if (!history.length) {
        throw new Error("No historical observations were returned.");
      }

      const labels = history.map(item => Data.dateLabel(item.date));
      const values = history.map(item => item.price);

      chartIds.forEach(id => {
        clearChartMessage(id);
        renderLineChart(id, labels, values, "Bitcoin · USD");
      });

      setText("btc-history-status", `${history.length} observations`);
    } catch (error) {
      console.error("Bitcoin history:", error);

      chartIds.forEach(id => {
        showChartMessage(id, "Bitcoin historical data is currently unavailable.");
      });

      setText("btc-history-status", "History unavailable");
    }
  }

  async function loadGold() {
    try {
      state.gold = await Data.getGoldLatest();

      const price = state.gold.price;
      setText("ticker-gold", `${formatNumber(price, 2)} PLN`);
      setText("hero-gold-price", `${formatNumber(price, 2)} PLN`);
      setText("gold-large-price", formatNumber(price, 2));

      if (state.gold.change !== null && state.gold.previousPrice) {
        const changePercent =
          state.gold.change / state.gold.previousPrice * 100;

        setChange($("gold-large-change"), changePercent);
        setChange($("hero-gold-change"), changePercent);
        setChange($("ticker-gold-change"), changePercent);
      } else {
        setText("gold-large-change", "Daily comparison unavailable");
        setText("hero-gold-change", "—");
        setText("ticker-gold-change", "—");
      }

      return true;
    } catch (error) {
      console.error("Gold:", error);
      setText("ticker-gold", "Unavailable");
      setText("hero-gold-price", "Unavailable");
      setText("gold-large-price", "Unavailable");
      setText("gold-large-change", "Source unavailable");
      return false;
    }
  }

  async function loadGoldHistory() {
    const chartIds = ["gold-chart", "history-gold-chart"];

    try {
      const history = await Data.getGoldHistory(30);

      if (!history.length) {
        throw new Error("No gold observations returned.");
      }

      const labels = history.map(item => Data.dateLabel(item.date));
      const values = history.map(item => item.price);

      chartIds.forEach(id => {
        clearChartMessage(id);
        renderLineChart(id, labels, values, "Gold · PLN per gram");
      });
    } catch (error) {
      console.error("Gold history:", error);
      chartIds.forEach(id => {
        showChartMessage(id, "Gold historical data is currently unavailable.");
      });
    }
  }

  async function loadHistoryCharts() {
    await Promise.allSettled([
      loadBitcoinHistory(180),
      loadGoldHistory()
    ]);
  }

  async function loadEconomy(countryCode) {
    const ids = [
      "economy-gdp-growth",
      "economy-inflation",
      "economy-unemployment",
      "economy-gdp-capita"
    ];

    ids.forEach(id => setText(id, "Loading…"));

    const indicators = [
      ["gdpGrowth", "economy-gdp-growth", "economy-gdp-growth-year", true],
      ["inflation", "economy-inflation", "economy-inflation-year", true],
      ["unemployment", "economy-unemployment", "economy-unemployment-year", true],
      ["gdpPerCapita", "economy-gdp-capita", "economy-gdp-capita-year", false]
    ];

    const results = await Promise.allSettled(
      indicators.map(([key]) =>
        Data.getWorldBankIndicator(countryCode, Data.INDICATORS[key], 10)
      )
    );

    const growthHistory = results[0].status === "fulfilled"
      ? results[0].value
      : [];

    indicators.forEach(([key, valueId, yearId, percent], index) => {
      const result = results[index];

      if (result.status !== "fulfilled" || !result.value.length) {
        setText(valueId, "Unavailable");
        setText(yearId, "No observation");
        return;
      }

      const latest = result.value[result.value.length - 1];

      setText(
        valueId,
        percent
          ? Data.formatPercent(latest.value)
          : Data.formatMoney(latest.value, "USD", 0)
      );

      setText(yearId, `Latest available: ${latest.year}`);
    });

    if (growthHistory.length) {
      clearChartMessage("economy-chart");
      renderLineChart(
        "economy-chart",
        growthHistory.map(item => String(item.year)),
        growthHistory.map(item => item.value),
        "GDP growth · %"
      );
    } else {
      showChartMessage("economy-chart", "GDP growth history is unavailable.");
    }

    setText(
      "economy-source-note",
      `World Bank · ${Data.COUNTRY_NAMES[countryCode] || countryCode}. Latest available observation for each indicator; years may differ.`
    );
  }

  async function loadAtlasCountry(code, name) {
    const profileElement = $("atlas-country-profile");
    if (!profileElement) return;

    profileElement.textContent = "Loading World Bank indicators…";

    try {
      const profile = await Data.getCountryProfile(code);
      const labels = {
        gdpGrowth: "GDP growth",
        inflation: "Inflation",
        unemployment: "Unemployment",
        gdpPerCapita: "GDP per capita"
      };

      profileElement.replaceChildren();

      Object.entries(labels).forEach(([key, label]) => {
        const latest = profile.latest[key];
        const row = document.createElement("div");
        row.className = "profile-metric";

        const title = document.createElement("span");
        title.textContent = label;

        const value = document.createElement("strong");

        if (!latest) {
          value.textContent = "No data";
        } else if (key === "gdpPerCapita") {
          value.textContent = `${Data.formatMoney(latest.value, "USD", 0)} · ${latest.year}`;
        } else {
          value.textContent = `${formatNumber(latest.value, 2)}% · ${latest.year}`;
        }

        row.append(title, value);
        profileElement.appendChild(row);
      });

      if (!Object.values(profile.latest).some(Boolean)) {
        profileElement.textContent =
          `No World Bank observations are available for ${name}.`;
      }
    } catch (error) {
      console.error("Atlas country profile:", error);
      profileElement.textContent =
        "Country information could not be loaded. Please try again later.";
    }
  }

  function initEconomy() {
    $("economy-country")?.addEventListener("change", event => {
      loadEconomy(event.target.value);
    });
  }

  function initCurrencySearch() {
    $("currency-search")?.addEventListener("input", renderCurrencyTable);
  }

  function initChartPeriods() {
    document.querySelectorAll('[data-chart="market"] [data-range]').forEach(button => {
      button.addEventListener("click", () => {
        document.querySelectorAll('[data-chart="market"] [data-range]').forEach(item => {
          item.classList.toggle("selected", item === button);
        });

        const range = button.dataset.range;
        const days = {
          "1D": 7,
          "1W": 7,
          "1M": 30,
          "3M": 90,
          "1Y": 365,
          "ALL": 365
        }[range] || 30;

        loadBitcoinHistory(days);
      });
    });
  }

  function initDialogs() {
    const searchDialog = $("search-dialog");
    const settingsDialog = $("settings-dialog");

    $("search-open")?.addEventListener("click", () => {
      if (typeof searchDialog?.showModal === "function") {
        searchDialog.showModal();
        $("global-search")?.focus();
      }
    });

    $("settings-open")?.addEventListener("click", () => {
      if (typeof settingsDialog?.showModal === "function") {
        settingsDialog.showModal();
      }
    });

    $("global-search")?.addEventListener("input", event => {
      renderSearchResults(event.target.value);
    });

    $("save-settings")?.addEventListener("click", () => {
      const currency = $("settings-currency")?.value || "USD";
      const interval = Number($("refresh-interval")?.value || 300000);

      state.displayCurrency = currency;
      state.refreshInterval = interval;

      if ($("display-currency")) $("display-currency").value = currency;

      restartRefreshTimer();
      settingsDialog?.close();

      showToast("Preferences applied.");
    });

    $("display-currency")?.addEventListener("change", event => {
      state.displayCurrency = event.target.value;
      if ($("settings-currency")) {
        $("settings-currency").value = event.target.value;
      }
    });

    $("atlas-reset")?.addEventListener("click", () => {
      window.ArchiveGlobe?.resetAtlas();
    });
  }

  const searchablePages = [
    ["Overview", "overview"],
    ["Global Atlas", "atlas"],
    ["Currencies", "currencies"],
    ["Markets and Bitcoin", "markets"],
    ["World Economy", "economy"],
    ["Calculators", "calculators"],
    ["Historical Records", "history"],
    ["Exchanges", "exchanges"]
  ];

  function renderSearchResults(query) {
    const container = $("search-results");
    if (!container) return;

    container.replaceChildren();

    const normalized = query.trim().toLowerCase();

    if (!normalized) return;

    const results = searchablePages.filter(([name]) =>
      name.toLowerCase().includes(normalized)
    );

    if (!results.length) {
      const message = document.createElement("p");
      message.className = "source-note";
      message.textContent = "No matching archive sections.";
      container.appendChild(message);
      return;
    }

    results.forEach(([name, page]) => {
      const button = document.createElement("button");
      button.className = "search-result";
      button.type = "button";
      button.textContent = name;

      button.addEventListener("click", () => {
        $("search-dialog")?.close();
        navigate(page);
      });

      container.appendChild(button);
    });
  }

  function initSettings() {
    if ($("refresh-interval")) {
      $("refresh-interval").value = String(state.refreshInterval);
    }

    if ($("settings-currency")) {
      $("settings-currency").value = state.displayCurrency;
    }
  }

  function updateClock() {
    const now = new Date();

    setText(
      "current-date",
      new Intl.DateTimeFormat("en-GB", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric"
      }).format(now).toUpperCase()
    );
  }

  async function refreshData() {
    if (state.loading) return;

    state.loading = true;
    setStatus("Updating data…");

    try {
      const results = await Promise.allSettled([
        loadRates(),
        loadBitcoin(),
        loadGold()
      ]);

      const successful = results.filter(
        result => result.status === "fulfilled" && result.value === true
      ).length;

      if (successful === results.length) {
        setStatus(`Updated ${new Date().toLocaleTimeString()}`);
      } else if (successful > 0) {
        setStatus(`${successful} of ${results.length} sources available`);
      } else {
        setStatus("Data sources unavailable");
      }

      if (state.page === "overview" || state.page === "markets") {
        await loadBitcoinHistory(30);
      }

      await loadGoldHistory();
    } finally {
      state.loading = false;
    }
  }

  function restartRefreshTimer() {
    if (state.refreshTimer) {
      window.clearInterval(state.refreshTimer);
    }

    state.refreshTimer = window.setInterval(
      refreshData,
      state.refreshInterval
    );
  }

  function init() {
    updateClock();
    window.setInterval(updateClock, 60000);

    initNavigation();
    initCurrencySelects();
    initConverter();
    initCalculators();
    initCurrencySearch();
    initChartPeriods();
    initDialogs();
    initEconomy();
    initSettings();

    window.ArchiveGlobe?.initHero();

    $("economy-country") && loadEconomy($("economy-country").value);

    refreshData();
    restartRefreshTimer();

    console.info("The Monetary Archive initialized.");
  }

  window.ArchiveApp = Object.freeze({
    navigate,
    loadAtlasCountry,
    refreshData
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
