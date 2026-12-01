"use strict";

(() => {
  const D = window.ArchiveData;
  if (!D) {
    console.error("ArchiveData is missing. Check data.js load order.");
    return;
  }

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const state = {
    crypto: [],
    rates: {},
    chartAsset: "BTC",
    chartDays: 7,
    chartHistory: [],
    countries: [],
    expanded: false
  };

  const ASSETS = {
    BTC: { name: "Bitcoin", symbol: "BTC", color: "#d6a64f", coin: "bitcoin" },
    ETH: { name: "Ethereum", symbol: "ETH", color: "#9b9be0", coin: "ethereum" },
    SOL: { name: "Solana", symbol: "SOL", color: "#9d8bd4", coin: "solana" },
    BNB: { name: "BNB", symbol: "BNB", color: "#d9b84e", coin: "binancecoin" },
    XRP: { name: "XRP", symbol: "XRP", color: "#9ba6b3", coin: "ripple" },
    DOGE: { name: "Dogecoin", symbol: "DOGE", color: "#b9a15b", coin: "dogecoin" }
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function setText(id, value) {
    const node = byId(id);
    if (node) node.textContent = value;
  }

  function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function formatMoney(value, digits = 2) {
    return D.money(value, "USD", digits);
  }

  function formatCompact(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";

    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 2
    }).format(n);
  }

  function formatPercent(value) {
    return D.signed(value);
  }

  function showToast(message) {
    const toast = byId("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove("show"), 2800);
  }

  function setSource(id, message) {
    const node = byId(id);
    if (node) node.textContent = message;
  }

  function changePage(pageName) {
    const target = `page-${pageName}`;

    $$(".page-view").forEach(page => {
      page.classList.toggle("active", page.id === target);
      page.hidden = page.id !== target;
    });

    $$(".nav-item[data-page]").forEach(item => {
      const active = item.dataset.page === pageName;
      item.classList.toggle("active", active);
      item.setAttribute("aria-current", active ? "page" : "false");
    });

    window.dispatchEvent(new CustomEvent("archive:pagechange", {
      detail: { page: pageName }
    }));
  }

  function initNavigation() {
    $$(".nav-item[data-page]").forEach(item => {
      item.addEventListener("click", event => {
        event.preventDefault();
        changePage(item.dataset.page);
      });
    });

    const search = $("input[type='search'], #global-search, .global-search input");
    if (search) {
      search.addEventListener("keydown", event => {
        if (event.key !== "Enter") return;

        const query = search.value.trim().toLowerCase();
        if (!query) return;

        const country = state.countries.find(item =>
          item.name.toLowerCase().includes(query) ||
          item.code.toLowerCase() === query
        );

        if (country) {
          changePage("countries");
          const select = byId("country-select");
          if (select) select.value = country.code;
          window.ArchiveGlobe?.showCountry(country.code);
          return;
        }

        const asset = Object.keys(ASSETS).find(symbol =>
          symbol.toLowerCase() === query ||
          ASSETS[symbol].name.toLowerCase().includes(query)
        );

        if (asset) {
          changePage("crypto");
          selectChartAsset(asset);
          return;
        }

        showToast("No matching country or asset found");
      });
    }
  }

  function renderTicker() {
    const track = byId("ticker-track");
    if (!track) return;

    const entries = [
      ...state.crypto.slice(0, 5).map(item => ({
        name: item.symbol,
        price: item.price,
        change: item.change
      })),
      { name: "EUR/USD", price: state.rates.EUR ? 1 / state.rates.EUR : null },
      { name: "GBP/USD", price: state.rates.GBP ? 1 / state.rates.GBP : null },
      { name: "USD/JPY", price: state.rates.JPY || null }
    ];

    track.innerHTML = entries.map(item => {
      const positive = Number(item.change) >= 0;
      const changeClass = item.change == null ? "" : positive ? "positive" : "negative";

      return `
        <span class="ticker-item">
          <strong>${safe(item.name)}</strong>
          <span>${item.price == null ? "—" : D.number(item.price, item.price < 10 ? 4 : 2)}</span>
          ${item.change == null ? "" : `<small class="${changeClass}">${D.signed(item.change)}</small>`}
        </span>
      `;
    }).join("");
  }

  function renderCrypto() {
    const grid = byId("crypto-grid");
    const table = byId("crypto-table");

    if (grid) {
      grid.innerHTML = state.crypto.map(item => `
        <article class="crypto-card" data-asset="${safe(item.symbol)}">
          <div class="crypto-card-heading">
            ${item.image ? `<img src="${safe(item.image)}" alt="" width="28" height="28" loading="lazy">` : ""}
            <div>
              <strong>${safe(item.name)}</strong>
              <small>${safe(item.symbol)}</small>
            </div>
          </div>
          <div class="crypto-card-price">${formatMoney(item.price)}</div>
          <div class="crypto-card-change ${item.change >= 0 ? "positive" : "negative"}">
            ${formatPercent(item.change)} <span>24h</span>
          </div>
          <div class="crypto-card-meta">
            <span>Market cap</span><strong>${formatCompact(item.marketCap)}</strong>
          </div>
          <div class="crypto-card-meta">
            <span>24h volume</span><strong>${formatCompact(item.volume)}</strong>
          </div>
        </article>
      `).join("");

      $$("[data-asset]", grid).forEach(card => {
        card.addEventListener("click", () => {
          const symbol = card.dataset.asset;
          selectChartAsset(symbol);
          changePage("global");
          const chart = byId("market-chart");
          chart?.scrollIntoView({ behavior: "smooth", block: "center" });
        });
      });
    }

    if (table) {
      const body = table.tBodies?.[0] || table;
      body.innerHTML = state.crypto.map((item, index) => `
        <tr>
          <td>${index + 1}</td>
          <td>${safe(item.name)}</td>
          <td>${safe(item.symbol)}</td>
          <td>${formatMoney(item.price)}</td>
          <td class="${item.change >= 0 ? "positive" : "negative"}">${formatPercent(item.change)}</td>
          <td>${formatCompact(item.marketCap)}</td>
          <td>${formatCompact(item.volume)}</td>
        </tr>
      `).join("");
    }
  }

  function updateTopQuotes() {
    const get = symbol => state.crypto.find(item => item.symbol === symbol);

    const btc = get("BTC");
    const eth = get("ETH");

    if (btc) {
      setText("top-btc-price", formatMoney(btc.price));
      setText("btc-price", formatMoney(btc.price));
      setText("top-btc-change", formatPercent(btc.change));
    }

    if (eth) {
      setText("top-eth-price", formatMoney(eth.price));
      setText("eth-price", formatMoney(eth.price));
      setText("top-eth-change", formatPercent(eth.change));
    }

    const usdEur = state.rates.EUR ? 1 / state.rates.EUR : null;
    const usdGbp = state.rates.GBP ? 1 / state.rates.GBP : null;

    if (usdEur) setText("top-eur-price", D.number(usdEur, 4));
    if (usdGbp) setText("top-gbp-price", D.number(usdGbp, 4));

    renderTicker();
  }

  function renderRates() {
    const list = byId("currency-list");
    const table = byId("fx-table");
    if (!state.rates || !Object.keys(state.rates).length) return;

    const preferred = ["EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "PLN", "CNY"];

    const rows = preferred
      .filter(code => Number.isFinite(Number(state.rates[code])))
      .map(code => ({
        code,
        rate: Number(state.rates[code])
      }));

    if (list) {
      list.innerHTML = rows.map(item => `
        <div class="currency-row">
          <strong>${item.code}</strong>
          <span>${D.number(item.rate, 4)}</span>
        </div>
      `).join("");
    }

    if (table) {
      const body = table.tBodies?.[0] || table;
      body.innerHTML = rows.map(item => `
        <tr>
          <td>USD</td>
          <td>${item.code}</td>
          <td>${D.number(item.rate, 4)}</td>
          <td>${D.number(1 / item.rate, 4)}</td>
        </tr>
      `).join("");
    }

    setSource("fx-source", "Source: European Central Bank reference rates via Frankfurter · Updated daily");
  }

  async function runConverter() {
    const amount = Number(byId("convert-amount")?.value || 1);
    const from = byId("convert-from")?.value || "USD";
    const to = byId("convert-to")?.value || "EUR";
    const output = byId("convert-result");

    if (!output) return;

    output.textContent = "Calculating…";

    try {
      const result = await D.convert(amount, from, to);
      output.textContent = result == null
        ? "Rate unavailable"
        : `${D.number(amount, 2)} ${from} = ${D.number(result, 4)} ${to}`;
    } catch (error) {
      console.error(error);
      output.textContent = "Conversion unavailable";
    }
  }

  function initConverter() {
    byId("convert-button")?.addEventListener("click", runConverter);

    byId("swap-currencies")?.addEventListener("click", () => {
      const from = byId("convert-from");
      const to = byId("convert-to");
      if (!from || !to) return;

      const previous = from.value;
      from.value = to.value;
      to.value = previous;
      runConverter();
    });

    ["convert-amount", "convert-from", "convert-to"].forEach(id => {
      byId(id)?.addEventListener("change", runConverter);
    });
  }

  function populateSelect(select, items, selected) {
    if (!select) return;

    select.innerHTML = items.map(item => `
      <option value="${safe(item.code)}">${safe(item.name)} (${safe(item.code)})</option>
    `).join("");

    if (selected) select.value = selected;
  }

  async function loadCountries() {
    state.countries = await D.getCountryList();

    const select = byId("country-select");
    if (select) {
      populateSelect(select, state.countries, "USA");
      select.addEventListener("change", () => {
        window.ArchiveGlobe?.showCountry(select.value);
      }, { once: true });
    }

    const top = byId("top-countries");
    if (top) {
      const selected = ["USA", "CHN", "DEU", "JPN", "IND", "GBR", "FRA", "BRA"];
      top.innerHTML = selected.map(code => {
        const country = state.countries.find(item => item.code === code);
        if (!country) return "";

        return `
          <button type="button" class="country-row" data-country="${code}">
            <span>${safe(country.name)}</span>
            <span>${code}</span>
          </button>
        `;
      }).join("");

      $$("[data-country]", top).forEach(button => {
        button.addEventListener("click", () => {
          changePage("countries");
          const code = button.dataset.country;
          if (select) select.value = code;
          window.ArchiveGlobe?.showCountry(code);
        });
      });
    }

    renderRegionList();
    renderCountryDirectory();
  }

  function renderRegionList() {
    const node = byId("region-list");
    if (!node || !state.countries.length) return;

    const counts = new Map();
    state.countries.forEach(country => {
      const region = country.region || "Other";
      counts.set(region, (counts.get(region) || 0) + 1);
    });

    node.innerHTML = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([region, count]) => `
        <div class="region-row">
          <span>${safe(region)}</span>
          <strong>${count}</strong>
        </div>
      `).join("");
  }

  function renderCountryDirectory() {
    const node = byId("economy-regions");
    if (!node) return;

    const regions = new Map();
    state.countries.forEach(country => {
      const key = country.region || "Other";
      if (!regions.has(key)) regions.set(key, []);
      regions.get(key).push(country);
    });

    node.innerHTML = [...regions.entries()].map(([region, countries]) => `
      <section class="region-section">
        <h3>${safe(region)}</h3>
        <div class="region-countries">
          ${countries.slice(0, 35).map(country => `
            <button type="button" data-country="${safe(country.code)}">
              ${safe(country.name)}
            </button>
          `).join("")}
        </div>
      </section>
    `).join("");

    $$("[data-country]", node).forEach(button => {
      button.addEventListener("click", () => {
        changePage("countries");
        const select = byId("country-select");
        if (select) select.value = button.dataset.country;
        window.ArchiveGlobe?.showCountry(button.dataset.country);
      });
    });
  }

  function drawChart(canvas, points, color = "#c5a15b") {
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, Math.floor(rect.width || 600));
    const height = Math.max(180, Math.floor(rect.height || 260));
    const ratio = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = width * ratio;
    canvas.height = height * ratio;

    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, width, height);

    const valid = points.filter(p => Number.isFinite(p.value));
    if (valid.length < 2) {
      ctx.fillStyle = "rgba(210,190,150,.7)";
      ctx.font = "13px sans-serif";
      ctx.fillText("Historical data unavailable", 18, 30);
      return;
    }

    const values = valid.map(p => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const spread = max - min || Math.abs(max) * 0.01 || 1;

    const pad = { top: 18, right: 18, bottom: 24, left: 18 };
    const chartWidth = width - pad.left - pad.right;
    const chartHeight = height - pad.top - pad.bottom;

    const x = index => pad.left + index / (valid.length - 1) * chartWidth;
    const y = value => pad.top + (max - value) / spread * chartHeight;

    ctx.strokeStyle = "rgba(200,175,125,.12)";
    ctx.lineWidth = 1;

    for (let i = 0; i < 4; i++) {
      const gy = pad.top + i * chartHeight / 3;
      ctx.beginPath();
      ctx.moveTo(pad.left, gy);
      ctx.lineTo(width - pad.right, gy);
      ctx.stroke();
    }

    const gradient = ctx.createLinearGradient(0, pad.top, 0, height);
    gradient.addColorStop(0, "rgba(197,161,91,.25)");
    gradient.addColorStop(1, "rgba(197,161,91,0)");

    ctx.beginPath();
    valid.forEach((point, index) => {
      const px = x(index);
      const py = y(point.value);
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.lineTo(x(valid.length - 1), height - pad.bottom);
    ctx.lineTo(x(0), height - pad.bottom);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.beginPath();
    valid.forEach((point, index) => {
      const px = x(index);
      const py = y(point.value);
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    canvas._archivePoints = valid;
    canvas._archiveChart = { x, y, width, height, pad, color, min, max };
  }

  function addChartHover(canvas) {
    if (!canvas || canvas.dataset.hoverReady) return;
    canvas.dataset.hoverReady = "true";

    const tooltip = document.createElement("div");
    tooltip.className = "archive-chart-tooltip";
    tooltip.style.cssText = [
      "position:absolute",
      "display:none",
      "z-index:5",
      "pointer-events:none",
      "padding:8px 10px",
      "background:#15120d",
      "border:1px solid rgba(197,161,91,.55)",
      "color:#ead8b4",
      "font:12px sans-serif",
      "border-radius:4px",
      "white-space:nowrap"
    ].join(";");

    const wrapper = canvas.parentElement;
    if (wrapper) {
      if (getComputedStyle(wrapper).position === "static") {
        wrapper.style.position = "relative";
      }
      wrapper.appendChild(tooltip);
    }

    canvas.addEventListener("mousemove", event => {
      const points = canvas._archivePoints;
      const chart = canvas._archiveChart;
      if (!points?.length || !chart) return;

      const rect = canvas.getBoundingClientRect();
      const localX = event.clientX - rect.left;
      const usable = rect.width - chart.pad.left - chart.pad.right;
      const index = Math.max(0, Math.min(
        points.length - 1,
        Math.round((localX - chart.pad.left) / usable * (points.length - 1))
      ));

      const point = points[index];
      const date = new Date(point.time);
      tooltip.textContent =
        `${date.toLocaleString()} · ${D.money(point.value, "USD", 2)}`;

      tooltip.style.display = "block";
      tooltip.style.left = `${Math.min(
        Math.max(4, localX + 12),
        rect.width - 210
      )}px`;
      tooltip.style.top = `${Math.max(4, event.clientY - rect.top - 38)}px`;
    });

    canvas.addEventListener("mouseleave", () => {
      tooltip.style.display = "none";
    });
  }

  async function selectChartAsset(symbol) {
    const normalized = String(symbol).toUpperCase();
    const asset = ASSETS[normalized] || ASSETS.BTC;

    state.chartAsset = asset.symbol;

    setText("chart-icon", asset.symbol);
    setText("chart-price", "Loading…");
    setText("chart-change", "—");

    const current = state.crypto.find(item => item.symbol === asset.symbol);
    if (current) {
      setText("chart-price", formatMoney(current.price));
      setText("chart-change", formatPercent(current.change));
    }

    const points = await D.getHistory(asset.symbol, state.chartDays);
    state.chartHistory = points;

    drawChart(byId("market-chart"), points, asset.color);
    addChartHover(byId("market-chart"));

    setText("chart-start", points.length
      ? new Date(points[0].time).toLocaleDateString()
      : "—");
    setText("chart-end", points.length
      ? new Date(points[points.length - 1].time).toLocaleDateString()
      : "—");

    setSource("chart-source", "Source: CoinGecko · Historical market data");
    const empty = byId("chart-empty");
    if (empty) empty.hidden = points.length > 1;
  }

  function initChartControls() {
    const tabs = byId("chart-tabs");
    const periods = byId("chart-periods");

    if (tabs) {
      tabs.addEventListener("click", event => {
        const button = event.target.closest("[data-asset], button");
        if (!button) return;

        const value = button.dataset.asset || button.dataset.symbol;
        if (value && ASSETS[value.toUpperCase()]) {
          $$(".active", tabs).forEach(item => item.classList.remove("active"));
          button.classList.add("active");
          selectChartAsset(value);
        }
      });
    }

    if (periods) {
      periods.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (!button) return;

        const value = button.dataset.days ||
          button.dataset.period ||
          button.textContent.trim().toLowerCase();

        const days = ({
          "1d": 1, "1w": 7, "1m": 30, "3m": 90, "1y": 365,
          "1 day": 1, "1 week": 7, "1 month": 30,
          "3 months": 90, "1 year": 365
        })[String(value).toLowerCase()] || Number(value) || 7;

        state.chartDays = days;
        $$(".active", periods).forEach(item => item.classList.remove("active"));
        button.classList.add("active");
        selectChartAsset(state.chartAsset);
      });
    }
  }

  function renderWorldStats(world) {
    if (!world) return;

    setText("world-gdp", world.gdp == null ? "—" : formatMoney(world.gdp, 0));
    setText("world-population", world.population == null ? "—" : formatCompact(world.population));
    setText("world-trade", world.trade == null ? "—" : formatPercent(world.trade));
    setText("world-inflation", world.inflation == null ? "—" : formatPercent(world.inflation));
    setText("world-growth", world.growth == null ? "—" : formatPercent(world.growth));

    setSource(
      "world-source",
      world.year
        ? `Source: World Bank · Latest available data, up to ${world.year}`
        : "Source: World Bank · Data unavailable"
    );
  }

  function renderIndexDirectory() {
    const directory = byId("exchange-directory");
    const table = byId("indices-table");

    const exchanges = [
      ["NYSE", "New York Stock Exchange", "United States"],
      ["NASDAQ", "NASDAQ", "United States"],
      ["SSE", "Shanghai Stock Exchange", "China"],
      ["Euronext", "Euronext", "Europe"],
      ["TSE", "Tokyo Stock Exchange", "Japan"],
      ["LSE", "London Stock Exchange", "United Kingdom"],
      ["HKEX", "Hong Kong Exchanges", "Hong Kong"],
      ["SIX", "SIX Swiss Exchange", "Switzerland"],
      ["NSE", "National Stock Exchange", "India"],
      ["B3", "B3 — Brasil Bolsa Balcão", "Brazil"],
      ["TSX", "Toronto Stock Exchange", "Canada"],
      ["ASX", "Australian Securities Exchange", "Australia"]
    ];

    if (directory) {
      directory.innerHTML = exchanges.map(exchange => `
        <div class="exchange-row">
          <strong>${exchange[0]}</strong>
          <span>${exchange[1]}</span>
          <small>${exchange[2]}</small>
        </div>
      `).join("");
    }

    if (table) {
      const body = table.tBodies?.[0] || table;
      const indices = [
        ["S&P 500", "United States", "—"],
        ["NASDAQ Composite", "United States", "—"],
        ["Dow Jones", "United States", "—"],
        ["DAX", "Germany", "—"],
        ["FTSE 100", "United Kingdom", "—"],
        ["CAC 40", "France", "—"],
        ["Nikkei 225", "Japan", "—"],
        ["Hang Seng", "Hong Kong", "—"],
        ["Shanghai Composite", "China", "—"],
        ["S&P/ASX 200", "Australia", "—"],
        ["Nifty 50", "India", "—"],
        ["MOEX Russia", "Russia", "—"]
      ];

      body.innerHTML = indices.map(row => `
        <tr><td>${row[0]}</td><td>${row[1]}</td><td>${row[2]}</td></tr>
      `).join("");
    }
  }

  function renderAnalytics() {
    const node = byId("analytics-grid");
    if (!node) return;

    const cards = [
      ["Global markets", "Market indices and exchanges", "stocks"],
      ["Digital assets", "Cryptocurrency market overview", "crypto"],
      ["Foreign exchange", "Major currency reference rates", "currencies"],
      ["Commodities", "Gold, energy and raw materials", "commodities"],
      ["Country profiles", "GDP, population and inflation", "countries"],
      ["Economic indicators", "Global macroeconomic data", "economy"]
    ];

    node.innerHTML = cards.map(([title, description, page]) => `
      <button type="button" class="analytics-card" data-open-page="${page}">
        <strong>${title}</strong>
        <span>${description}</span>
      </button>
    `).join("");

    $$("[data-open-page]", node).forEach(button => {
      button.addEventListener("click", () => changePage(button.dataset.openPage));
    });
  }

  function renderCommodities() {
    const items = [
      ["Gold", "XAU", "Precious metal"],
      ["Silver", "XAG", "Precious metal"],
      ["Crude Oil WTI", "CL", "Energy"],
      ["Brent Crude", "BZ", "Energy"],
      ["Natural Gas", "NG", "Energy"],
      ["Copper", "HG", "Industrial metal"],
      ["Platinum", "PL", "Precious metal"],
      ["Wheat", "ZW", "Agriculture"]
    ];

    const grid = byId("commodity-grid");
    const table = byId("commodity-table");

    if (grid) {
      grid.innerHTML = items.map(item => `
        <article class="commodity-card">
          <strong>${item[0]}</strong>
          <span>${item[1]}</span>
          <small>${item[2]}</small>
          <b>Market quote unavailable</b>
        </article>
      `).join("");
    }

    if (table) {
      const body = table.tBodies?.[0] || table;
      body.innerHTML = items.map(item => `
        <tr><td>${item[0]}</td><td>${item[1]}</td><td>—</td><td>—</td></tr>
      `).join("");
    }
  }

  function renderNewsFallback() {
    const message = `
      <article class="news-item">
        <strong>Global economic data</strong>
        <p>Use the country and economy sections to explore the latest available official indicators.</p>
        <small>Source: World Bank</small>
      </article>
      <article class="news-item">
        <strong>Foreign exchange reference rates</strong>
        <p>Currency rates are reference values and may differ from live trading prices.</p>
        <small>Source: European Central Bank</small>
      </article>
      <article class="news-item">
        <strong>Cryptocurrency markets</strong>
        <p>Digital asset prices and market statistics are refreshed from public market data.</p>
        <small>Source: CoinGecko</small>
      </article>
    `;

    ["news-list", "full-news-list"].forEach(id => {
      const node = byId(id);
      if (node) node.innerHTML = message;
    });
  }

  function installExpandableStats() {
    const style = document.createElement("style");
    style.id = "archive-expand-style";
    style.textContent = `
      .archive-detail-overlay {
        position: fixed; inset: 0; z-index: 99999;
        display: none; align-items: center; justify-content: center;
        padding: 22px; background: rgba(0,0,0,.82);
        backdrop-filter: blur(7px);
      }
      .archive-detail-overlay.open { display: flex; }
      .archive-detail-window {
        width: min(920px, 96vw); max-height: 88vh; overflow: auto;
        padding: 26px; color: #e8dcc5;
        background: #100e0a; border: 1px solid rgba(190,151,83,.55);
        box-shadow: 0 18px 70px rgba(0,0,0,.65);
      }
      .archive-detail-head {
        display: flex; align-items: center; justify-content: space-between;
        gap: 20px; margin-bottom: 20px;
      }
      .archive-detail-head h2 {
        margin: 0; color: #d6b36f; font-size: 20px;
      }
      .archive-detail-close {
        border: 1px solid rgba(190,151,83,.5); background: transparent;
        color: #e8dcc5; padding: 8px 13px; cursor: pointer;
      }
      .archive-detail-content {
        color: #c9bda7; line-height: 1.7;
      }
      .archive-detail-content canvas {
        display: block; width: 100%; height: 300px; margin: 16px 0;
      }
      .archive-expand-hint {
        display: inline-block; margin-left: 8px;
        color: #b89a60; font-size: 10px; opacity: .8;
      }
      .archive-expand-trigger { cursor: pointer; }
      .archive-expand-trigger:focus-visible {
        outline: 1px solid #c5a15b; outline-offset: 3px;
      }
    `;
    document.head.appendChild(style);

    const overlay = document.createElement("div");
    overlay.className = "archive-detail-overlay";
    overlay.innerHTML = `
      <section class="archive-detail-window" role="dialog" aria-modal="true" aria-labelledby="archive-detail-title">
        <header class="archive-detail-head">
          <h2 id="archive-detail-title">Statistics</h2>
          <button class="archive-detail-close" type="button">Close ✕</button>
        </header>
        <div class="archive-detail-content" id="archive-detail-content"></div>
      </section>
    `;
    document.body.appendChild(overlay);

    const close = () => overlay.classList.remove("open");

    $(".archive-detail-close", overlay).addEventListener("click", close);
    overlay.addEventListener("click", event => {
      if (event.target === overlay) close();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") close();
    });

    function openDetails(title, content) {
      setText("archive-detail-title", title);
      const body = byId("archive-detail-content");
      body.innerHTML = content;
      overlay.classList.add("open");
    }

    const candidates = [
      ".stat-card", ".metric-card", ".world-stat",
      ".country-stat", ".index-card", ".crypto-card",
      ".commodity-card", ".currency-card"
    ];

    candidates.forEach(selector => {
      $$(selector).forEach(card => {
        if (card.closest(".archive-detail-overlay")) return;

        card.classList.add("archive-expand-trigger");
        card.setAttribute("tabindex", "0");
        card.setAttribute("role", "button");
        card.setAttribute("aria-label", "Open detailed statistics");

        const activate = () => {
          const title = card.querySelector("h1,h2,h3,h4,strong")?.textContent?.trim()
            || "Detailed statistics";

          const details = card.innerText
            .split("\n")
            .map(line => line.trim())
            .filter(Boolean)
            .map(line => `<p>${safe(line)}</p>`)
            .join("");

          openDetails(title, `
            <p>Expanded view</p>
            ${details}
            <p>For more historical context, use the market chart and period controls on the main page.</p>
          `);
        };

        card.addEventListener("click", event => {
          if (event.target.closest("a,button,select,input")) return;
          activate();
        });

        card.addEventListener("keydown", event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            activate();
          }
        });
      });
    });

    window.ArchiveDetails = { open: openDetails, close };
  }

  async function refreshAll() {
    try {
      const [crypto, rates, world] = await Promise.all([
        D.getCrypto(),
        D.getRates("USD"),
        D.getWorld()
      ]);

      state.crypto = crypto;
      state.rates = rates.rates || {};

      renderCrypto();
      updateTopQuotes();
      renderRates();
      renderWorldStats(world);

      setText("last-updated", `Updated ${new Date().toLocaleTimeString()}`);
    } catch (error) {
      console.error("Archive refresh failed:", error);
      showToast("Some market data could not be updated");
    }
  }

  function initCountrySelect() {
    const select = byId("country-select");
    if (!select) return;

    select.addEventListener("change", () => {
      window.ArchiveGlobe?.showCountry(select.value);
    });
  }

  function initChartResize() {
    const canvas = byId("market-chart");
    if (!canvas || !("ResizeObserver" in window)) return;

    const observer = new ResizeObserver(() => {
      if (state.chartHistory.length) {
        const asset = ASSETS[state.chartAsset] || ASSETS.BTC;
        drawChart(canvas, state.chartHistory, asset.color);
      }
    });

    observer.observe(canvas.parentElement || canvas);
  }

  async function init() {
    initNavigation();
    initConverter();
    initChartControls();
    initCountrySelect();

    renderIndexDirectory();
    renderAnalytics();
    renderCommodities();
    renderNewsFallback();
    installExpandableStats();

    await Promise.allSettled([
      loadCountries(),
      refreshAll()
    ]);

    await selectChartAsset("BTC");
    initChartResize();

    // Public data sources update at different speeds.
    setInterval(refreshAll, 60000);
    setInterval(() => {
      D.getRates("USD").then(result => {
        state.rates = result.rates || {};
        renderRates();
        updateTopQuotes();
      }).catch(console.warn);
    }, 900000);

    window.addEventListener("resize", () => {
      if (state.chartHistory.length) {
        const asset = ASSETS[state.chartAsset] || ASSETS.BTC;
        drawChart(byId("market-chart"), state.chartHistory, asset.color);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.ArchiveApp = {
    refresh: refreshAll,
    changePage,
    selectChartAsset,
    state
  };
})();
