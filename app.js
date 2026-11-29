// js/app.js

import {
  CONFIG,
  formatNumber,
  formatMoney,
  safeText,
  safeExternalURL
} from "./config.js";

import {
  store,
  loadCurrencies,
  loadBitcoin,
  loadBitcoinHistory,
  loadGold,
  loadGoldHistory,
  loadCountryEconomy,
  loadExchanges,
  loadInitialData,
  convertCurrency
} from "./data.js";

import {
  drawLineChart,
  renderBitcoinCharts,
  renderGoldCharts,
  renderCurrencySparks,
  renderHistoryCharts
} from "./charts.js";

import {
  initHeroGlobe,
  initAtlasGlobe
} from "./globe.js";

import { initCalculators } from "./calculators.js";

const $ = id => document.getElementById(id);

let currentPage = "overview";
let currentEconomyCountry = "USA";
let activeBitcoinRange = 30;

const countryLabels = {
  inflation: "Inflation · annual %",
  gdpGrowth: "GDP growth · annual %",
  unemployment: "Unemployment · %",
  gdpPerCapita: "GDP per capita · USD"
};

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value ?? "—";
}

function setStatus(message, status = "normal") {
  setText("connection-label", message);

  const dot = $("connection-dot");
  if (dot) {
    dot.classList.toggle("connected", status === "connected");
    dot.classList.toggle("error", status === "error");
  }

  setText("last-updated", new Date().toLocaleTimeString());
}

function showError(message) {
  console.error("[The Monetary Archive]", message);
}

function showPage(name) {
  const page = $(`page-${name}`);
  if (!page) return;

  document.querySelectorAll(".page").forEach(section => {
    section.classList.remove("active");
  });

  document.querySelectorAll(".nav-link").forEach(button => {
    button.classList.toggle("active", button.dataset.page === name);
  });

  page.classList.add("active");
  currentPage = name;

  if (name === "atlas") {
    initAtlasGlobe();
  }

  if (name === "history") {
    renderHistoryCharts();
  }

  window.dispatchEvent(new CustomEvent("archive-page-changed", {
    detail: { page: name }
  }));
}

function initNavigation() {
  document.querySelectorAll(".nav-link").forEach(button => {
    button.addEventListener("click", () => {
      showPage(button.dataset.page);
    });
  });

  document.querySelectorAll("[data-navigate]").forEach(button => {
    button.addEventListener("click", () => {
      showPage(button.dataset.navigate);
    });
  });
}

// DATE
function updateDate() {
  const now = new Date();

  setText("current-date", now.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).toUpperCase());
}

// CURRENCIES
function populateCurrencySelects() {
  const codes = Object.keys(store.currencies).sort();

  ["convert-from", "convert-to"].forEach((id, index) => {
    const select = $(id);
    if (!select) return;

    const previous = select.value;
    select.innerHTML = "";

    codes.forEach(code => {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = `${code} · ${store.currencies[code]}`;
      select.appendChild(option);
    });

    const preferred = index === 0 ? "EUR" : "USD";
    select.value = codes.includes(previous)
      ? previous
      : preferred;
  });
}

function renderCurrencyTable() {
  const body = $("currency-table");
  if (!body) return;

  body.innerHTML = "";

  const codes = Object.keys(store.currencies).sort();

  codes.forEach(code => {
    const usdRate = store.rates[code];
    const eurRate = store.rates.EUR
      ? usdRate / store.rates.EUR
      : null;

    const row = document.createElement("tr");
    row.dataset.search =
      `${code} ${store.currencies[code]}`.toLowerCase();

    const codeCell = document.createElement("td");
    const nameCell = document.createElement("td");
    const usdCell = document.createElement("td");
    const eurCell = document.createElement("td");

    codeCell.textContent = code;
    nameCell.textContent = store.currencies[code];
    usdCell.textContent = formatNumber(usdRate, 4);
    eurCell.textContent = formatNumber(eurRate, 4);

    row.append(codeCell, nameCell, usdCell, eurCell);
    body.appendChild(row);
  });

  setText("rates-date", `Published: ${store.ratesDate || "—"}`);
}

