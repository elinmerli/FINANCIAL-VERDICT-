"use strict";

(() => {
  const Data = window.ArchiveData;

  if (!Data) {
    console.error("ArchiveData не загружен. Проверь data.js.");
    return;
  }

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) =>
    Array.from(root.querySelectorAll(selector));

  const charts = {};
  const chartSeries = {};
  const state = {
    asset: "BTC",
    period: "7",
    stock: "SP500",
    stockPeriod: "7",
    currencies: null,
    country: "USA",
    busy: false
  };

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }

  function number(value, digits = 2) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }

    return Number(value).toLocaleString("en-US", {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits
    });
  }

  function money(value, currency = "USD", digits = 2) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }

    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: digits
    }).format(value);
  }

  function compact(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }

    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 2
    }).format(value);
  }

  function percent(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }

    const n = Number(value);
    return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
  }

  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => {
      toast.classList.remove("show");
    }, 3200);
  }

  function setSignedClass(element, value) {
    if (!element) return;

    element.classList.remove("positive", "negative");

    if (Number(value) > 0) element.classList.add("positive");
    if (Number(value) < 0) element.classList.add("negative");
  }

  function setPage(pageName) {
    const target = document.getElementById(`page-${pageName}`);
    if (!target) return;

    $$(".page").forEach(page => page.classList.remove("active"));
    target.classList.add("active");

    $$(".nav-item").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.page === pageName
      );
    });

    window.dispatchEvent(new Event("resize"));

    if (pageName === "stocks") {
      requestAnimationFrame(() => {
        resizeChart("stocks-chart");
        loadStocksChart(state.stock, state.stockPeriod);
      });
    }

    if (pageName === "countries") {
      requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    }
  }

  function initNavigation() {
    $$(".nav-item[data-page]").forEach(button => {
      button.addEventListener("click", () => {
        setPage(button.dataset.page);
      });
    });

    $$("[data-page-link]").forEach(link => {
      link.addEventListener("click", event => {
        event.preventDefault();
        setPage(link.dataset.pageLink);
      });
    });
  }

  function initClock() {
    const update = () => {
      const now = new Date();

      setText("clock", now.toLocaleTimeString("ru-RU", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      }));

      setText("current-date", now.toLocaleDateString("ru-RU", {
        day: "2-digit",
        month: "long",
        year: "numeric"
      }));
    };

    update();
    setInterval(update, 1000);
  }

  function createChart(containerId) {
    const container = document.getElementById(containerId);
    if (!container || !window.LightweightCharts) return null;

    if (charts[containerId]) return charts[containerId];

    const chart = LightweightCharts.createChart(container, {
      width: container.clientWidth || 500,
      height: container.clientHeight || 200,
      layout: {
        background: { color: "#11110f" },
        textColor: "#938b7c",
        fontFamily: "DM Mono, monospace",
        fontSize: 10
      },
      grid: {
        vertLines: { color: "rgba(120,100,65,0.10)" },
        horzLines: { color: "rgba(120,100,65,0.10)" }
      },
      rightPriceScale: {
        borderColor: "#302719",
        scaleMargins: {
          top: 0.12,
          bottom: 0.12
        }
      },
      timeScale: {
        borderColor: "#302719",
        timeVisible: true,
        secondsVisible: false
      },
      crosshair: {
        vertLine: {
          color: "#a88951",
          labelBackgroundColor: "#6d542d"
        },
        horzLine: {
          color: "#a88951",
          labelBackgroundColor: "#6d542d"
        }
      },
      handleScroll: true,
      handleScale: true
    });

    const series = chart.addCandlestickSeries({
      upColor: "#69a984",
      downColor: "#bd685d",
      borderUpColor: "#69a984",
      borderDownColor: "#bd685d",
      wickUpColor: "#78bd96",
      wickDownColor: "#d27b6e",
      priceLineColor: "#c6a15b",
      lastValueVisible: true,
      priceLineVisible: true
    });

    charts[containerId] = chart;
    chartSeries[containerId] = series;

    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(() => {
        resizeChart(containerId);
      });
      observer.observe(container);
    } else {
      window.addEventListener("resize", () => resizeChart(containerId));
    }

    return chart;
  }

  function resizeChart(containerId) {
    const chart = charts[containerId];
    const container = document.getElementById(containerId);

    if (!chart || !container) return;

    chart.applyOptions({
      width: Math.max(100, container.clientWidth),
      height: Math.max(100, container.clientHeight)
    });
  }

  function cleanCandles(candles) {
    const unique = new Map();

    candles.forEach(candle => {
      if (
        Number.isFinite(candle.time) &&
        Number.isFinite(candle.open) &&
        Number.isFinite(candle.high) &&
        Number.isFinite(candle.low) &&
        Number.isFinite(candle.close)
      ) {
        unique.set(candle.time, {
          time: candle.time,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close
        });
      }
    });

    return Array.from(unique.values()).sort((a, b) => a.time - b.time);
  }

  function candleChange(candles) {
    if (!candles || candles.length < 2) return null;

    const first = candles[0].open;
    const last = candles[candles.length - 1].close;

    if (!first) return null;
    return ((last - first) / first) * 100;
  }

  function formatChartPrice(asset, value) {
    if (asset === "FOREX") return Number(value).toFixed(4);

    if (asset === "BTC" || asset === "ETH") {
      return money(value, "USD", 2);
    }

    return number(value, 2);
  }

  function showChartError(emptyId, message) {
    const empty = document.getElementById(emptyId);
    if (empty) {
      empty.textContent = message;
      empty.classList.add("visible");
    }
  }

  function hideChartError(emptyId) {
    const empty = document.getElementById(emptyId);
    if (empty) empty.classList.remove("visible");
  }

  async function loadAssetChart(asset, period) {
    const containerId = "market-chart";
    const emptyId = "chart-empty";

    createChart(containerId);
    hideChartError(emptyId);

    setText("chart-price", "Загрузка...");
    setText("chart-change", "Получение котировок");

    try {
      const result = await Data.getCandles(asset, period);
      const candles = cleanCandles(result.candles);

      if (!candles.length) {
        throw new Error("Источник не вернул данные");
      }

      chartSeries[containerId].setData(candles);
      charts[containerId].timeScale().fitContent();

      const last = candles[candles.length - 1];
      const change = candleChange(candles);

      setText("chart-price", formatChartPrice(asset, last.close));
      setText("chart-change", change === null ? "—" : percent(change));
      setSignedClass($("#chart-change"), change);

      setText("chart-icon", Data.ASSETS[asset]?.pair || asset);
      setText("chart-source", `Источник: ${result.source}`);
      setText("chart-start", new Date(candles[0].time * 1000).toLocaleDateString("ru-RU"));
      setText("chart-end", new Date(last.time * 1000).toLocaleDateString("ru-RU"));
    } catch (error) {
      console.error("Chart error:", asset, error);

      chartSeries[containerId]?.setData([]);
      setText("chart-price", "—");
      setText("chart-change", "Данные недоступны");
      setText("chart-source", "Источник временно недоступен");

      showChartError(
        emptyId,
        "Не удалось загрузить свечные данные. Попробуйте позже."
      );
    }
  }

  async function loadStocksChart(asset, period) {
    const containerId = "stocks-chart";
    const emptyId = "stocks-chart-empty";

    createChart(containerId);
    hideChartError(emptyId);

    setText("stocks-price", "Загрузка...");
    setText("stocks-change", "Получение биржевых данных");

    try {
      const result = await Data.getCandles(asset, period);
      const candles = cleanCandles(result.candles);

      if (!candles.length) {
        throw new Error("Нет свечных данных");
      }

      chartSeries[containerId].setData(candles);
      charts[containerId].timeScale().fitContent();

      const last = candles[candles.length - 1];
      const change = candleChange(candles);

      setText("stocks-price", number(last.close, 2));
      setText("stocks-change", change === null ? "—" : percent(change));
      setSignedClass($("#stocks-change"), change);
    } catch (error) {
      console.error("Stocks chart error:", error);

      chartSeries[containerId]?.setData([]);
      setText("stocks-price", "—");
      setText("stocks-change", "Данные недоступны");

      showChartError(
        emptyId,
        "Биржевые свечи сейчас недоступны. Проверьте подключение к источнику."
      );
    }
  }

  function initChartControls() {
    $$("#chart-tabs [data-asset]").forEach(button => {
      button.addEventListener("click", () => {
        $$("#chart-tabs [data-asset]").forEach(item =>
          item.classList.remove("active")
        );

        button.classList.add("active");
        state.asset = button.dataset.asset;
        loadAssetChart(state.asset, state.period);
      });
    });

    $$("#chart-periods [data-period]").forEach(button => {
      button.addEventListener("click", () => {
        $$("#chart-periods [data-period]").forEach(item =>
          item.classList.remove("active")
        );

        button.classList.add("active");
        state.period = button.dataset.period;
        loadAssetChart(state.asset, state.period);
      });
    });

    $$("#stocks-tabs [data-stock]").forEach(button => {
      button.addEventListener("click", () => {
        $$("#stocks-tabs [data-stock]").forEach(item =>
          item.classList.remove("active")
        );

        button.classList.add("active");
        state.stock = button.dataset.stock;
        loadStocksChart(state.stock, state.stockPeriod);
      });
    });

    $$("#stocks-periods [data-period]").forEach(button => {
      button.addEventListener("click", () => {
        $$("#stocks-periods [data-period]").forEach(item =>
          item.classList.remove("active")
        );

        button.classList.add("active");
        state.stockPeriod = button.dataset.period;
        loadStocksChart(state.stock, state.stockPeriod);
      });
    });
  }

  function initExpandableStatistics() {
    $$("[data-expand]").forEach(button => {
      button.addEventListener("click", () => {
        const key = button.dataset.expand;
        const details = document.getElementById(`details-${key}`);

        if (!details) return;

        const opening = details.hidden;
        details.hidden = !opening;

        const label = button.querySelector("span");
        if (label) label.textContent = opening ? "⌃" : "⌄";
      });
    });
  }

  function fillIndexCard(key, result, source) {
    const price = result?.price;
    const change = result?.change;

    setText(`index-${key}`, price === null ? "—" : number(price));
    setText(`index-${key}-change`, change === null ? "Нет данных" : percent(change));

    setSignedClass($(`#index-${key}-change`), change);

    setText(`detail-${key}-price`, price === null ? "—" : number(price));
    setText(`detail-${key}-change`, change === null ? "—" : percent(change));
    setText(`detail-${key}-source`, source || "—");
  }

  async function getIndexData(asset) {
    const result = await Data.getCandles(asset, "7");
    const candles = cleanCandles(result.candles);

    if (!candles.length) throw new Error("Нет котировок");

    const last = candles[candles.length - 1];
    const previous = candles.length > 1
      ? candles[candles.length - 2].close
      : last.open;

    const change = previous
      ? ((last.close - previous) / previous) * 100
      : null;

    return {
      price: last.close,
      change,
      source: result.source
    };
  }

  async function loadIndexCards() {
    const indexes = [
      ["sp", "SP500"],
      ["nasdaq", "NASDAQ"],
      ["dow", "DOW"],
      ["dax", "DAX"],
      ["ftse", "FTSE"],
      ["cac", "CAC"]
    ];

    await Promise.all(indexes.map(async ([key, asset]) => {
      try {
        const result = await getIndexData(asset);
        fillIndexCard(key, result, result.source);
      } catch (error) {
        console.warn("Index unavailable:", asset, error);
        fillIndexCard(key, {
          price: null,
          change: null
        }, "Недоступно");
      }
    }));
  }

  async function loadWorldEconomy() {
    try {
      const data = await Data.getWorldEconomy();

      const gdp = data.gdp?.value;
      const population = data.population?.value;
      const trade = data.trade?.value;
      const inflation = data.inflation?.value;
      const growth = data.growth?.value;

      setText("world-gdp", gdp ? "$" + compact(gdp) : "—");
      setText("world-population", population ? compact(population) : "—");
      setText("world-trade", trade !== null && trade !== undefined
        ? number(trade, 1) + "%"
        : "—");
      setText("world-inflation", inflation !== null && inflation !== undefined
        ? number(inflation, 1) + "%"
        : "—");
      setText("world-growth", growth !== null && growth !== undefined
        ? percent(growth)
        : "—");

      const years = [
        data.gdp?.year,
        data.population?.year,
        data.inflation?.year
      ].filter(Boolean);

      setText(
        "world-source",
        years.length
          ? `Источник: World Bank · годы данных: ${[...new Set(years)].join(", ")}`
          : "Источник: World Bank · показатели могут иметь разные годы"
      );
    } catch (error) {
      console.error("World economy error:", error);
      setText("world-source", "Не удалось загрузить данные World Bank");
    }
  }

  async function loadTopCountries() {
    const container = $("#top-countries");
    if (!container) return;

    container.innerHTML = '<div class="loading-row">Загрузка рейтинга...</div>';

    try {
      const countries = await Data.getAllCountryGDP();

      container.innerHTML = "";

      countries.slice(0, 8).forEach((country, index) => {
        const row = document.createElement("div");
        row.className = "data-row";

        const name = document.createElement("span");
        name.className = "row-name";
        name.textContent = `${index + 1}. ${country.name}`;

        const value = document.createElement("span");
        value.className = "row-value";
        value.textContent = "$" + compact(country.value);

        row.append(name, value);
        container.appendChild(row);
      });
    } catch (error) {
      console.error("GDP ranking error:", error);
      container.innerHTML =
        '<div class="loading-row">Рейтинг временно недоступен</div>';
    }
  }

  async function loadRegionalStatistics() {
    const container = $("#region-list");
    if (!container) return;

    container.innerHTML = '<div class="loading-row">Загрузка регионов...</div>';

    try {
      const regions = await Promise.all(
        Data.REGIONS.map(async region => {
          const countries = await Data.getCountries(region.codes);

          const values = countries
            .map(country => country.gdp?.value)
            .filter(value => Number.isFinite(value));

          const total = values.reduce((sum, value) => sum + value, 0);

          return {
            name: region.name,
            total,
            count: values.length
          };
        })
      );

      container.innerHTML = "";

      regions.forEach(region => {
        const row = document.createElement("div");
        row.className = "data-row";

        const name = document.createElement("span");
        name.className = "row-name";
        name.textContent = region.name;

        const value = document.createElement("span");
        value.className = "row-value";
        value.textContent = region.count
          ? "$" + compact(region.total)
          : "—";

        row.append(name, value);
        container.appendChild(row);
      });
    } catch (error) {
      console.error("Regional data error:", error);
      container.innerHTML =
        '<div class="loading-row">Региональные данные недоступны</div>';
    }
  }

  async function loadCryptoPage() {
    const grid = $("#crypto-grid");
    const table = $("#crypto-table");

    if (!grid || !table) return;

    grid.innerHTML = '<div class="loading-row">Загрузка криптовалют...</div>';
    table.innerHTML = '<tr><td colspan="4">Загрузка...</td></tr>';

    try {
      const coins = await Data.getCryptoMarkets();

      grid.innerHTML = "";
      table.innerHTML = "";

      coins.forEach(coin => {
        const card = document.createElement("article");
        card.className = "asset-card";

        const name = document.createElement("span");
        name.textContent = `${coin.name} (${coin.symbol.toUpperCase()})`;

        const price = document.createElement("strong");
        price.textContent = money(coin.current_price, "USD", 2);

        const change = document.createElement("small");
        change.textContent = `24ч: ${percent(coin.price_change_percentage_24h)}`;
        setSignedClass(change, coin.price_change_percentage_24h);

        card.append(name, price, change);
        grid.appendChild(card);

        const row = document.createElement("tr");
        [
          `${coin.name} (${coin.symbol.toUpperCase()})`,
          money(coin.current_price, "USD", 2),
          percent(coin.price_change_percentage_24h),
          "$" + compact(coin.market_cap)
        ].forEach(value => {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.appendChild(cell);
        });

        table.appendChild(row);
      });
    } catch (error) {
      console.error("Crypto error:", error);
      grid.innerHTML = '<div class="loading-row">Криптовалютные данные недоступны</div>';
      table.innerHTML = '<tr><td colspan="4">Не удалось загрузить данные</td></tr>';
    }
  }

  async function loadCommodityPage() {
    const grid = $("#commodity-grid");
    const table = $("#commodity-table");

    if (!grid || !table) return;

    const items = [
      { key: "GOLD", name: "Gold", currency: "USD" },
      { key: "OIL", name: "Crude Oil", currency: "USD" }
    ];

    grid.innerHTML = "";
    table.innerHTML = "";

    for (const item of items) {
      try {
        const result = await Data.getCandles(item.key, "7");
        const candles = cleanCandles(result.candles);
        const last = candles[candles.length - 1];

        if (!last) throw new Error("Нет данных");

        const card = document.createElement("article");
        card.className = "asset-card";

        const name = document.createElement("span");
        name.textContent = item.name;

        const price = document.createElement("strong");
        price.textContent = money(last.close, item.currency, 2);

        const source = document.createElement("small");
        source.textContent = "Источник: " + result.source;

        card.append(name, price, source);
        grid.appendChild(card);

        const row = document.createElement("tr");
        [
          item.name,
          number(last.close),
          item.currency,
          result.source
        ].forEach(value => {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.appendChild(cell);
        });

        table.appendChild(row);
      } catch (error) {
        console.warn("Commodity unavailable:", item.key, error);

        const card = document.createElement("article");
        card.className = "asset-card";
        card.innerHTML = `<span>${item.name}</span><strong>—</strong><small>Данные недоступны</small>`;
        grid.appendChild(card);
      }
    }
  }

  async function loadCurrencyData() {
    try {
      const data = await Data.getLatestForex();
      state.currencies = data;

      const rates = data.rates || {};
      const currencyCodes = ["USD", "GBP", "PLN", "CHF", "JPY", "CAD", "AUD"];

      const container = $("#currency-list");
      if (container) {
        container.innerHTML = "";

        currencyCodes.forEach(code => {
          const row = document.createElement("div");
          row.className = "data-row";

          const name = document.createElement("span");
          name.className = "row-name";
          name.textContent = `EUR / ${code}`;

          const value = document.createElement("span");
          value.className = "row-value";
          value.textContent = rates[code]
            ? number(rates[code], 4)
            : "—";

          row.append(name, value);
          container.appendChild(row);
        });
      }

      const table = $("#fx-table");
      if (table) {
        table.innerHTML = "";

        currencyCodes.forEach(code => {
          const row = document.createElement("tr");

          const first = document.createElement("td");
          first.textContent = `EUR / ${code}`;

          const second = document.createElement("td");
          second.textContent = rates[code]
            ? number(rates[code], 4)
            : "—";

          row.append(first, second);
          table.appendChild(row);
        });
      }

      setText("fx-source", `Frankfurter · дата курса: ${data.date || "—"}`);
    } catch (error) {
      console.error("Currency error:", error);
      setText("fx-source", "Курсы валют временно недоступны");
    }
  }

  async function runCurrencyConversion() {
    const amount = $("#convert-amount")?.value;
    const from = $("#convert-from")?.value;
    const to = $("#convert-to")?.value;
    const resultElement = $("#convert-result");

    if (!resultElement) return;

    resultElement.textContent = "Расчёт...";

    try {
      const result = await Data.convertCurrency(amount, from, to);

      resultElement.textContent =
        `${number(result.amount, 2)} ${from} = ` +
        `${number(result.result, 2)} ${to}`;

      setText(
        "fx-source",
        result.date
          ? `Frankfurter · дата курса: ${result.date}`
          : "Frankfurter"
      );
    } catch (error) {
      resultElement.textContent = error.message || "Не удалось выполнить расчёт";
    }
  }

  function initCurrencyConverter() {
    $("#convert-button")?.addEventListener("click", runCurrencyConversion);

    $("#swap-currencies")?.addEventListener("click", () => {
      const from = $("#convert-from");
      const to = $("#convert-to");

      if (!from || !to) return;

      const previous = from.value;
      from.value = to.value;
      to.value = previous;

      runCurrencyConversion();
    });

    $("#convert-amount")?.addEventListener("keydown", event => {
      if (event.key === "Enter") runCurrencyConversion();
    });
  }

  async function loadCountryProfile(code) {
    state.country = code;

    const container = $("#country-stats");
    if (!container) return;

    container.innerHTML = '<div class="loading-row">Загрузка данных страны...</div>';

    const select = $("#country-select");
    if (select && select.value !== code) {
      select.value = code;
    }

    setText("country-name", Data.COUNTRY_NAMES[code] || code);

    try {
      const country = await Data.getCountry(code);

      const stats = [
        ["ВВП", country.gdp?.value ? "$" + compact(country.gdp.value) : "—"],
        ["Рост ВВП", country.growth?.value !== null && country.growth?.value !== undefined
          ? percent(country.growth.value)
          : "—"],
        ["Инфляция", country.inflation?.value !== null && country.inflation?.value !== undefined
          ? number(country.inflation.value, 2) + "%"
          : "—"],
        ["Население", country.population?.value
          ? compact(country.population.value)
          : "—"],
        ["ВВП на душу населения", country.gdpPerCapita?.value
          ? "$" + number(country.gdpPerCapita.value, 0)
          : "—"],
        ["Безработица", country.unemployment?.value !== null && country.unemployment?.value !== undefined
          ? number(country.unemployment.value, 2) + "%"
          : "—"]
      ];

      container.innerHTML = "";

      stats.forEach(([label, value]) => {
        const item = document.createElement("div");
        item.className = "country-stat";

        const title = document.createElement("span");
        title.textContent = label;

        const numberElement = document.createElement("strong");
        numberElement.textContent = value;

        item.append(title, numberElement);
        container.appendChild(item);
      });

      const years = [
        country.gdp?.year,
        country.growth?.year,
        country.inflation?.year
      ].filter(Boolean);

      setText(
        "country-source",
        `World Bank · годы показателей: ${[...new Set(years)].join(", ") || "—"}`
      );
    } catch (error) {
      console.error("Country profile error:", error);
      container.innerHTML =
        '<div class="loading-row">Не удалось загрузить статистику этой страны</div>';
    }
  }

  function initCountrySelection() {
    $("#country-select")?.addEventListener("change", event => {
      loadCountryProfile(event.target.value);
    });

    window.addEventListener("archive:country-selected", event => {
      const code = event.detail?.code;
      if (!code) return;

      const select = $("#country-select");
      if (select && Array.from(select.options).some(option => option.value === code)) {
        loadCountryProfile(code);
        setPage("countries");
      } else {
        showToast("Для этой страны пока нет профиля в списке");
      }
    });
  }

  async function loadEconomyPage() {
    const table = $("#economy-table");
    const regionsContainer = $("#economy-regions");

    const codes = [
      "USA", "CHN", "JPN", "DEU", "IND",
      "GBR", "FRA", "POL", "BRA", "CAN",
      "ITA", "KOR", "AUS", "MEX", "ESP"
    ];

    if (table) {
      table.innerHTML = '<tr><td colspan="5">Загрузка...</td></tr>';
    }

    try {
      const countries = await Data.getCountries(codes);

      if (table) {
        table.innerHTML = "";

        countries
          .sort((a, b) => (b.gdp?.value || 0) - (a.gdp?.value || 0))
          .forEach(country => {
            const row = document.createElement("tr");

            const values = [
              country.name,
              country.gdp?.value ? "$" + compact(country.gdp.value) : "—",
              country.growth?.value !== null && country.growth?.value !== undefined
                ? percent(country.growth.value)
                : "—",
              country.inflation?.value !== null && country.inflation?.value !== undefined
                ? number(country.inflation.value, 2) + "%"
                : "—",
              country.population?.value
                ? compact(country.population.value)
                : "—"
            ];

            values.forEach(value => {
              const cell = document.createElement("td");
              cell.textContent = value;
              row.appendChild(cell);
            });

            table.appendChild(row);
          });
      }

      if (regionsContainer) {
        regionsContainer.innerHTML = "";

        for (const region of Data.REGIONS) {
          const card = document.createElement("article");
          card.className = "region-card";

          const title = document.createElement("span");
          title.textContent = region.name;

          const value = document.createElement("strong");
          value.textContent = `${region.codes.length} стран`;

          const note = document.createElement("small");
          note.textContent = "Страны региона в базе данных";

          card.append(title, value, note);
          regionsContainer.appendChild(card);
        }
      }
    } catch (error) {
      console.error("Economy page error:", error);

      if (table) {
        table.innerHTML = '<tr><td colspan="5">Данные временно недоступны</td></tr>';
      }
    }
  }

  async function loadStocksPage() {
    const directory = $("#exchange-directory");
    const table = $("#indices-table");

    if (directory) {
      directory.innerHTML = '<div class="loading-row">Загрузка биржевых индексов...</div>';
    }

    if (table) {
      table.innerHTML = '<tr><td colspan="4">Загрузка...</td></tr>';
    }

    const indexes = [
      ["S&P 500", "SP500", "США"],
      ["NASDAQ Composite", "NASDAQ", "США"],
      ["Dow Jones", "DOW", "США"],
      ["DAX", "DAX", "Германия"],
      ["FTSE 100", "FTSE", "Великобритания"],
      ["CAC 40", "CAC", "Франция"]
    ];

    const results = await Promise.all(indexes.map(async item => {
      try {
        const result = await getIndexData(item[1]);
        return { name: item[0], asset: item[1], market: item[2], ...result };
      } catch {
        return {
          name: item[0],
          asset: item[1],
          market: item[2],
          price: null,
          change: null,
          source: "Недоступно"
        };
      }
    }));

    if (directory) {
      directory.innerHTML = "";

      results.forEach(item => {
        const row = document.createElement("div");
        row.className = "data-row";

        const name = document.createElement("span");
        name.className = "row-name";
        name.textContent = `${item.name} · ${item.market}`;

        const value = document.createElement("span");
        value.className = "row-value";
        value.textContent = item.price === null
          ? "—"
          : number(item.price);

        row.append(name, value);
        directory.appendChild(row);
      });
    }

    if (table) {
      table.innerHTML = "";

      results.forEach(item => {
        const row = document.createElement("tr");

        [
          item.name,
          item.price === null ? "—" : number(item.price),
          item.change === null ? "—" : percent(item.change),
          item.market
        ].forEach(value => {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.appendChild(cell);
        });

        table.appendChild(row);
      });
    }
  }

  async function loadNews() {
    const smallList = $("#news-list");
    const fullList = $("#full-news-list");

    try {
      const news = await Data.getNews();

      function render(target, items) {
        if (!target) return;

        target.innerHTML = "";

        if (!items.length) {
          target.innerHTML = '<div class="loading-row">Новости пока не найдены</div>';
          return;
        }

        items.forEach(item => {
          const link = document.createElement("a");
          link.className = "news-item";
          link.href = item.url || "#";
          link.target = "_blank";
          link.rel = "noopener noreferrer";

          const title = document.createElement("span");
          title.textContent = item.title;

          const meta = document.createElement("small");
          meta.textContent = item.source;

          link.append(title, meta);
          target.appendChild(link);
        });
      }

      render(smallList, news.slice(0, 5));
      render(fullList, news);
    } catch (error) {
      console.error("News error:", error);

      const message =
        '<div class="loading-row">Новости временно недоступны</div>';

      if (smallList) smallList.innerHTML = message;
      if (fullList) fullList.innerHTML = message;
    }
  }

  async function loadTopQuotes() {
    const tasks = [
      ["BTC", "top-btc", "top-btc-change"],
      ["ETH", "top-eth", "top-eth-change"],
      ["SP500", "top-sp", "top-sp-change"],
      ["GOLD", "top-gold", "top-gold-change"],
      ["OIL", "top-oil", "top-oil-change"]
    ];

    await Promise.all(tasks.map(async ([asset, priceId, changeId]) => {
      try {
        const result = await Data.getCandles(asset, "7");
        const candles = cleanCandles(result.candles);

        if (!candles.length) throw new Error("Нет данных");

        const last = candles[candles.length - 1];
        const previous = candles.length > 1
          ? candles[candles.length - 2].close
          : last.open;

        const change = previous
          ? ((last.close - previous) / previous) * 100
          : null;

        setText(
          priceId,
          asset === "BTC" || asset === "ETH"
            ? money(last.close, "USD", 0)
            : number(last.close, 2)
        );

        setText(changeId, change === null ? "—" : percent(change));
        setSignedClass(document.getElementById(changeId), change);
      } catch (error) {
        setText(priceId, "—");
        setText(changeId, "Нет данных");
      }
    }));
  }

  function initTicker() {
    const ticker = $("#ticker-track");
    if (!ticker) return;

    ticker.innerHTML = [
      "THE MONETARY ARCHIVE",
      "GLOBAL MARKETS",
      "WORLD ECONOMY",
      "FINANCIAL INTELLIGENCE",
      "MARKET DATA"
    ].map(text => `<span>${text}</span>`).join("");
  }

  function initRefresh() {
    $("#refresh-button")?.addEventListener("click", async () => {
      if (state.busy) return;

      state.busy = true;
      showToast("Обновление данных...");

      await refreshAll();

      state.busy = false;
      showToast("Обновление завершено");
    });
  }

  async function refreshAll() {
    await Promise.allSettled([
      loadWorldEconomy(),
      loadTopCountries(),
      loadRegionalStatistics(),
      loadIndexCards(),
      loadCryptoPage(),
      loadCommodityPage(),
      loadCurrencyData(),
      loadNews(),
      loadTopQuotes()
    ]);

    setText(
      "last-updated",
      "Обновлено: " + new Date().toLocaleTimeString("ru-RU")
    );
  }

  function init() {
    initNavigation();
    initClock();
    initChartControls();
    initExpandableStatistics();
    initCountrySelection();
    initCurrencyConverter();
    initTicker();
    initRefresh();

    createChart("market-chart");
    createChart("stocks-chart");

    loadAssetChart(state.asset, state.period);
    loadCountryProfile(state.country);
    loadEconomyPage();
    loadStocksPage();

    refreshAll();

    // Обновление основных данных раз в 5 минут.
    setInterval(() => {
      refreshAll();
    }, 5 * 60 * 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
