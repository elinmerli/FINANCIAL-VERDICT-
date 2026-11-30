"use strict";

(() => {
  const D = window.ArchiveData;
  const $ = id => document.getElementById(id);

  let currentAsset = "BTC";
  let currentPeriod = 1;
  let currentRates = null;
  let chartPoints = [];
  let refreshTimer = null;

  const assetSymbols = {
    BTC: "BTCUSDT",
    ETH: "ETHUSDT"
  };

  const assetNames = {
    BTC: ["₿", "BITCOIN"],
    ETH: ["Ξ", "ETHEREUM"],
    SP500: ["S", "S&P 500"],
    GOLD: ["Au", "GOLD"],
    OIL: ["O", "CRUDE OIL"],
    FOREX: ["$", "FOREX"]
  };

  function showToast(message) {
    const toast = $("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove("show"), 2800);
  }

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
  }

  function formatMoney(value) {
    return value == null ? "—" : D.money(value);
  }

  function formatPercent(value) {
    if (value == null || !Number.isFinite(Number(value))) return "—";
    return D.percent(value);
  }

  function changeClass(element, value) {
    if (!element) return;
    element.classList.remove("positive", "negative");
    if (Number(value) > 0) element.classList.add("positive");
    if (Number(value) < 0) element.classList.add("negative");
  }

  function navigate(page) {
    document.querySelectorAll(".page-view").forEach(section => {
      section.classList.toggle("active", section.id === "page-" + page);
    });
    document.querySelectorAll(".nav-item").forEach(button => {
      button.classList.toggle("active", button.dataset.page === page);
    });
    if (page === "countries") loadCountry($("country-select")?.value || "USA");
    if (page === "currencies") loadCurrencies();
    if (page === "stocks") loadMarketDirectory();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => navigate(button.dataset.page));
  });

  function drawChart(points) {
    const canvas = $("market-chart");
    if (!canvas) return;

    const context = canvas.getContext("2d");
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, rect.width);
    const height = Math.max(190, rect.height);
    const ratio = window.devicePixelRatio || 1;

    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const valid = points.filter(point => Number.isFinite(point.price));
    if (valid.length < 2) {
      $("chart-empty").hidden = false;
      return;
    }
    $("chart-empty").hidden = true;

    const prices = valid.map(point => point.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const spread = max - min || max * 0.01 || 1;
    const left = 5, right = width - 8, top = 14, bottom = height - 12;

    context.font = "10px DM Sans, Arial";
    context.strokeStyle = "rgba(191,147,75,.14)";
    context.fillStyle = "#96866b";
    context.lineWidth = 1;

    for (let i = 0; i <= 4; i++) {
      const y = top + (bottom - top) * i / 4;
      context.beginPath();
      context.moveTo(left, y);
      context.lineTo(right, y);
      context.stroke();
      const value = max - spread * i / 4;
      context.fillText(value.toLocaleString("en-US", { maximumFractionDigits: 0 }), right - 58, y - 4);
    }

    const coordinates = valid.map((point, index) => ({
      x: left + (right - left) * index / (valid.length - 1),
      y: bottom - ((point.price - min) / spread) * (bottom - top)
    }));

    const gradient = context.createLinearGradient(0, top, 0, bottom);
    gradient.addColorStop(0, "rgba(224,166,75,.28)");
    gradient.addColorStop(1, "rgba(224,166,75,0)");

    context.beginPath();
    coordinates.forEach((point, index) => {
      if (index === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    });
    context.lineTo(right, bottom);
    context.lineTo(left, bottom);
    context.closePath();
    context.fillStyle = gradient;
    context.fill();

    context.beginPath();
    coordinates.forEach((point, index) => {
      if (index === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    });
    context.strokeStyle = "#e7b65f";
    context.lineWidth = 2;
    context.shadowColor = "rgba(231,182,95,.45)";
    context.shadowBlur = 8;
    context.stroke();
    context.shadowBlur = 0;

    const last = coordinates[coordinates.length - 1];
    context.beginPath();
    context.arc(last.x, last.y, 3, 0, Math.PI * 2);
    context.fillStyle = "#ffda8c";
    context.fill();

    const firstTime = new Date(valid[0].time);
    const lastTime = new Date(valid[valid.length - 1].time);
    setText("chart-start", firstTime.toLocaleDateString());
    setText("chart-end", lastTime.toLocaleDateString());
  }

  async function loadChart() {
    const title = assetNames[currentAsset];
    setText("chart-icon", title[0]);
    setText("chart-source", "Loading market history…");
    $("chart-empty").hidden = true;

    if (!assetSymbols[currentAsset]) {
      chartPoints = [];
      drawChart([]);
      setText("chart-source", "Historical series requires a connected market-data provider.");
      setText("chart-start", "—");
      setText("chart-end", "—");
      return;
    }

    try {
      chartPoints = await D.getCryptoHistory(assetSymbols[currentAsset], currentPeriod);
      drawChart(chartPoints);
      setText("chart-source", "Source: Binance public market API · Historical candles");
    } catch (error) {
      console.error("Chart error:", error);
      chartPoints = [];
      drawChart([]);
      setText("chart-source", "Market history could not be loaded.");
    }
  }

  document.querySelectorAll("#chart-tabs button").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("#chart-tabs button").forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      currentAsset = button.dataset.asset;
      const title = assetNames[currentAsset];
      setText("chart-price", title[1]);
      setText("chart-change", "—");
      loadChart();
      updateChartQuote();
    });
  });

  document.querySelectorAll("#chart-periods button").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("#chart-periods button").forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      currentPeriod = button.dataset.period === "max" ? "max" : Number(button.dataset.period);
      loadChart();
    });
  });

  async function updateChartQuote() {
    if (currentAsset === "BTC" || currentAsset === "ETH") {
      try {
        const assets = await D.getCryptoTickers();
        const item = assets.find(asset => asset.symbol === currentAsset);
        if (item && item.price != null) {
          setText("chart-price", formatMoney(item.price));
          setText("chart-change", formatPercent(item.change));
          changeClass($("chart-change"), item.change);
        }
      } catch (_) {}
      return;
    }

    if (currentAsset === "FOREX") {
      setText("chart-price", "FX reference rates");
      setText("chart-change", "Daily reference");
      return;
    }

    const quote = await D.getMarketQuote(currentAsset);
    if (quote) {
      setText("chart-price", formatMoney(quote.price));
      setText("chart-change", formatPercent(quote.change));
      changeClass($("chart-change"), quote.change);
    } else {
      setText("chart-price", "No quote");
      setText("chart-change", "Provider required");
    }
  }

  async function loadCrypto() {
    try {
      const assets = await D.getCryptoTickers();
      const btc = assets.find(asset => asset.symbol === "BTC");
      const eth = assets.find(asset => asset.symbol === "ETH");

      if (btc?.price != null) {
        setText("top-btc", formatMoney(btc.price));
        setText("top-btc-change", formatPercent(btc.change));
        changeClass($("top-btc-change"), btc.change);
        setText("chart-price", formatMoney(btc.price));
        setText("chart-change", formatPercent(btc.change));
        changeClass($("chart-change"), btc.change);
      } else setText("top-btc", "Unavailable");

      if (eth?.price != null) {
        setText("top-eth", formatMoney(eth.price));
        setText("top-eth-change", formatPercent(eth.change));
        changeClass($("top-eth-change"), eth.change);
      } else setText("top-eth", "Unavailable");

      const grid = $("crypto-grid");
      const table = $("crypto-table");
      if (grid) {
        grid.innerHTML = assets.map(asset => `
          <article class="asset-card">
            <h3>${asset.icon} ${asset.name}</h3>
            <strong>${formatMoney(asset.price)}</strong>
            <p class="${Number(asset.change) >= 0 ? "positive" : "negative"}">${formatPercent(asset.change)} · 24h</p>
          </article>`).join("");
      }
      if (table) {
        table.innerHTML = assets.map(asset => `
          <tr><td>${asset.name} (${asset.symbol})</td><td>${formatMoney(asset.price)}</td>
          <td class="${Number(asset.change) >= 0 ? "positive" : "negative"}">${formatPercent(asset.change)}</td>
          <td>${asset.source}</td></tr>`).join("");
      }
    } catch (error) {
      console.error("Crypto data:", error);
      setText("top-btc", "Unavailable");
      setText("top-eth", "Unavailable");
    }
  }

  async function loadFx() {
    try {
      currentRates = await D.getFxRates("EUR");
      const pairs = [
        ["EUR", "USD"], ["GBP", "USD"], ["USD", "JPY"],
        ["EUR", "GBP"], ["USD", "CHF"], ["USD", "CNY"],
        ["AUD", "USD"], ["USD", "PLN"]
      ];

      const rate = (from, to) => {
        if (!currentRates[from] || !currentRates[to]) return null;
        return currentRates[to] / currentRates[from];
      };

      const list = $("currency-list");
      if (list) {
        list.innerHTML = pairs.slice(0, 6).map(([from, to]) => {
          const value = rate(from, to);
          return `<div><span>${from}/${to}</span><b>${value == null ? "—" : D.number(value, 4)}</b></div>`;
        }).join("");
      }

      const table = $("fx-table");
      if (table) {
        table.innerHTML = pairs.map(([from, to]) => {
          const value = rate(from, to);
          return `<tr><td>${from}/${to}</td><td>${value == null ? "—" : D.number(value, 5)}</td><td>Reference rate</td><td>Frankfurter / ECB</td></tr>`;
        }).join("");
      }

      setText("fx-source", "Reference rates · Frankfurter service / European Central Bank · Updated by provider daily");
      calculateCurrency();
    } catch (error) {
      console.error("FX data:", error);
      setText("fx-source", "Currency reference rates are temporarily unavailable.");
    }
  }

  function calculateCurrency() {
    if (!currentRates) return;
    const amount = Number($("convert-amount")?.value);
    const from = $("convert-from")?.value;
    const to = $("convert-to")?.value;
    if (!Number.isFinite(amount) || amount < 0) {
      setText("convert-result", "Enter a valid amount.");
      return;
    }
    if (!currentRates[from] || !currentRates[to]) {
      setText("convert-result", "Rate unavailable.");
      return;
    }
    const result = amount / currentRates[from] * currentRates[to];
    setText("convert-result", `${D.number(amount, 2)} ${from} = ${D.number(result, 2)} ${to}`);
  }

  $("convert-button")?.addEventListener("click", calculateCurrency);
  $("convert-amount")?.addEventListener("input", calculateCurrency);
  $("convert-from")?.addEventListener("change", calculateCurrency);
  $("convert-to")?.addEventListener("change", calculateCurrency);
  $("swap-currencies")?.addEventListener("click", () => {
    const from = $("convert-from");
    const to = $("convert-to");
    const previous = from.value;
    from.value = to.value;
    to.value = previous;
    calculateCurrency();
  });

  async function loadCountry(code) {
    if (!code) return;
    setText("country-name", D.countryNames[code] || code);
    setText("country-source", "Loading World Bank indicators…");
    const stats = $("country-stats");
    if (stats) stats.innerHTML = "<div><span>Economic data</span><b>Loading…</b></div>";

    try {
      const data = await D.getCountry(code);
      const fields = [
        ["GDP", data.gdp, value => D.compactMoney(value.value)],
        ["GDP growth", data.growth, value => D.percent(value.value)],
        ["Inflation", data.inflation, value => D.percent(value.value)],
        ["Unemployment", data.unemployment, value => D.percent(value.value)],
        ["Population", data.population, value => D.number(value.value, 0)],
        ["GDP per capita", data.perCapita, value => D.money(value.value, 0)]
      ];

      if (stats) {
        stats.innerHTML = fields.map(([label, item, formatter]) => `
          <div><span>${label}${item?.year ? " · " + item.year : ""}</span>
          <b>${item ? formatter(item) : "Not available"}</b></div>`).join("");
      }
      setText("country-source", "Source: World Bank Open Data · Latest available observation; indicators may refer to different years.");
    } catch (error) {
      console.error("Country data:", error);
      setText("country-source", "Country data could not be loaded. Please try again.");
    }
  }

  $("country-select")?.addEventListener("change", event => loadCountry(event.target.value));

  async function loadWorldSummary() {
    try {
      const data = await D.getWorldSummary();
      setText("world-gdp", data.gdp ? D.compactMoney(data.gdp.value) : "—");
      setText("world-population", data.population ? D.number(data.population.value / 1e9, 2) + "B" : "—");
      setText("world-inflation", data.inflation ? D.percent(data.inflation.value) : "—");
      setText("world-growth", data.growth ? D.percent(data.growth.value) : "—");
      setText("world-trade", "See regional data");
      setText("world-source", "World Bank · Latest available data; years vary by indicator.");
    } catch (error) {
      console.error("World summary:", error);
      setText("world-source", "World economic summary unavailable.");
    }
  }

  async function loadTopCountries() {
    try {
      const countries = await D.getTopCountries();
      const container = $("top-countries");
      if (!container) return;
      container.innerHTML = countries.slice(0, 6).map((country, index) => `
        <div class="table-row">
          <span>${index + 1}</span><span>${country.name}</span>
          <span>${D.compactMoney(country.gdp)}</span>
        </div>`).join("");
    } catch (error) {
      console.error("Country ranking:", error);
      setText("top-countries", "Country ranking unavailable.");
    }
  }

  async function loadEconomy() {
    const countries = ["USA", "CHN", "DEU", "POL", "GBR", "FRA", "JPN", "IND", "BRA", "CAN", "AUS", "KOR"];
    const tbody = $("economy-table");
    if (tbody) tbody.innerHTML = "<tr><td colspan='6'>Loading country data…</td></tr>";

    const data = await Promise.all(countries.map(async code => {
      try { return await D.getCountry(code); }
      catch (_) { return { code, name: D.countryNames[code] }; }
    }));

    if (tbody) {
      tbody.innerHTML = data.map(item => `
        <tr><td>${item.name}</td>
        <td>${item.gdp ? D.compactMoney(item.gdp.value) : "—"}</td>
        <td>${item.growth ? D.percent(item.growth.value) : "—"}</td>
        <td>${item.inflation ? D.percent(item.inflation.value) : "—"}</td>
        <td>${item.unemployment ? D.percent(item.unemployment.value) : "—"}</td>
        <td>${item.population ? D.number(item.population.value / 1e6, 1) + "M" : "—"}</td></tr>`).join("");
    }

    const regions = [
      ["North America", ["USA", "CAN"]],
      ["Europe", ["DEU", "POL", "GBR", "FRA"]],
      ["Asia", ["CHN", "JPN", "IND", "KOR"]],
      ["South America", ["BRA"]],
      ["Oceania", ["AUS"]],
      ["Africa", ["ZAF"]]
    ];
    const cards = $("economy-regions");
    if (cards) {
      cards.innerHTML = regions.map(([name, codes]) => `
        <article class="region-card"><h3>${name}</h3>
        <strong>${codes.length} countries tracked</strong>
        <p>${codes.map(code => D.countryNames[code]).join(" · ")}</p></article>`).join("");
    }
  }

  async function loadMarketDirectory() {
    const directory = $("exchange-directory");
    if (directory) {
      directory.innerHTML = D.exchanges.map(([code, name, country, region]) => `
        <article class="exchange-card"><b>${name}</b>
        <span>${country} · ${region}</span><small class="status-muted">${code} · Exchange directory</small></article>`).join("");
    }

    const table = $("indices-table");
    if (!table) return;
    table.innerHTML = D.indices.map(([name, exchange, region, key]) => `
      <tr><td>${name}</td><td>${exchange}</td><td>${region}</td>
      <td id="quote-${key}">—</td><td id="change-${key}">—</td>
      <td class="status-muted" id="status-${key}">Provider required</td></tr>`).join("");

    // Quotes are requested only when an API key has been configured.
    if (!D.getMarketQuote) return;
    for (const [, , , key] of D.indices) {
      D.getMarketQuote(key).then(quote => {
        if (!quote) return;
        setText("quote-" + key, D.number(quote.price));
        setText("change-" + key, D.percent(quote.change));
        setText("status-" + key, "Provider quote");
      }).catch(() => {});
    }
  }

  async function loadCommodities() {
    const grid = $("commodity-grid");
    const table = $("commodity-table");
    const rows = D.commodities;
    if (grid) {
      grid.innerHTML = rows.slice(0, 6).map(item => `
        <article class="asset-card"><h3>${item[0]}</h3>
        <strong>—</strong><p>Quote provider required</p></article>`).join("");
    }
    if (table) {
      table.innerHTML = rows.map(item => `
        <tr><td>${item[0]}</td><td>${item[1]}</td><td>${item[2]}</td>
        <td>—</td><td class="status-muted">Not connected</td></tr>`).join("");
    }
  }

  async function loadNews() {
    try {
      const news = await D.getNews();
      const render = items => items.length ? items.map(item => `
        <article class="news-item">
          <div class="news-thumb">NEWS</div>
          <div><a href="${item.url}" target="_blank" rel="noopener noreferrer">
          <b>${escapeHTML(item.title)}</b></a>
          <small>${escapeHTML(item.source)} · ${escapeHTML(item.date || "Recent")}</small></div>
        </article>`).join("") : "<p>No current headlines available.</p>";

      if ($("news-list")) $("news-list").innerHTML = render(news.slice(0, 4));
      if ($("full-news-list")) $("full-news-list").innerHTML = render(news);
    } catch (error) {
      console.error("News:", error);
      setText("news-list", "News feed unavailable.");
      setText("full-news-list", "News feed unavailable. Try again later.");
    }
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  async function loadAnalytics() {
    const container = $("analytics-grid");
    if (!container) return;
    const indicators = [
      ["GDP", "National output and economic size"],
      ["GDP growth", "Annual real economic growth"],
      ["Inflation", "Consumer price changes"],
      ["Unemployment", "Labour market conditions"],
      ["Population", "Demographic scale"],
      ["GDP per capita", "Output per person"]
    ];
    container.innerHTML = indicators.map(([name, description]) => `
      <article class="analytics-card"><h3>${name}</h3><strong>World Bank</strong><p>${description}</p></article>`).join("");
  }

  async function loadMarketStrip() {
    const mapping = [
      ["SP500", "sp"], ["NASDAQ", "nasdaq"], ["DOW", "dow"],
      ["DAX", "dax"], ["FTSE", "ftse"], ["CAC", "cac"]
    ];

    for (const [asset, id] of mapping) {
      try {
        const quote = await D.getMarketQuote(asset);
        if (!quote) {
          setText("index-" + id + "-change", "Provider required");
          continue;
        }
        setText("index-" + id, D.number(quote.price));
        setText("index-" + id + "-change", formatPercent(quote.change));
        setText("top-sp", D.number(quote.price));
        setText("top-sp-change", formatPercent(quote.change));
        changeClass($("index-" + id + "-change"), quote.change);
      } catch (_) {}
    }

    const gold = await D.getMarketQuote("GOLD");
    const oil = await D.getMarketQuote("OIL");
    if (gold) {
      setText("top-gold", D.number(gold.price));
      setText("top-gold-change", formatPercent(gold.change));
      changeClass($("top-gold-change"), gold.change);
    }
    if (oil) {
      setText("top-oil", D.number(oil.price));
      setText("top-oil-change", formatPercent(oil.change));
      changeClass($("top-oil-change"), oil.change);
    }
  }

  function updateTicker() {
    const items = [
      "Bitcoin market data from Binance",
      "Ethereum market data from Binance",
      "FX reference rates from ECB",
      "Global stock indices: provider connection required",
      "Macroeconomic data: World Bank"
    ];
    const line = items.join("　 |　 ");
    setText("ticker-track", line + "　 |　 " + line);
  }

  function updateClock() {
    const now = new Date();
    setText("clock", now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
  }

  function updateTimestamp() {
    setText("last-updated", "Last refreshed: " + new Date().toLocaleTimeString());
  }

  function initSearch() {
    const search = $("global-search");
    if (!search) return;
    search.addEventListener("keydown", event => {
      if (event.key !== "Enter") return;
      const query = search.value.trim().toLowerCase();
      if (!query) return;

      const match = Object.entries(D.countryNames).find(([code, name]) =>
        name.toLowerCase().includes(query) || code.toLowerCase() === query
      );

      if (match) {
        navigate("countries");
        const selector = $("country-select");
        if (selector && Array.from(selector.options).some(option => option.value === match[0])) {
          selector.value = match[0];
          loadCountry(match[0]);
        } else {
          showToast("Country is not in the current selection list.");
        }
      } else {
        const page = query.includes("bitcoin") || query.includes("crypto") ? "crypto"
          : query.includes("gold") || query.includes("oil") ? "commodities"
          : query.includes("currency") || query.includes("euro") || query.includes("dollar") ? "currencies"
          : query.includes("stock") || query.includes("nasdaq") ? "stocks"
          : "global";
        navigate(page);
        showToast("No exact country match. Showing the relevant section.");
      }
    });
  }

  async function refreshAll() {
    await Promise.allSettled([
      loadCrypto(),
      loadFx(),
      loadWorldSummary(),
      loadTopCountries(),
      loadNews(),
      loadMarketStrip()
    ]);
    updateTimestamp();
  }

  function init() {
    initSearch();
    updateClock();
    updateTicker();

    loadChart();
    updateChartQuote();
    loadCountry("USA");
    loadEconomy();
    loadMarketDirectory();
    loadCommodities();
    loadAnalytics();
    refreshAll();

    setInterval(updateClock, 1000);

    // Refresh public market data periodically without reloading the page.
    refreshTimer = setInterval(() => {
      refreshAll();
      if (currentAsset === "BTC" || currentAsset === "ETH") {
        loadChart();
      }
    }, 60000);

    window.addEventListener("resize", () => {
      if (chartPoints.length) drawChart(chartPoints);
    });

    window.addEventListener("archive:country-selected", event => {
      if (event.detail?.code) {
        const selector = $("country-select");
        if (selector && Array.from(selector.options).some(option => option.value === event.detail.code)) {
          selector.value = event.detail.code;
          loadCountry(event.detail.code);
        } else {
          showToast("Clicked: " + event.detail.name + ". Detailed data mapping is not available yet.");
        }
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