function updateConverter() {
  try {
    const amount = Number($("convert-amount")?.value);
    const from = $("convert-from")?.value;
    const to = $("convert-to")?.value;

    const result = convertCurrency(amount, from, to);
    setText("convert-result", `${formatNumber(result, 2)} ${to}`);
    setText("converter-source", `Reference rates dated ${store.ratesDate}`);
  } catch (error) {
    setText("convert-result", "Unavailable");
    setText("converter-source", error.message);
  }
}

function initConverter() {
  $("convert-button")?.addEventListener("click", updateConverter);
  $("convert-amount")?.addEventListener("input", updateConverter);
  $("convert-from")?.addEventListener("change", updateConverter);
  $("convert-to")?.addEventListener("change", updateConverter);
}

function initCurrencySearch() {
  $("currency-search")?.addEventListener("input", event => {
    const query = event.target.value.toLowerCase();

    document.querySelectorAll("#currency-table tr").forEach(row => {
      row.hidden = !row.dataset.search?.includes(query);
    });
  });
}

// DISPLAY CURRENCY
function updateGoldDisplay() {
  if (!store.gold || !store.rates.PLN) return;

  const currency = $("display-currency")?.value || "USD";
  const targetRate = currency === "USD" ? 1 : store.rates[currency];

  if (!Number.isFinite(targetRate)) return;

  // NBP price is PLN per gram. Frankfurter rates are units per USD.
  const converted = store.gold.price / store.rates.PLN * targetRate;

  setText("hero-gold", `${formatNumber(converted)} ${currency}/g`);
  setText("gold-value", `${formatNumber(converted)} ${currency}/g`);
  setText("gold-date", `NBP publication: ${store.gold.date} · converted from PLN`);
}

function initDisplayCurrency() {
  $("display-currency")?.addEventListener("change", updateGoldDisplay);
}

// BITCOIN
function renderBitcoin() {
  const btc = store.bitcoin;
  if (!btc) return;

  const change = btc.change24h;
  const changeText = Number.isFinite(change)
    ? `${change >= 0 ? "+" : ""}${formatNumber(change)}%`
    : "Unavailable";

  setText("ticker-btc", formatMoney(btc.price));
  setText("hero-btc", formatMoney(btc.price));
  setText("overview-btc", formatMoney(btc.price));
  setText("bitcoin-value", formatMoney(btc.price));
  setText("market-btc-price", formatMoney(btc.price));
  setText("market-btc-change", changeText);
  setText("market-btc-cap", formatMoney(btc.marketCap));
  setText("market-btc-volume", formatMoney(btc.volume24h));
  setText("market-btc-updated", btc.updated || "—");
  setText("bitcoin-date", `Provider update: ${btc.updated || "—"}`);

  const changeElement = $("hero-btc-change");
  if (changeElement) {
    changeElement.textContent = changeText;
    changeElement.classList.toggle("positive", change >= 0);
    changeElement.classList.toggle("negative", change < 0);
  }
}

function renderBitcoinRange() {
  if (!store.bitcoinHistory.length) return;

  const history = store.bitcoinHistory.slice(-activeBitcoinRange);

  drawLineChart(
    "overview-chart",
    history.map(item => item.date),
    history.map(item => item.price),
    "Bitcoin · USD"
  );
}

function initBitcoinRangeButtons() {
  document.querySelectorAll("[data-range]").forEach(button => {
    button.addEventListener("click", () => {
      activeBitcoinRange = Number(button.dataset.range);

      document.querySelectorAll("[data-range]").forEach(item => {
        item.classList.toggle("selected", item === button);
      });

      renderBitcoinRange();
    });
  });
}

// GOLD
function renderGold() {
  if (!store.gold) return;

  setText("ticker-gold", `${formatNumber(store.gold.price)} PLN/g`);
  setText("hero-gold-change", `NBP · ${store.gold.date}`);
  updateGoldDisplay();
}

// ECONOMY
function formatEconomyValue(key, observation) {
  if (!observation) return "Unavailable";

  if (key === "gdpPerCapita") {
    return formatMoney(observation.value);
  }

  return `${formatNumber(observation.value)}%`;
}

