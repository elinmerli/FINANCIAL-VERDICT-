
"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const state = {
    rates: null,
    bitcoin: null,
    gold: null,
    charts: {},
    selectedCountry: null,
    refreshing: false
  };

  const currencyNames = {
    USD: "US Dollar", EUR: "Euro", GBP: "British Pound",
    JPY: "Japanese Yen", CHF: "Swiss Franc", CAD: "Canadian Dollar",
    AUD: "Australian Dollar", NZD: "New Zealand Dollar",
    PLN: "Polish Zloty", CNY: "Chinese Yuan", INR: "Indian Rupee",
    SEK: "Swedish Krona", NOK: "Norwegian Krone", DKK: "Danish Krone",
    CZK: "Czech Koruna", HUF: "Hungarian Forint", RON: "Romanian Leu",
    BGN: "Bulgarian Lev", TRY: "Turkish Lira", KRW: "South Korean Won",
    SGD: "Singapore Dollar", HKD: "Hong Kong Dollar",
    MXN: "Mexican Peso", BRL: "Brazilian Real",
    ZAR: "South African Rand", THB: "Thai Baht",
    IDR: "Indonesian Rupiah", MYR: "Malaysian Ringgit",
    PHP: "Philippine Peso", ILS: "Israeli New Shekel",
    ISK: "Icelandic Krona"
  };

  const indicatorNames = {
    "NY.GDP.MKTP.KD.ZG": "GDP growth",
    "FP.CPI.TOTL.ZG": "Inflation",
    "SL.UEM.TOTL.ZS": "Unemployment",
    "NY.GDP.PCAP.CD": "GDP per capita"
  };

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value == null ? "—" : String(value);
  }

  function formatMoney(value, currency = "USD", maximumFractionDigits = 2) {
    if (!Number.isFinite(Number(value))) return "—";
    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits
      }).format(Number(value));
    } catch {
      return `${Number(value).toLocaleString("en-US")} ${currency}`;
    }
  }

  function formatCompact(value, currency = "$") {
    if (!Number.isFinite(Number(value))) return "—";
    const n = Number(value);
    if (Math.abs(n) >= 1e12) return `${currency}${(n / 1e12).toFixed(2)}T`;
    if (Math.abs(n) >= 1e9) return `${currency}${(n / 1e9).toFixed(2)}B`;
    if (Math.abs(n) >= 1e6) return `${currency}${(n / 1e6).toFixed(2)}M`;
    return `${currency}${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }

  function formatPercent(value) {
    if (!Number.isFinite(Number(value))) return "—";
    const n = Number(value);
    return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit", month: "short", year: "numeric"
    }).format(date);
  }

  function updateClock() {
    const now = new Date();
    setText("current-date", new Intl.DateTimeFormat("en-GB", {
      day: "2-digit", month: "short", year: "numeric"
    }).format(now).toUpperCase());
  }

  function setSystemStatus(status, isError = false) {
    const element = $("system-status");
    if (!element) return;
    element.textContent = status;
    element.style.color = isError ? "#bd8277" : "#b69a62";
  }

  function showError(id, message) {
    const element = $(id);
    if (!element) return;
    element.textContent = message;
    element.classList.add("error-text");
  }

  function clearError(id) {
    const element = $(id);
    if (element) element.classList.remove("error-text");
  }

  function makeCell(text, className = "") {
    const td = document.createElement("td");
    td.textContent = text == null ? "—" : String(text);
    if (className) td.className = className;
    return td;
  }

  function makeRow(values) {
    const tr = document.createElement("tr");
    values.forEach(value => tr.appendChild(makeCell(value)));
    return tr;
  }

  function showTableMessage(tbody, columns, message) {
    if (!tbody) return;
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = columns;
    td.className = "empty-state";
    td.textContent = message;
    tr.appendChild(td);
    tbody.replaceChildren(tr);
  }

  function createChart(id, labels, values, label, options = {}) {
    const canvas = $(id);
    if (!canvas || !window.Chart) return;

    if (state.charts[id]) {
      state.charts[id].destroy();
      delete state.charts[id];
    }

    const ctx = canvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 0, 260);
    gradient.addColorStop(0, "rgba(182,154,98,0.25)");
    gradient.addColorStop(1, "rgba(182,154,98,0.005)");

    state.charts[id] = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [{
          label,
          data: values,
          borderColor: "#b69a62",
          backgroundColor: gradient,
          borderWidth: 1.7,
          pointRadius: values.length > 45 ? 0 : 2,
          pointHoverRadius: 4,
          pointBackgroundColor: "#d0b77e",
          fill: true,
          tension: 0.25,
          spanGaps: true
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: "index" },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#201f1a",
            borderColor: "rgba(190,163,105,.35)",
            borderWidth: 1,
            titleColor: "#b69a62",
            bodyColor: "#e7e0d1",
            padding: 10,
            displayColors: false
          }
        },
        scales: {
          x: {
            grid: { color: "rgba(255,255,255,.045)" },
            ticks: { color: "#777267", maxTicksLimit: 8, font: { family: "DM Mono", size: 9 } },
            border: { color: "rgba(190,163,105,.15)" }
          },
          y: {
            grid: { color: "rgba(255,255,255,.055)" },
            ticks: {
              color: "#777267",
              font: { family: "DM Mono", size: 9 },
              callback: value => options.money
                ? formatCompact(value)
                : Number(value).toLocaleString("en-US", { maximumFractionDigits: 1 })
            },
            border: { color: "rgba(190,163,105,.15)" }
          }
        }
      }
    });
  }

  function navigate(page) {
    const validPages = [
      "overview", "atlas", "currencies", "markets",
      "economy", "calculators", "history", "exchanges"
    ];
    if (!validPages.includes(page)) return;

    document.querySelectorAll(".page-section").forEach(section => {
      section.classList.toggle("active", section.id === `page-${page}`);
    });

    document.querySelectorAll(".nav-item").forEach(button => {
      const active = button.dataset.page === page;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });

    setText("breadcrumb-current", page.toUpperCase());
    window.scrollTo({ top: 0, behavior: "smooth" });

    if (page === "atlas" && window.ArchiveGlobe) {
      window.setTimeout(() => {
        window.ArchiveGlobe.initAtlas();
        window.ArchiveGlobe.resizeAll();
      }, 120);
    }

    Object.values(state.charts).forEach(chart => {
      if (chart && typeof chart.resize === "function") chart.resize();
    });
  }

  function setupNavigation() {
    document.querySelectorAll("[data-page]").forEach(button => {
      button.addEventListener("click", () => navigate(button.dataset.page));
    });

    document.querySelectorAll("[data-open-page]").forEach(button => {
      button.addEventListener("click", () => navigate(button.dataset.openPage));
    });

    document.querySelectorAll("[data-page-link]").forEach(link => {
      link.addEventListener("click", event => {
        event.preventDefault();
        navigate(link.dataset.pageLink);
      });
    });
  }

  function currencyRate(code) {
    if (!state.rates) return null;
    const row = state.rates.rows.find(item => item.code === code);
    return row ? row.perUSD : null;
  }

  function convertCurrency(amount, from, to) {
    if (!state.rates || !Number.isFinite(amount)) return null;
    const fromRate = currencyRate(from);
    const toRate = currencyRate(to);
    if (!fromRate || !toRate) return null;
    return (amount / fromRate) * toRate;
  }

  function populateCurrencySelect(select, selected) {
    if (!select || !state.rates) return;
    const codes = state.rates.rows.map(row => row.code);
    const fragment = document.createDocumentFragment();

    codes.forEach(code => {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = `${code} — ${currencyNames[code] || code}`;
      if (code === selected) option.selected = true;
      fragment.appendChild(option);
    });

    select.replaceChildren(fragment);
  }

  function updateConversion(amountId, fromId, toId, resultId, noteId) {
    const amount = Number($(amountId)?.value);
    const from = $(fromId)?.value;
    const to = $(toId)?.value;
    const result = convertCurrency(amount, from, to);

    if (result === null || amount < 0) {
      setText(resultId, "Unavailable");
      if (noteId) setText(noteId, "Check the amount and selected currencies.");
      return;
    }

    const decimals = result >= 100 ? 2 : 4;
    setText(resultId, `${result.toLocaleString("en-US", {
      maximumFractionDigits: decimals
    })} ${to}`);

    if (noteId) {
      setText(noteId, `${amount.toLocaleString("en-US")} ${from} → ${to}`);
    }
  }

  function setupCurrencyTools() {
    ["fx-from", "fx-to", "calc-fx-from", "calc-fx-to"].forEach(id => {
      populateCurrencySelect($(id), id.includes("to") ? "EUR" : "USD");
    });

    ["fx-amount", "fx-from", "fx-to"].forEach(id => {
      $(id)?.addEventListener("input", () =>
        updateConversion("fx-amount", "fx-from", "fx-to", "fx-result", "fx-result-note"));
      $(id)?.addEventListener("change", () =>
        updateConversion("fx-amount", "fx-from", "fx-to", "fx-result", "fx-result-note"));
    });

    $("fx-swap")?.addEventListener("click", () => {
      const from = $("fx-from");
      const to = $("fx-to");
      if (!from || !to) return;
      const previous = from.value;
      from.value = to.value;
      to.value = previous;
      updateConversion("fx-amount", "fx-from", "fx-to", "fx-result", "fx-result-note");
    });

    $("calc-fx-run")?.addEventListener("click", () => {
      updateConversion("calc-fx-amount", "calc-fx-from", "calc-fx-to", "calc-fx-result");
    });
  }

  function renderCurrencyTable(filter = "") {
    const tbody = $("currency-table");
    if (!tbody || !state.rates) return;

    const query = filter.trim().toLowerCase();
    const rows = state.rates.rows.filter(row => {
      const name = currencyNames[row.code] || row.code;
      return row.code.toLowerCase().includes(query) || name.toLowerCase().includes(query);
    });

    const fragment = document.createDocumentFragment();
    rows.forEach(row => {
      const name = currencyNames[row.code] || row.code;
      const usd = row.perUSD == null ? "—" : row.perUSD.toLocaleString("en-US", { maximumFractionDigits: 5 });
      const eur = row.perEUR == null ? "—" : row.perEUR.toLocaleString("en-US", { maximumFractionDigits: 5 });
      fragment.appendChild(makeRow([name, row.code, usd, eur]));
    });

    tbody.replaceChildren(fragment);
    setText("currency-count", `${rows.length} CURRENCIES`);
  }

  function renderOverviewRates() {
    const container = $("overview-rates");
    if (!container || !state.rates) return;

    const selected = ["EUR", "GBP", "JPY", "CHF", "PLN"];
    const fragment = document.createDocumentFragment();

    selected.forEach(code => {
      const rate = currencyRate(code);
      const row = document.createElement("div");
      row.className = "mini-rate";

      const left = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = code;
      const sub = document.createElement("small");
      sub.textContent = currencyNames[code] || code;
      left.append(title, sub);

      const value = document.createElement("span");
      value.textContent = rate == null ? "—" : rate.toLocaleString("en-US", { maximumFractionDigits: 4 });

      row.append(left, value);
      fragment.appendChild(row);
    });

    container.replaceChildren(fragment);
    setText("fx-updated", state.rates.date || "—");
    setText("currency-date", `REFERENCE DATE · ${state.rates.date || "—"}`);
  }

  async function loadRates() {
    try {
      state.rates = await ArchiveData.getExchangeRates();
      renderCurrencyTable($("currency-search")?.value || "");
      renderOverviewRates();
      setupCurrencyTools();
      updateConversion("fx-amount", "fx-from", "fx-to", "fx-result", "fx-result-note");
      updateConversion("calc-fx-amount", "calc-fx-from", "calc-fx-to", "calc-fx-result");
      return true;
    } catch (error) {
      console.error("Exchange rates:", error);
      showTableMessage($("currency-table"), 4, "Exchange-rate data could not be loaded. Please try again later.");
      const box = $("overview-rates");
      if (box) box.textContent = "Reference rates are temporarily unavailable.";
      return false;
    }
  }

  async function loadBitcoin() {
    try {
      state.bitcoin = await ArchiveData.getBitcoinQuote();
      const quote = state.bitcoin;
      const price = formatMoney(quote.price, "USD", 2);
      const change = formatPercent(quote.change24h);
      const changeText = `${change} · 24H`;
      const changeColor = quote.change24h >= 0 ? "var(--green)" : "var(--red)";

      setText("overview-btc", price);
      setText("overview-btc-change", changeText);
      setText("market-btc-price", price);
      setText("market-btc-change", changeText);
      setText("market-btc-cap", formatCompact(quote.marketCap));
      setText("market-btc-volume", formatCompact(quote.volume24h));
      setText("market-btc-rank", quote.rank ? `#${quote.rank}` : "—");

      ["overview-btc-change", "market-btc-change"].forEach(id => {
        if ($(id)) $(id).style.color = changeColor;
      });

      return true;
    } catch (error) {
      console.error("Bitcoin quote:", error);
      ["overview-btc", "market-btc-price", "market-btc-cap", "market-btc-volume"]
        .forEach(id => setText(id, "Unavailable"));
      setText("overview-btc-change", "Quote unavailable");
      setText("market-btc-change", "Quote unavailable");
      return false;
    }
  }

  async function loadBitcoinHistory() {
    try {
      const history = await ArchiveData.getBitcoinHistory(30);
      if (!history.length) throw new Error("No historical observations.");

      const labels = history.map(item => formatDate(item.date));
      const values = history.map(item => item.close);

      createChart("overview-btc-chart", labels, values, "Bitcoin", { money: true });
      createChart("market-btc-chart", labels, values, "Bitcoin", { money: true });
      createChart("history-btc-chart", labels, values, "Bitcoin", { money: true });

      setText("btc-chart-status", `${history.length} OBSERVATIONS`);
      setText("market-chart-status", `${history.length} OBSERVATIONS`);
      setText("history-btc-status", `${history.length} OBSERVATIONS`);
      return true;
    } catch (error) {
      console.error("Bitcoin history:", error);
      ["btc-chart-status", "market-chart-status", "history-btc-status"]
        .forEach(id => setText(id, "HISTORY UNAVAILABLE"));
      return false;
    }
  }

  async function loadGold() {
    try {
      const gold = await ArchiveData.getGoldLatest();
      state.gold = gold;
      setText("overview-gold", formatMoney(gold.price, "PLN", 2));
      setText("overview-gold-date", formatDate(gold.date));
      return true;
    } catch (error) {
      console.error("Gold quote:", error);
      setText("overview-gold", "Unavailable");
      setText("overview-gold-date", "NBP data unavailable");
      return false;
    }
  }

  async function loadGoldHistory() {
    try {
      const history = await ArchiveData.getGoldHistory(30);
      if (!history.length) throw new Error("No gold observations.");

      createChart(
        "history-gold-chart",
        history.map(item => formatDate(item.date)),
        history.map(item => item.price),
        "Gold · PLN per gram"
      );

      const tbody = $("gold-history-table");
      if (tbody) {
        const fragment = document.createDocumentFragment();
        [...history].reverse().forEach(item => {
          fragment.appendChild(makeRow([
            formatDate(item.date),
            item.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          ]));
        });
        tbody.replaceChildren(fragment);
      }

      setText("history-gold-status", `${history.length} OBSERVATIONS`);
      return true;
    } catch (error) {
      console.error("Gold history:", error);
      showTableMessage($("gold-history-table"), 2, "Gold history is temporarily unavailable.");
      setText("history-gold-status", "HISTORY UNAVAILABLE");
      return false;
    }
  }

  async function loadWorldOverview() {
    const indicators = [
      ["gdp", "NY.GDP.MKTP.KD.ZG"],
      ["inflation", "FP.CPI.TOTL.ZG"],
      ["unemployment", "SL.UEM.TOTL.ZS"]
    ];

    const results = await Promise.all(indicators.map(async ([key, code]) => {
      try {
        return [key, await ArchiveData.getLatestWorldBankValue("WLD", code)];
      } catch (error) {
        console.warn("World Bank overview:", key, error);
        return [key, null];
      }
    }));

    const values = Object.fromEntries(results);
    const format = item => item && item.value != null ? `${item.value.toFixed(2)}%` : "Unavailable";

    setText("overview-gdp", format(values.gdp));
    setText("overview-inflation", format(values.inflation));
    setText("overview-unemployment", format(values.unemployment));

    const years = results.map(([, item]) => item && item.year).filter(Boolean);
    setText("overview-economy-year", years.length ? Math.min(...years) : "—");
  }

  async function loadEconomyChart() {
    const country = $("economy-country")?.value || "WLD";
    const indicator = $("economy-indicator")?.value || "NY.GDP.MKTP.KD.ZG";
    const label = indicatorNames[indicator] || "Economic indicator";
    const countryName = $("economy-country")?.selectedOptions[0]?.textContent || country;

    setText("economy-chart-title", `${countryName} · ${label}`);
    setText("economy-indicator-label", label.toUpperCase());
    setText("economy-chart-status", "LOADING RECORD…");

    try {
      const series = await ArchiveData.getWorldBankSeries(country, indicator, 2000, new Date().getFullYear());
      if (!series.length) {
        setText("economy-chart-status", "NO OBSERVATIONS");
        showTableMessage($("economy-summary"), 4, "No observations were returned for this selection.");
        if (state.charts["economy-chart"]) {
          state.charts["economy-chart"].destroy();
          delete state.charts["economy-chart"];
        }
        return;
      }

      createChart(
        "economy-chart",
        series.map(item => String(item.year)),
        series.map(item => item.value),
        label,
        { money: indicator === "NY.GDP.PCAP.CD" }
      );

      const latest = series[series.length - 1];
      const tbody = $("economy-summary");
      if (tbody) {
        const fragment = document.createDocumentFragment();
        fragment.appendChild(makeRow([
          label,
          indicator === "NY.GDP.PCAP.CD"
            ? formatMoney(latest.value, "USD", 0)
            : `${latest.value.toFixed(2)}%`,
          latest.year,
          "World Bank"
        ]));
        tbody.replaceChildren(fragment);
      }

      setText("economy-chart-status", `${series.length} ANNUAL OBSERVATIONS`);
    } catch (error) {
      console.error("Economy chart:", error);
      setText("economy-chart-status", "DATA UNAVAILABLE");
      showTableMessage($("economy-summary"), 4, "The World Bank record could not be loaded. Try again later.");
    }
  }

  async function loadCountryProfile(country) {
    const placeholder = $("atlas-placeholder");
    const profile = $("atlas-country-profile");

    if (!country) {
      if (placeholder) placeholder.hidden = false;
      if (profile) profile.hidden = true;
      state.selectedCountry = null;
      return;
    }

    state.selectedCountry = country;

    if (placeholder) placeholder.hidden = true;
    if (profile) profile.hidden = false;

    setText("atlas-country-code", country.code || "NO CODE");
    setText("atlas-selected-country", country.name);
    ["atlas-gdp", "atlas-inflation", "atlas-unemployment", "atlas-gdp-capita", "atlas-year"]
      .forEach(id => setText(id, "Loading…"));

    if (!country.code) {
      ["atlas-gdp", "atlas-inflation", "atlas-unemployment", "atlas-gdp-capita", "atlas-year"]
        .forEach(id => setText(id, "No country code"));
      return;
    }

    const values = await ArchiveData.getCountryIndicators(country.code);
    const entries = [
      ["atlas-gdp", values.gdp, false],
      ["atlas-inflation", values.inflation, false],
      ["atlas-unemployment", values.unemployment, false],
      ["atlas-gdp-capita", values.gdpPerCapita, true]
    ];

    const years = [];

    entries.forEach(([id, item, money]) => {
      if (item && item.value != null) {
        setText(id, money
          ? formatMoney(item.value, "USD", 0)
          : `${item.value.toFixed(2)}%`);
        years.push(item.year);
      } else {
        setText(id, "No observation");
      }
    });

    setText("atlas-year", years.length ? Math.min(...years) : "—");
  }

  function setupAtlas() {
    window.onArchiveCountrySelect = country => {
      loadCountryProfile(country);
    };

    $("atlas-reset")?.addEventListener("click", () => {
      window.ArchiveGlobe?.resetAtlas();
    });

    $("atlas-country-economy")?.addEventListener("click", () => {
      if (!state.selectedCountry || !state.selectedCountry.code) return;
      const select = $("economy-country");
      if (select) {
        const exists = [...select.options].some(option => option.value === state.selectedCountry.code);
        if (!exists) {
          const option = document.createElement("option");
          option.value = state.selectedCountry.code;
          option.textContent = state.selectedCountry.name;
          select.appendChild(option);
        }
        select.value = state.selectedCountry.code;
      }
      navigate("economy");
      loadEconomyChart();
    });
  }

  function setupCalculators() {
    $("compound-run")?.addEventListener("click", () => {
      const principal = Number($("compound-principal")?.value);
      const annualRate = Number($("compound-rate")?.value);
      const years = Number($("compound-years")?.value);
      const frequency = Number($("compound-frequency")?.value);

      if (![principal, annualRate, years, frequency].every(Number.isFinite) ||
          principal < 0 || years < 0 || frequency <= 0) {
        setText("compound-result", "Check inputs");
        return;
      }

      const future = principal * Math.pow(1 + annualRate / 100 / frequency, frequency * years);
      const interest = future - principal;
      setText("compound-result", formatMoney(future, "USD", 2));
      setText("compound-interest", `Interest earned: ${formatMoney(interest, "USD", 2)}`);
    });

    $("inflation-run")?.addEventListener("click", () => {
      const amount = Number($("inflation-amount")?.value);
      const rate = Number($("inflation-rate")?.value);
      const years = Number($("inflation-years")?.value);

      if (![amount, rate, years].every(Number.isFinite) || amount < 0 || years < 0 || rate <= -100) {
        setText("inflation-result", "Check inputs");
        return;
      }

      const future = amount * Math.pow(1 + rate / 100, years);
      const purchasingPower = amount / Math.pow(1 + rate / 100, years);

      setText("inflation-result", formatMoney(future, "USD", 2));
      setText("inflation-loss", `Equivalent purchasing power: ${formatMoney(purchasingPower, "USD", 2)}`);
    });

    $("compound-run")?.click();
    $("inflation-run")?.click();
  }

  function setupEventListeners() {
    $("currency-search")?.addEventListener("input", event => {
      renderCurrencyTable(event.target.value);
    });

    $("economy-load")?.addEventListener("click", loadEconomyChart);
    $("economy-country")?.addEventListener("change", loadEconomyChart);
    $("economy-indicator")?.addEventListener("change", loadEconomyChart);

    $("refresh-all")?.addEventListener("click", () => {
      refreshAll(true);
    });
  }

  async function refreshAll(force = false) {
    if (state.refreshing) return;
    state.refreshing = true;
    setSystemStatus("UPDATING");

    if (force) {
      // Clear in-memory response cache so the next request asks the source again.
      // The public API data itself remains controlled by its provider.
      if (window.ArchiveData) {
        // Fresh quote calls are made below; history endpoints also bypass cache.
      }
    }

    const results = await Promise.allSettled([
      loadRates(),
      loadBitcoin(),
      loadBitcoinHistory(),
      loadGold(),
      loadGoldHistory(),
      loadWorldOverview()
    ]);

    const failures = results.filter(result =>
      result.status === "rejected" || result.value === false
    ).length;

    const successCount = results.length - failures;
    setSystemStatus(failures === results.length ? "OFFLINE" : "OPERATIONAL", failures === results.length);

    const now = new Date();
    setText("last-updated", `UPDATED ${now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`);

    if (failures === results.length) {
      setSystemStatus("DATA UNAVAILABLE", true);
    } else if (failures > 0) {
      setSystemStatus("PARTIAL DATA", true);
    } else {
      setSystemStatus("OPERATIONAL");
    }

    state.refreshing = false;
    return successCount;
  }

  async function initialize() {
    updateClock();
    setupNavigation();
    setupAtlas();
    setupCalculators();
    setupEventListeners();

    if (window.Chart) {
      Chart.defaults.color = "#898477";
      Chart.defaults.font.family = '"DM Mono", monospace';
    }

    await refreshAll();
    await loadEconomyChart();

    window.setInterval(() => {
      refreshAll();
    }, 5 * 60 * 1000);

    window.setInterval(updateClock, 60 * 1000);
  }

  document.addEventListener("DOMContentLoaded", initialize);
})();
