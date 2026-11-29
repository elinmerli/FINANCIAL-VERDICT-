
"use strict";

(() => {
  const D = window.ArchiveData;

  if (!D) {
    console.error("THE MONETARY ARCHIVE: data.js was not loaded.");
    return;
  }

  const $ = id => document.getElementById(id);

  const state = {
    rates: {},
    currencies: {},
    btc: null,
    btcHistory: [],
    gold: null,
    goldHistory: [],
    exchanges: [],
    displayCurrency: "USD",
    charts: {},
    refreshTimer: null
  };

  const selectedCurrencies = ["EUR", "GBP", "PLN", "CHF", "JPY", "CAD", "AUD"];

  function text(id, value) {
    const element = $(id);
    if (element) element.textContent = value == null ? "—" : String(value);
  }

  function number(value) {
    const result = Number(value);
    return Number.isFinite(result) ? result : null;
  }

  function fmt(value, digits = 2) {
    const n = number(value);
    if (n === null) return "—";

    return n.toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function money(value, currency = "USD") {
    const n = number(value);
    if (n === null) return "—";

    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits: currency === "JPY" ? 0 : 2
      }).format(n);
    } catch {
      return `${fmt(n)} ${currency}`;
    }
  }

  function compactMoney(value) {
    const n = number(value);
    if (n === null) return "—";

    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 2
    }).format(n);
  }

  function toast(message) {
    const element = $("toast");
    if (!element) return;

    element.textContent = message;
    element.classList.add("visible");

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
      element.classList.remove("visible");
    }, 3500);
  }

  function sourceStatus(name, success, error = "") {
    const dot = $("connection-dot");
    const label = $("connection-label");
    const time = $("connection-time");

    if (!sourceStatus.items) sourceStatus.items = {};
    sourceStatus.items[name] = { success, error };

    const items = Object.values(sourceStatus.items);
    const online = items.filter(item => item.success).length;
    const total = items.length;

    if (dot) {
      dot.classList.toggle("online", online > 0);
      dot.classList.toggle("offline", online === 0);
    }

    if (label) {
      label.textContent = online === total
        ? "DATA SOURCES CONNECTED"
        : online > 0
          ? `${online} / ${total} SOURCES AVAILABLE`
          : "DATA SOURCES UNAVAILABLE";
    }

    if (time) {
      time.textContent = `Last check: ${new Date().toLocaleTimeString()}`;
    }

    if (!success) console.warn(`${name}: ${error}`);
  }

  async function safely(name, action) {
    try {
      const result = await action();
      sourceStatus(name, true);
      return result;
    } catch (error) {
      sourceStatus(name, false, error.message);
      console.error(`${name}:`, error);
      return null;
    }
  }

  /* NAVIGATION */

  function switchPage(pageName) {
    const page = $(`page-${pageName}`);

    if (!page) {
      toast("This section could not be found.");
      return;
    }

    document.querySelectorAll(".page").forEach(item => {
      item.classList.toggle("active", item === page);
    });

    document.querySelectorAll(".nav-button").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.page === pageName
      );
    });

    if (pageName === "atlas") {
      requestAnimationFrame(() => window.ArchiveGlobe?.initAtlas());
    }

    if (pageName === "history") {
      drawHistoryCharts();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function initNavigation() {
    document.querySelectorAll(".nav-button[data-page]").forEach(button => {
      button.addEventListener("click", () => {
        switchPage(button.dataset.page);
      });
    });

    document.querySelectorAll("[data-go]").forEach(button => {
      button.addEventListener("click", () => {
        switchPage(button.dataset.go);
      });
    });

    document.querySelector(".brand")?.addEventListener("click", event => {
      event.preventDefault();
      switchPage("overview");
    });
  }

  /* CHARTS */

  function drawChart(id, labels, values, label, color = "#c59b5e") {
    const canvas = $(id);
    if (!canvas || typeof Chart === "undefined") return;

    if (state.charts[id]) {
      state.charts[id].destroy();
    }

    const ctx = canvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 0, 220);
    gradient.addColorStop(0, "rgba(197,155,94,.25)");
    gradient.addColorStop(1, "rgba(197,155,94,0)");

    state.charts[id] = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [{
          label,
          data: values,
          borderColor: color,
          backgroundColor: gradient,
          borderWidth: 1.8,
          fill: true,
          tension: .3,
          pointRadius: 0,
          pointHoverRadius: 4,
          spanGaps: true
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { intersect: false, mode: "index" },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#15150f",
            borderColor: "#a9844c",
            borderWidth: 1,
            titleColor: "#d8b77d",
            bodyColor: "#e7dfd0",
            displayColors: false
          }
        },
        scales: {
          x: {
            grid: { color: "rgba(178,138,80,.08)" },
            ticks: { color: "#928875", maxTicksLimit: 7, maxRotation: 0 },
            border: { color: "rgba(178,138,80,.2)" }
          },
          y: {
            grid: { color: "rgba(178,138,80,.08)" },
            ticks: { color: "#928875", maxTicksLimit: 5 },
            border: { color: "rgba(178,138,80,.2)" }
          }
        }
      }
    });
  }

  function drawBitcoinChart(id, history) {
    if (!history?.length) return;

    drawChart(
      id,
      history.map(item => item.date.slice(0, 10)),
      history.map(item => item.price),
      "Bitcoin · USD"
    );
  }

  function drawHistoryCharts() {
    drawBitcoinChart("history-btc-chart", state.btcHistory);

    if (state.goldHistory.length) {
      drawChart(
        "history-gold-chart",
        state.goldHistory.map(item => item.date),
        state.goldHistory.map(item => item.price),
        "Gold · PLN per gram"
      );
    }
  }

  function drawOverviewRange(days) {
    if (!state.btcHistory.length) {
      toast("Bitcoin history is not available yet.");
      return;
    }

    const count = Number(days);
    const history = state.btcHistory.slice(-count);

    document.querySelectorAll("[data-range]").forEach(button => {
      button.classList.toggle(
        "selected",
        Number(button.dataset.range) === count
      );
    });

    drawBitcoinChart("overview-chart", history);
  }

  function initChartButtons() {
    document.querySelectorAll("[data-range]").forEach(button => {
      button.addEventListener("click", () => {
        drawOverviewRange(button.dataset.range);
      });
    });
  }

  /* CURRENCIES */

  function fillCurrencySelect(id, preferred) {
    const select = $(id);
    if (!select) return;

    const codes = Object.keys(state.currencies).sort();
    select.replaceChildren();

    codes.forEach(code => {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = `${code} — ${state.currencies[code]}`;
      select.appendChild(option);
    });

    if (codes.includes(preferred)) select.value = preferred;
  }

  function fillCurrencySelectors() {
    fillCurrencySelect("convert-from", "EUR");
    fillCurrencySelect("convert-to", "USD");
    fillCurrencySelect("calc-from", "EUR");
    fillCurrencySelect("calc-to", "USD");
  }

  function renderCurrencyRows(targetId, codes, includeEuro) {
    const body = $(targetId);
    if (!body) return;

    body.replaceChildren();

    codes.forEach(code => {
      const name = state.currencies[code];
      const usdRate = state.rates[code];

      if (!name || !Number.isFinite(usdRate)) return;

      const row = document.createElement("tr");

      const values = [
        code,
        name,
        fmt(usdRate, 4)
      ];

      if (includeEuro) {
        const euro = state.rates.EUR;
        values.push(
          Number.isFinite(euro) ? fmt(usdRate / euro, 4) : "—"
        );
      }

      values.forEach(value => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      row.dataset.search = `${code} ${name}`.toLowerCase();
      body.appendChild(row);
    });

    if (!body.children.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = includeEuro ? 4 : 3;
      cell.textContent = "No currency observations are available.";
      row.appendChild(cell);
      body.appendChild(row);
    }
  }

  async function loadCurrencies() {
    const [currencies, rates] = await Promise.all([
      D.getCurrencies(),
      D.getRates("USD")
    ]);

    state.currencies = currencies;
    state.rates = rates.rates;

    fillCurrencySelectors();

    text("rates-date", `REFERENCE DATE: ${rates.date}`);

    renderCurrencyRows(
      "currency-table",
      Object.keys(currencies).sort(),
      true
    );

    renderCurrencyRows(
      "overview-currency-table",
      selectedCurrencies,
      false
    );

    updateTicker();
    updateConverter();
    updateDisplayValues();
  }

  function updateTicker() {
    const r = state.rates;

    text("ticker-eur", r.EUR ? fmt(1 / r.EUR, 4) : "—");
    text("ticker-gbp", r.GBP ? fmt(1 / r.GBP, 4) : "—");
    text("ticker-pln", r.PLN ? fmt(r.PLN, 4) : "—");

    text("hero-eur", r.EUR ? fmt(1 / r.EUR, 4) : "—");
    text("hero-gbp", r.GBP ? fmt(1 / r.GBP, 4) : "—");
  }

  function updateConverter() {
    const amount = $("convert-amount");
    const from = $("convert-from");
    const to = $("convert-to");
    const result = $("convert-result");

    if (!amount || !from || !to || !result) return;

    try {
      if (!Object.keys(state.rates).length) {
        result.textContent = "Rates unavailable";
        return;
      }

      const converted = D.convert(
        amount.value,
        from.value,
        to.value,
        state.rates
      );

      result.textContent = `${fmt(converted, 2)} ${to.value}`;
    } catch (error) {
      result.textContent = error.message;
    }
  }

  function swapCurrencies() {
    const from = $("convert-from");
    const to = $("convert-to");
    if (!from || !to) return;

    const old = from.value;
    from.value = to.value;
    to.value = old;
    updateConverter();
  }

  function setDisplayCurrency(code) {
    if (!state.rates[code]) {
      toast("No reference rate for this currency.");
      return;
    }

    state.displayCurrency = code;

    if ($("display-currency")) $("display-currency").value = code;
    if ($("settings-currency")) $("settings-currency").value = code;

    updateDisplayValues();
    toast(`Display currency: ${code}`);
  }

  function updateDisplayValues() {
    const code = state.displayCurrency;
    const selectedRate = state.rates[code];
    const plnRate = state.rates.PLN;

    if (state.btc && selectedRate) {
      const converted = state.btc.price * selectedRate;
      text("hero-btc", money(converted, code));
    }

    if (state.gold && selectedRate && plnRate) {
      const converted =
        state.gold.pricePLNPerGram * selectedRate / plnRate;

      text("hero-gold", `${fmt(converted, 2)} ${code}/g`);
      text("gold-price", fmt(converted, 2));
      text("gold-unit", `${code} / gram`);
    }
  }

  function initCurrencyControls() {
    ["convert-amount", "convert-from", "convert-to"].forEach(id => {
      $(id)?.addEventListener("input", updateConverter);
      $(id)?.addEventListener("change", updateConverter);
    });

    $("convert-button")?.addEventListener("click", updateConverter);
    $("swap-currencies")?.addEventListener("click", swapCurrencies);

    $("display-currency")?.addEventListener("change", event => {
      setDisplayCurrency(event.target.value);
    });

    $("currency-search")?.addEventListener("input", event => {
      const query = event.target.value.toLowerCase().trim();

      document.querySelectorAll("#currency-table tr").forEach(row => {
        row.hidden = !row.dataset.search?.includes(query);
      });
    });

    $("calc-currency-button")?.addEventListener("click", () => {
      try {
        const result = D.convert(
          $("calc-amount").value,
          $("calc-from").value,
          $("calc-to").value,
          state.rates
        );

        text("calc-currency-result", `${fmt(result, 2)} ${$("calc-to").value}`);
      } catch (error) {
        text("calc-currency-result", error.message);
      }
    });
  }

  /* BITCOIN */

  async function loadBitcoin() {
    const quote = await D.getBitcoin();
    state.btc = quote;

    const change = quote.change24h;
    const changeText = change === null
      ? "Unavailable"
      : `${change > 0 ? "+" : ""}${fmt(change, 2)}%`;

    text("ticker-btc", money(quote.price, "USD"));
    text("ticker-btc-change", changeText);
    text("overview-btc", money(quote.price, "USD"));
    text("bitcoin-price", money(quote.price, "USD"));
    text("market-btc-price", money(quote.price, "USD"));

    text("overview-change", changeText);
    text("bitcoin-change", changeText);
    text("market-btc-change", changeText);
    text("hero-btc-change", changeText);

    text("market-btc-cap", compactMoney(quote.marketCap));
    text("market-btc-volume", compactMoney(quote.volume24h));
    text("market-btc-updated", quote.updated || "Not supplied");
    text("bitcoin-source", `CoinPaprika · ${quote.updated || "time unavailable"}`);

    ["ticker-btc-change", "overview-change", "bitcoin-change",
      "market-btc-change", "hero-btc-change"].forEach(id => {
      const element = $(id);
      if (!element || change === null) return;
      element.classList.toggle("positive", change >= 0);
      element.classList.toggle("negative", change < 0);
    });

    updateDisplayValues();

    const history = await D.getBitcoinHistory(365);
    state.btcHistory = history;

    drawBitcoinChart("overview-chart", history.slice(-30));
    drawBitcoinChart("bitcoin-chart", history);
    drawBitcoinChart("market-chart", history);
    drawHistoryCharts();
  }

  /* GOLD */

  async function loadGold() {
    const [latest, history] = await Promise.all([
      D.getGoldLatest(),
      D.getGoldHistory(90)
    ]);

    state.gold = latest;
    state.goldHistory = history;

    text("ticker-gold", `${fmt(latest.pricePLNPerGram, 2)} PLN/g`);
    text("gold-source", `NBP · publication date: ${latest.date}`);

    if (history.length > 1) {
      const previous = history[history.length - 2].price;
      const change = previous
        ? (latest.pricePLNPerGram - previous) / previous * 100
        : null;

      const changeText = change === null
        ? "—"
        : `${change > 0 ? "+" : ""}${fmt(change, 2)}%`;

      text("ticker-gold-change", changeText);
      text("hero-gold-change", changeText);

      ["ticker-gold-change", "hero-gold-change"].forEach(id => {
        const element = $(id);
        if (!element || change === null) return;
        element.classList.toggle("positive", change >= 0);
        element.classList.toggle("negative", change < 0);
      });
    }

    if (history.length) {
      drawChart(
        "history-gold-chart",
        history.map(item => item.date),
        history.map(item => item.price),
        "Gold · PLN per gram"
      );
    }

    updateDisplayValues();
    drawHistoryCharts();
  }

  /* ECONOMY */

  function indicatorValue(item) {
    if (!item || item.value === null) return "Unavailable";
    if (item.unit === "USD") return money(item.value, "USD");
    return `${fmt(item.value, 2)}%`;
  }

  function renderEconomy(result, countryName) {
    const values = result.indicators;

    text("econ-inflation", indicatorValue(values.inflation));
    text("econ-inflation-year", values.inflation.year ? `YEAR ${values.inflation.year}` : "NO OBSERVATION");

    text("econ-gdp", indicatorValue(values.gdp));
    text("econ-gdp-year", values.gdp.year ? `YEAR ${values.gdp.year}` : "NO OBSERVATION");

    text("econ-unemployment", indicatorValue(values.unemployment));
    text("econ-unemployment-year", values.unemployment.year ? `YEAR ${values.unemployment.year}` : "NO OBSERVATION");

    text("econ-gdppc", indicatorValue(values.gdppc));
    text("econ-gdppc-year", values.gdppc.year ? `YEAR ${values.gdppc.year}` : "NO OBSERVATION");

    text("economy-source", `WORLD BANK OPEN DATA · ${countryName || result.country}`);

    if (result.country === "USA") {
      text("overview-inflation", indicatorValue(values.inflation));
      text("overview-gdp", indicatorValue(values.gdp));
      text("overview-unemployment", indicatorValue(values.unemployment));
      text("overview-gdppc", indicatorValue(values.gdppc));
      text("overview-country", "UNITED STATES");

      const years = Object.values(values)
        .map(item => item.year)
        .filter(Boolean);

      text(
        "overview-economy-source",
        years.length
          ? `WORLD BANK · OBSERVATION YEARS: ${[...new Set(years)].join(", ")}`
          : "WORLD BANK · NO OBSERVATIONS"
      );
    }
  }

  async function loadEconomy(country, countryName) {
    const result = await D.getCountryEconomy(country);
    renderEconomy(result, countryName);
    return result;
  }

  async function loadAtlasCountry(code, name) {
    const profile = $("atlas-country-profile");
    if (profile) profile.textContent = "Loading economic observations…";

    try {
      const result = await D.getCountryEconomy(code);
      const grid = document.createElement("div");
      grid.className = "stat-grid";

      Object.values(result.indicators).forEach(item => {
        const card = document.createElement("div");
        card.className = "stat-card";

        const label = document.createElement("span");
        label.textContent = item.label;

        const value = document.createElement("strong");
        value.textContent = indicatorValue(item);

        const year = document.createElement("small");
        year.textContent = item.year ? `Observation year: ${item.year}` : "No observation";

        card.append(label, value, year);
        grid.appendChild(card);
      });

      const source = document.createElement("p");
      source.className = "source-line";
      source.textContent = "Source: World Bank Open Data";

      if (profile) {
        profile.replaceChildren(grid, source);
      }
    } catch (error) {
      if (profile) profile.textContent = `Economic data unavailable: ${error.message}`;
    }
  }

  function initEconomy() {
    $("economy-country")?.addEventListener("change", event => {
      const option = event.target.selectedOptions[0];
      loadEconomy(event.target.value, option?.textContent)
        .catch(error => toast(`Economy data unavailable: ${error.message}`));
    });
  }

  /* EXCHANGES */

  function safeLink(value) {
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
    const rows = state.exchanges.filter(item =>
      item.name.toLowerCase().includes(query)
    );

    body.replaceChildren();

    if (!rows.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 3;
      cell.textContent = "No matching exchanges found.";
      row.appendChild(cell);
      body.appendChild(row);
      return;
    }

    rows.slice(0, 150).forEach(item => {
      const row = document.createElement("tr");
      const name = document.createElement("td");
      const website = document.createElement("td");
      const volume = document.createElement("td");

      name.textContent = item.name;

      const link = safeLink(item.website);
      if (link) {
        const anchor = document.createElement("a");
        anchor.href = link;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.textContent = "Visit website ↗";
        website.appendChild(anchor);
      } else {
        website.textContent = "Not listed";
      }

      volume.textContent = item.volume === null
        ? "Unavailable"
        : money(item.volume, "USD");

      row.append(name, website, volume);
      body.appendChild(row);
    });
  }

  async function loadExchanges() {
    state.exchanges = await D.getExchanges();
    renderExchanges();
  }

  /* CALCULATORS */

  function readNumber(id, minimum = 0) {
    const value = number($(id)?.value);
    if (value === null || value < minimum) {
      throw new Error("Please enter a valid number.");
    }
    return value;
  }

  function calculateInterest() {
    try {
      const principal = readNumber("principal");
      const rate = readNumber("interest-rate") / 100;
      const years = readNumber("interest-years");
      const frequency = readNumber("compound-period", 1);

      const total = principal * Math.pow(
        1 + rate / frequency,
        frequency * years
      );

      text("interest-result", money(total, "USD"));
    } catch (error) {
      text("interest-result", error.message);
    }
  }

  function calculateInflation() {
    try {
      const amount = readNumber("inflation-amount");
      const rate = number($("inflation-rate")?.value);

      if (rate === null || rate <= -100) {
        throw new Error("Inflation must be greater than -100%.");
      }

      const years = readNumber("inflation-years");
      const result = amount * Math.pow(1 + rate / 100, years);

      text("inflation-result", money(result, "USD"));
    } catch (error) {
      text("inflation-result", error.message);
    }
  }

  function initCalculators() {
    $("interest-button")?.addEventListener("click", calculateInterest);
    $("inflation-button")?.addEventListener("click", calculateInflation);
  }

  /* SEARCH AND SETTINGS */

  const sections = [
    ["Overview", "overview", "home dashboard main"],
    ["Global Atlas", "atlas", "world map globe countries"],
    ["Currencies", "currencies", "exchange rates money"],
    ["Markets & Bitcoin", "markets", "crypto bitcoin markets"],
    ["Economy", "economy", "inflation gdp unemployment"],
    ["Calculators", "calculators", "interest conversion inflation"],
    ["Historical Records", "history", "history archive gold"],
    ["Exchanges", "exchanges", "trading exchange directory"]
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
      settingsDialog.close();
    });

    document.querySelectorAll("[data-close-dialog]").forEach(button => {
      button.addEventListener("click", () => {
        $(button.dataset.closeDialog)?.close();
      });
    });

    $("global-search")?.addEventListener("input", event => {
      const query = event.target.value.trim().toLowerCase();
      const results = $("search-results");
      if (!results) return;

      results.replaceChildren();

      const matches = sections.filter(item =>
        `${item[0]} ${item[2]}`.toLowerCase().includes(query)
      );

      matches.forEach(item => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = item[0];
        button.addEventListener("click", () => {
          switchPage(item[1]);
          searchDialog.close();
        });
        results.appendChild(button);
      });

      if (query && !matches.length) {
        const empty = document.createElement("p");
        empty.textContent = "No matching archive section.";
        results.appendChild(empty);
      }
    });
  }

  /* DATE AND STARTUP */

  function updateDate() {
    text(
      "current-date",
      new Date().toLocaleDateString("en-GB", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric"
      }).toUpperCase()
    );

    text("footer-year", `© ${new Date().getFullYear()}`);
  }

  async function refreshBitcoin() {
    const quote = await safely("Bitcoin", loadBitcoin);
    return quote;
  }

  async function loadBitcoin() {
    const quote = await D.getBitcoin();
    state.btc = quote;

    const change = quote.change24h;
    const changeText = change === null
      ? "Unavailable"
      : `${change > 0 ? "+" : ""}${fmt(change, 2)}%`;

    text("ticker-btc", money(quote.price, "USD"));
    text("ticker-btc-change", changeText);
    text("overview-btc", money(quote.price, "USD"));
    text("bitcoin-price", money(quote.price, "USD"));
    text("market-btc-price", money(quote.price, "USD"));
    text("overview-change", changeText);
    text("bitcoin-change", changeText);
    text("market-btc-change", changeText);
    text("hero-btc-change", changeText);
    text("market-btc-cap", compactMoney(quote.marketCap));
    text("market-btc-volume", compactMoney(quote.volume24h));
    text("market-btc-updated", quote.updated || "Not supplied");
    text("bitcoin-source", `CoinPaprika · ${quote.updated || "timestamp unavailable"}`);

    const history = await D.getBitcoinHistory(365);
    state.btcHistory = history;

    drawBitcoinChart("overview-chart", history.slice(-30));
    drawBitcoinChart("bitcoin-chart", history);
    drawBitcoinChart("market-chart", history);
    drawHistoryCharts();

    updateDisplayValues();
    return quote;
  }

  async function loadAll() {
    const tasks = [
      safely("Currency rates", async () => {
        await loadCurrencies();
      }),
      safely("Bitcoin", async () => {
        await loadBitcoin();
      }),
      safely("NBP gold", async () => {
        await loadGold();
      }),
      safely("World Bank USA", async () => {
        const result = await D.getCountryEconomy("USA");
        renderEconomy(result, "United States");
      }),
      safely("Exchange directory", async () => {
        await loadExchanges();
      })
    ];

    await Promise.all(tasks);
    updateDate();
  }

  function initEvents() {
    initNavigation();
    initChartButtons();
    initCurrencyControls();
    initEconomy();
    initCalculators();
    initDialogs();

    $("exchange-search")?.addEventListener("input", renderExchanges);

    $("display-currency")?.addEventListener("change", event => {
      setDisplayCurrency(event.target.value);
    });
  }

  function startRefresh() {
    if (state.refreshTimer) clearInterval(state.refreshTimer);

    state.refreshTimer = setInterval(async () => {
      await safely("Bitcoin", loadBitcoin);
    }, 5 * 60 * 1000);

    setInterval(() => {
      safely("Currency rates", loadCurrencies);
    }, 60 * 60 * 1000);

    setInterval(() => {
      safely("NBP gold", loadGold);
    }, 60 * 60 * 1000);
  }

  async function init() {
    updateDate();
    initEvents();

    window.ArchiveApp = Object.freeze({
      switchPage,
      loadAtlasCountry,
      refresh: loadAll
    });

    window.ArchiveGlobe?.initHero();

    await loadAll();
    startRefresh();

    console.info("The Monetary Archive initialized.");
  }

  document.addEventListener("DOMContentLoaded", init);

})();