function renderEconomyCards(data) {
  const container = $("economy-cards");
  if (!container) return;

  container.innerHTML = "";

  Object.entries(countryLabels).forEach(([key, label]) => {
    const card = document.createElement("div");
    card.className = "stat-card";

    const title = document.createElement("span");
    title.textContent = label;

    const value = document.createElement("strong");
    value.textContent = formatEconomyValue(key, data[key]);

    const year = document.createElement("small");
    year.textContent = data[key]
      ? `Observation year: ${data[key].year}`
      : "No observation available";

    card.append(title, value, year);
    container.appendChild(card);
  });
}

async function updateEconomy(countryCode) {
  currentEconomyCountry = countryCode;

  setText("economy-source", "Loading World Bank observations…");

  try {
    const data = await loadCountryEconomy(countryCode);

    renderEconomyCards(data);

    setText("overview-inflation", formatEconomyValue("inflation", data.inflation));
    setText("overview-gdp", formatEconomyValue("gdpGrowth", data.gdpGrowth));
    setText("overview-unemployment", formatEconomyValue("unemployment", data.unemployment));
    setText("overview-gdppc", formatEconomyValue("gdpPerCapita", data.gdpPerCapita));

    const years = Object.values(data)
      .filter(Boolean)
      .map(item => item.year);

    const uniqueYears = [...new Set(years)].sort().reverse();

    setText(
      "overview-economy-year",
      uniqueYears.length
        ? `World Bank · observations: ${uniqueYears.join(", ")}`
        : "World Bank · no published observations returned"
    );

    setText("economy-source", `World Bank Open Data · ${countryCode}`);
  } catch (error) {
    setText("economy-source", `Could not load data: ${error.message}`);
    showError(error);
  }
}

function initEconomySelector() {
  $("economy-country")?.addEventListener("change", event => {
    updateEconomy(event.target.value);
  });
}

// EXCHANGES
function renderExchanges() {
  const body = $("exchange-table");
  if (!body) return;

  const query = ($("exchange-search")?.value || "").toLowerCase();

  const exchanges = store.exchanges.filter(exchange =>
    (exchange.name || "").toLowerCase().includes(query)
  ).slice(0, 100);

  body.innerHTML = "";

  if (!exchanges.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 3;
    cell.textContent = "No matching exchange records.";
    row.appendChild(cell);
    body.appendChild(row);
    return;
  }

  exchanges.forEach(exchange => {
    const row = document.createElement("tr");

    const name = document.createElement("td");
    name.textContent = exchange.name || "Unknown";

    const websiteCell = document.createElement("td");
    const url = safeExternalURL(exchange.website);

    if (url) {
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Visit website ↗";
      websiteCell.appendChild(link);
    } else {
      websiteCell.textContent = "Not listed";
    }

    const volume = document.createElement("td");
    volume.textContent = Number.isFinite(Number(exchange.adjusted_volume_24h_usd))
      ? formatMoney(exchange.adjusted_volume_24h_usd)
      : "—";

    row.append(name, websiteCell, volume);
    body.appendChild(row);
  });
}

function initExchangeSearch() {
  $("exchange-search")?.addEventListener("input", renderExchanges);
}

// SEARCH
function initSearch() {
  $("search-button")?.addEventListener("click", () => {
    const query = prompt("Search sections: currencies, Bitcoin, economy, history, exchanges, atlas");
    if (!query) return;

    const text = query.toLowerCase();

    const destinations = [
      { terms: ["currency", "currencies", "валют"], page: "currencies" },
      { terms: ["bitcoin", "btc", "market", "рынок"], page: "markets" },
      { terms: ["economy", "эконом", "gdp"], page: "economy" },
      { terms: ["history", "gold", "золото", "истори"], page: "history" },
      { terms: ["exchange", "бирж"], page: "exchanges" },
      { terms: ["atlas", "globe", "глобус", "страна"], page: "atlas" }
    ];

    const match = destinations.find(item =>
      item.terms.some(term => text.includes(term))
    );

    if (match) {
      showPage(match.page);
    } else {
      alert("No matching section was found.");
    }
  });
}

// SETTINGS
function initSettings() {
  $("settings-button")?.addEventListener("click", () => {
    const picker = $("display-currency");
    if (picker) {
      picker.focus();
      picker.click();
    }
  });
}

// SOURCE REFRESH
async function refreshBitcoin() {
  try {
    await loadBitcoin();
    renderBitcoin();
  } catch (error) {
    showError(`Bitcoin refresh failed: ${error.message}`);
  }
}

async function refreshCurrencies() {
  try {
    await loadCurrencies();
    populateCurrencySelects();
    renderCurrencyTable();
    updateConverter();
    renderCurrencySparks();
    updateGoldDisplay();
    updateTickerCurrencies();
  } catch (error) {
    showError(`Currency refresh failed: ${error.message}`);
  }
}

async function refreshGold() {
  try {
    await loadGold();
    renderGold();
  } catch (error) {
    showError(`Gold refresh failed: ${error.message}`);
  }
}

function updateTickerCurrencies() {
  if (store.rates.EUR) {
    setText("ticker-eur", formatNumber(1 / store.rates.EUR, 4));
    setText("hero-eur", formatNumber(1 / store.rates.EUR, 4));
  }

  if (store.rates.GBP) {
    setText("ticker-gbp", formatNumber(1 / store.rates.GBP, 4));
    setText("hero-gbp", formatNumber(1 / store.rates.GBP, 4));
  }
}

// STARTUP
async function startApplication() {
  updateDate();
  initNavigation();
  initConverter();
  initCurrencySearch();
  initDisplayCurrency();
  initBitcoinRangeButtons();
  initEconomySelector();
  initExchangeSearch();
  initSearch();
  initSettings();
  initCalculators();

  initHeroGlobe();

  setStatus("LOADING DATA", "normal");

  const results = await loadInitialData();

  if (store.rates && Object.keys(store.rates).length) {
    populateCurrencySelects();
    renderCurrencyTable();
    updateConverter();
    updateTickerCurrencies();
    renderCurrencySparks();
  }

  if (store.bitcoin) {
    renderBitcoin();
  }

  if (store.bitcoinHistory.length) {
    renderBitcoinCharts();
    renderBitcoinRange();
  }

  if (store.gold) {
    renderGold();
  }

  if (store.goldHistory.length) {
    renderGoldCharts();
  }

  if (store.exchanges.length) {
    renderExchanges();
  }

  const economyResult = results.find(item => item.name === "economy");
  if (economyResult?.ok) {
    const economy = await loadCountryEconomy("USA");
    renderEconomyCards(economy);
    setText("overview-inflation", formatEconomyValue("inflation", economy.inflation));
    setText("overview-gdp", formatEconomyValue("gdpGrowth", economy.gdpGrowth));
    setText("overview-unemployment", formatEconomyValue("unemployment", economy.unemployment));
    setText("overview-gdppc", formatEconomyValue("gdpPerCapita", economy.gdpPerCapita));
  }

  updateGoldDisplay();

  const failures = results.filter(result => !result.ok);

  if (failures.length === results.length) {
    setStatus("DATA SOURCES UNAVAILABLE", "error");
  } else if (failures.length) {
    setStatus(`${results.length - failures.length} SOURCES CONNECTED`, "error");
  } else {
    setStatus("DATA SOURCES CONNECTED", "connected");
  }

  console.info("The Monetary Archive initialized.", results);
}

// Refresh only when the previous request has finished.
function scheduleRefresh(task, interval) {
  let running = false;

  setInterval(async () => {
    if (running) return;

    running = true;
    try {
      await task();
    } finally {
      running = false;
    }
  }, interval);
}

function initRefreshSchedule() {
  scheduleRefresh(refreshBitcoin, CONFIG.refresh.bitcoin);
  scheduleRefresh(refreshCurrencies, CONFIG.refresh.currencies);
  scheduleRefresh(refreshGold, CONFIG.refresh.gold);
}

startApplication()
  .then(initRefreshSchedule)
  .catch(error => {
    setStatus("APPLICATION ERROR", "error");
    showError(error);
  });
