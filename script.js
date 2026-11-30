"use strict";

(() => {
  const D = window.ArchiveData;
  if (!D) {
    console.error("ArchiveData is missing. Check data.js");
    return;
  }

  const $ = id => document.getElementById(id);

  let rates = null;
  let activeAsset = "BTC";
  let activePeriod = 1;
  let chartData = [];

  const assets = {
    BTC: { name: "Bitcoin", icon: "₿", pair: "BTCUSDT" },
    ETH: { name: "Ethereum", icon: "Ξ", pair: "ETHUSDT" },
    SP500: { name: "S&P 500", icon: "S", pair: null },
    GOLD: { name: "Gold", icon: "Au", pair: null },
    OIL: { name: "Crude Oil", icon: "O", pair: null },
    FOREX: { name: "Forex", icon: "$", pair: null }
  };

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value ?? "—";
  }

  function setHTML(id, value) {
    const element = $(id);
    if (element) element.innerHTML = value;
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function toast(message) {
    const element = $("toast");
    if (!element) return;

    element.textContent = message;
    element.classList.add("show");

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
      element.classList.remove("show");
    }, 2600);
  }

  function setChange(id, value) {
    const element = $(id);
    if (!element) return;

    element.textContent = D.percent(value);
    element.classList.remove("positive", "negative");

    if (Number(value) > 0) element.classList.add("positive");
    if (Number(value) < 0) element.classList.add("negative");
  }

  // NAVIGATION

  function navigate(page) {
    const target = $("page-" + page);

    if (!target) {
      toast("This section could not be found.");
      return;
    }

    document.querySelectorAll(".page-view").forEach(section => {
      section.classList.toggle("active", section === target);
    });

    document.querySelectorAll(".nav-item").forEach(button => {
      button.classList.toggle("active", button.dataset.page === page);
    });

    if (page === "countries") {
      loadCountry($("country-select")?.value || "USA");
    }

    if (page === "economy") loadEconomy();
    if (page === "stocks") loadMarketDirectory();
    if (page === "crypto") loadCrypto();
    if (page === "commodities") loadCommodities();
    if (page === "currencies") loadCurrencies();
    if (page === "news") loadNews(true);

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-page]");
    if (!button) return;

    event.preventDefault();
    navigate(button.dataset.page);
  });

  // CLOCK

  function updateClock() {
    setText("clock", new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    }));
  }

  function updateTimestamp() {
    setText(
      "last-updated",
      "Last refreshed · " + new Date().toLocaleTimeString()
    );
  }

  // CHART

  function drawChart(points) {
    const canvas = $("market-chart");
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = Math.max(canvas.clientWidth, 300);
    const height = Math.max(canvas.clientHeight, 180);
    const ratio = window.devicePixelRatio || 1;

    canvas.width = width * ratio;
    canvas.height = height * ratio;

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const valid = points.filter(point =>
      Number.isFinite(point.price) &&
      Number.isFinite(point.time)
    );

    const empty = $("chart-empty");

    if (valid.length < 2) {
      if (empty) empty.hidden = false;
      setText("chart-start", "—");
      setText("chart-end", "—");
      return;
    }

    if (empty) empty.hidden = true;

    const values = valid.map(point => point.price);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const left = 12;
    const right = width - 12;
    const top = 14;
    const bottom = height - 12;

    ctx.strokeStyle = "rgba(191,157,99,.16)";
    ctx.lineWidth = 1;

    for (let i = 0; i <= 4; i++) {
      const y = top + (bottom - top) * i / 4;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
    }

    const coordinates = valid.map((point, index) => ({
      x: left + (right - left) * index / (valid.length - 1),
      y: bottom - ((point.price - min) / range) * (bottom - top)
    }));

    const gradient = ctx.createLinearGradient(0, top, 0, bottom);
    gradient.addColorStop(0, "rgba(205,160,83,.28)");
    gradient.addColorStop(1, "rgba(205,160,83,0)");

    ctx.beginPath();

    coordinates.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });

    ctx.lineTo(right, bottom);
    ctx.lineTo(left, bottom);
    ctx.closePath();

    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.beginPath();

    coordinates.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });

    ctx.strokeStyle = "#dfb56b";
    ctx.lineWidth = 2;
    ctx.shadowColor = "rgba(223,181,107,.35)";
    ctx.shadowBlur = 7;
    ctx.stroke();
    ctx.shadowBlur = 0;

    const last = coordinates[coordinates.length - 1];

    ctx.beginPath();
    ctx.arc(last.x, last.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#f4d18e";
    ctx.fill();

    setText("chart-start", new Date(valid[0].time).toLocaleDateString());
    setText("chart-end", new Date(valid[valid.length - 1].time).toLocaleDateString());
  }

  async function loadChart() {
    const asset = assets[activeAsset];

    setText("chart-icon", asset.icon);
    setText("chart-source", "Loading historical market data…");

    if (!asset.pair) {
      chartData = [];
      drawChart([]);
      setText(
        "chart-source",
        "Historical data for this instrument requires a connected market-data provider."
      );
      return;
    }

    try {
      chartData = await D.getCryptoHistory(asset.pair, activePeriod);
      drawChart(chartData);
      setText("chart-source", "Source: Binance · Historical market candles");
    } catch (error) {
      console.error("Chart error:", error);
      chartData = [];
      drawChart([]);
      setText("chart-source", "Historical data is temporarily unavailable.");
    }
  }

  async function updateChartQuote() {
    if (activeAsset !== "BTC" && activeAsset !== "ETH") {
      setText("chart-price", assets[activeAsset].name);
      setText("chart-change", "Provider required");
      return;
    }

    try {
      const list = await D.getCryptoTickers();
      const quote = list.find(item => item.symbol === activeAsset);

      if (!quote) throw new Error("Quote unavailable");

      setText("chart-price", D.money(quote.price));
      setChange("chart-change", quote.change);
    } catch {
      setText("chart-price", "Unavailable");
      setText("chart-change", "—");
    }
  }

  document.querySelectorAll("#chart-tabs [data-asset]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("#chart-tabs button").forEach(item => {
        item.classList.remove("active");
      });

      button.classList.add("active");
      activeAsset = button.dataset.asset;

      loadChart();
      updateChartQuote();
    });
  });

  document.querySelectorAll("#chart-periods [data-period]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("#chart-periods button").forEach(item => {
        item.classList.remove("active");
      });

      button.classList.add("active");

      activePeriod = button.dataset.period === "max"
        ? "max"
        : Number(button.dataset.period);

      loadChart();
    });
  });

  // CRYPTOCURRENCY

  async function loadCrypto() {
    try {
      const list = await D.getCryptoTickers();

      const btc = list.find(item => item.symbol === "BTC");
      const eth = list.find(item => item.symbol === "ETH");

      if (btc) {
        setText("top-btc", D.money(btc.price));
        setChange("top-btc-change", btc.change);
      }

      if (eth) {
        setText("top-eth", D.money(eth.price));
        setChange("top-eth-change", eth.change);
      }

      setHTML("crypto-grid", list.map(item => `
        <article class="asset-card">
          <h3>${escapeHTML(item.icon)} ${escapeHTML(item.name)}</h3>
          <strong>${D.money(item.price)}</strong>
          <p class="${item.change >= 0 ? "positive" : "negative"}">
            ${D.percent(item.change)} · 24h
          </p>
        </article>
      `).join(""));

      setHTML("crypto-table", list.map(item => `
        <tr>
          <td>${escapeHTML(item.name)} (${escapeHTML(item.symbol)})</td>
          <td>${D.money(item.price)}</td>
          <td class="${item.change >= 0 ? "positive" : "negative"}">
            ${D.percent(item.change)}
          </td>
          <td>${escapeHTML(item.source)}</td>
        </tr>
      `).join(""));

    } catch (error) {
      console.error("Crypto loading error:", error);
      setText("top-btc", "Unavailable");
      setText("top-eth", "Unavailable");
      setHTML("crypto-grid", "<p>Cryptocurrency data is temporarily unavailable.</p>");
    }
  }

  // CURRENCIES

  async function loadCurrencies() {
    try {
      rates = await D.getFxRates("EUR");

      const pairs = [
        ["EUR", "USD"],
        ["GBP", "USD"],
        ["USD", "JPY"],
        ["EUR", "GBP"],
        ["USD", "CHF"],
        ["USD", "CNY"],
        ["USD", "PLN"],
        ["AUD", "USD"],
        ["USD", "CAD"]
      ];

      function pairRate(from, to) {
        if (!rates[from] || !rates[to]) return null;
        return rates[to] / rates[from];
      }

      setHTML("currency-list", pairs.slice(0, 6).map(([from, to]) => {
        const rate = pairRate(from, to);

        return `
          <div>
            <span>${from}/${to}</span>
            <b>${rate === null ? "—" : D.number(rate, 4)}</b>
          </div>
        `;
      }).join(""));

      setHTML("fx-table", pairs.map(([from, to]) => {
        const rate = pairRate(from, to);

        return `
          <tr>
            <td>${from}/${to}</td>
            <td>${rate === null ? "—" : D.number(rate, 5)}</td>
            <td>Reference rate</td>
            <td>Frankfurter / ECB</td>
          </tr>
        `;
      }).join(""));

      setText(
        "fx-source",
        "Reference exchange rates · Frankfurter / European Central Bank. These are not tick-by-tick trading quotes."
      );

      calculateCurrency();

    } catch (error) {
      console.error("Currency loading error:", error);
      setText("fx-source", "Currency rates are temporarily unavailable.");
    }
  }

  function calculateCurrency() {
    if (!rates) return;

    const amount = Number($("convert-amount")?.value);
    const from = $("convert-from")?.value;
    const to = $("convert-to")?.value;

    if (!Number.isFinite(amount) || amount < 0) {
      setText("convert-result", "Please enter a valid amount.");
      return;
    }

    if (!rates[from] || !rates[to]) {
      setText("convert-result", "The selected currency is unavailable.");
      return;
    }

    const result = amount / rates[from] * rates[to];

    setText(
      "convert-result",
      `${D.number(amount)} ${from} = ${D.number(result)} ${to}`
    );
  }

  $("convert-button")?.addEventListener("click", calculateCurrency);
  $("convert-amount")?.addEventListener("input", calculateCurrency);
  $("convert-from")?.addEventListener("change", calculateCurrency);
  $("convert-to")?.addEventListener("change", calculateCurrency);

  $("swap-currencies")?.addEventListener("click", () => {
    const from = $("convert-from");
    const to = $("convert-to");

    if (!from || !to) return;

    const previous = from.value;
    from.value = to.value;
    to.value = previous;

    calculateCurrency();
  });

  // COUNTRY PROFILE

  async function loadCountry(code) {
    if (!code) return;

    setText("country-name", D.countries[code] || code);
    setText("country-source", "Loading official economic indicators…");

    setHTML(
      "country-stats",
      "<div><span>Economic indicators</span><b>Loading…</b></div>"
    );

    try {
      const country = await D.getCountry(code);

      const rows = [
        ["GDP", country.gdp, value => D.compactMoney(value.value)],
        ["GDP growth", country.growth, value => D.percent(value.value)],
        ["Inflation", country.inflation, value => D.percent(value.value)],
        ["Unemployment", country.unemployment, value => D.percent(value.value)],
        ["Population", country.population, value => D.number(value.value, 0)],
        ["GDP per capita", country.perCapita, value => D.money(value.value, 0)]
      ];

      setHTML("country-stats", rows.map(([label, item, format]) => `
        <div>
          <span>${label}${item?.year ? ` · ${item.year}` : ""}</span>
          <b>${item ? format(item) : "Not available"}</b>
        </div>
      `).join(""));

      setText(
        "country-source",
        "Source: World Bank Open Data. Latest available observations; indicator years may differ."
      );

    } catch (error) {
      console.error("Country loading error:", error);
      setText("country-source", "Country data could not be loaded. Please try again.");
    }
  }

  $("country-select")?.addEventListener("change", event => {
    loadCountry(event.target.value);
  });

  window.addEventListener("archive:country-selected", event => {
    const code = event.detail?.code;
    if (!code) return;

    const selector = $("country-select");

    if (selector) {
      let option = Array.from(selector.options).find(
        item => item.value === code
      );

      if (!option) {
        option = document.createElement("option");
        option.value = code;
        option.textContent = event.detail.name || code;
        selector.appendChild(option);
      }

      selector.value = code;
    }

    loadCountry(code);
  });

  // WORLD ECONOMY

  async function loadWorldSummary() {
    try {
      const world = await D.getWorldSummary();

      setText(
        "world-gdp",
        world.gdp ? D.compactMoney(world.gdp.value) : "—"
      );

      setText(
        "world-population",
        world.population
          ? D.number(world.population.value / 1e9, 2) + "B"
          : "—"
      );

      setText(
        "world-inflation",
        world.inflation ? D.percent(world.inflation.value) : "—"
      );

      setText(
        "world-growth",
        world.growth ? D.percent(world.growth.value) : "—"
      );

      setText("world-trade", "See regional data");
      setText("world-source", "World Bank · Latest available annual observations.");

    } catch (error) {
      console.error("World summary error:", error);
      setText("world-source", "World economic summary is temporarily unavailable.");
    }
  }

  async function loadRegions() {
    try {
      const regions = await D.getRegionalData();

      setHTML("region-list", regions.map(region => `
        <div>
          <span>${escapeHTML(region.name)}</span>
          <b>${region.gdp === null ? "—" : D.compactMoney(region.gdp)}</b>
        </div>
      `).join(""));

    } catch (error) {
      console.error("Regional data error:", error);
    }
  }

  async function loadTopCountries() {
    try {
      const countries = await D.getTopCountries();

      setHTML("top-countries", countries.map((country, index) => `
        <div class="table-row">
          <span>${index + 1}</span>
          <span>${escapeHTML(country.name)}</span>
          <span>${D.compactMoney(country.gdp)}</span>
        </div>
      `).join(""));

    } catch (error) {
      console.error("Country ranking error:", error);

      setHTML(
        "top-countries",
        '<div class="table-row"><span>—</span><span>Ranking unavailable</span><span>—</span></div>'
      );
    }
  }

  // ECONOMY PAGE

  async function loadEconomy() {
    const codes = [
      "USA", "CAN", "MEX", "DEU", "POL", "GBR", "FRA",
      "ITA", "ESP", "NLD", "CHE", "SWE", "NOR", "CHN",
      "JPN", "IND", "KOR", "BRA", "AUS", "ZAF"
    ];

    setHTML(
      "economy-table",
      "<tr><td colspan='6'>Loading official economic statistics…</td></tr>"
    );

    const results = await Promise.all(
      codes.map(async code => {
        try {
          return await D.getCountry(code);
        } catch {
          return {
            code,
            name: D.countries[code] || code
          };
        }
      })
    );

    setHTML("economy-table", results.map(country => `
      <tr>
        <td>${escapeHTML(country.name)}</td>
        <td>${country.gdp ? D.compactMoney(country.gdp.value) : "—"}</td>
        <td>${country.growth ? D.percent(country.growth.value) : "—"}</td>
        <td>${country.inflation ? D.percent(country.inflation.value) : "—"}</td>
        <td>${country.unemployment ? D.percent(country.unemployment.value) : "—"}</td>
        <td>${country.population ? D.number(country.population.value / 1e6, 1) + "M" : "—"}</td>
      </tr>
    `).join(""));

    const regions = [
      ["Europe", "European countries and the euro area"],
      ["North America", "United States, Canada and Mexico"],
      ["Asia", "China, Japan, India and Asian markets"],
      ["South America", "Brazil and Latin American economies"],
      ["Africa", "African national economies"],
      ["Oceania", "Australia, New Zealand and Pacific economies"]
    ];

    setHTML("economy-regions", regions.map(([name, description]) => `
      <article class="region-card">
        <h3>${name}</h3>
        <p>${description}</p>
      </article>
    `).join(""));
  }

  // STOCK EXCHANGES

  function loadMarketDirectory() {
    setHTML("exchange-directory", D.exchanges.map(exchange => `
      <article class="exchange-card">
        <b>${escapeHTML(exchange[1])}</b>
        <span>${escapeHTML(exchange[2])} · ${escapeHTML(exchange[3])}</span>
        <small>${escapeHTML(exchange[0])} · Exchange directory</small>
      </article>
    `).join(""));

    setHTML("indices-table", D.indices.map(index => `
      <tr>
        <td>${escapeHTML(index[0])}</td>
        <td>${escapeHTML(index[1])}</td>
        <td>${escapeHTML(index[2])}</td>
        <td>—</td>
        <td>—</td>
        <td>Live quote provider required</td>
      </tr>
    `).join(""));
  }

  // COMMODITIES

  function loadCommodities() {
    setHTML("commodity-grid", D.commodities.slice(0, 6).map(item => `
      <article class="asset-card">
        <h3>${escapeHTML(item[0])}</h3>
        <strong>—</strong>
        <p>${escapeHTML(item[2])} · Quote source required</p>
      </article>
    `).join(""));

    setHTML("commodity-table", D.commodities.map(item => `
      <tr>
        <td>${escapeHTML(item[0])}</td>
        <td>${escapeHTML(item[1])}</td>
        <td>${escapeHTML(item[2])}</td>
        <td>—</td>
        <td>Live quote provider required</td>
      </tr>
    `).join(""));
  }

  // NEWS

  async function loadNews(full = false) {
    const id = full ? "full-news-list" : "news-list";

    setText(id, "Loading international economic headlines…");

    try {
      const news = await D.getNews();

      if (!news.length) {
        setText(id, "No headlines are currently available.");
        return;
      }

      setHTML(id, news.map(item => `
        <article class="news-item">
          <div class="news-thumb">NEWS</div>
          <div>
            <a href="${escapeHTML(item.url)}"
               target="_blank"
               rel="noopener noreferrer">
              <b>${escapeHTML(item.title)}</b>
            </a>
            <small>
              ${escapeHTML(item.source)}
              ${item.date ? " · " + escapeHTML(item.date) : ""}
            </small>
          </div>
        </article>
      `).join(""));

    } catch (error) {
      console.error("News loading error:", error);
      setText(id, "News service is temporarily unavailable.");
    }
  }

  // SEARCH

  function initSearch() {
    const input = $("global-search");
    if (!input) return;

    input.addEventListener("keydown", event => {
      if (event.key !== "Enter") return;

      const query = input.value.trim().toLowerCase();
      if (!query) return;

      const match = Object.entries(D.countries).find(([code, name]) =>
        name.toLowerCase().includes(query) ||
        code.toLowerCase() === query
      );

      if (match) {
        navigate("countries");

        const selector = $("country-select");

        if (selector) {
          let option = Array.from(selector.options).find(
            item => item.value === match[0]
          );

          if (!option) {
            option = document.createElement("option");
            option.value = match[0];
            option.textContent = match[1];
            selector.appendChild(option);
          }

          selector.value = match[0];
        }

        loadCountry(match[0]);
        return;
      }

      if (query.includes("bitcoin") || query.includes("crypto")) {
        navigate("crypto");
      } else if (query.includes("gold") || query.includes("oil")) {
        navigate("commodities");
      } else if (
        query.includes("currency") ||
        query.includes("euro") ||
        query.includes("dollar")
      ) {
        navigate("currencies");
      } else if (
        query.includes("stock") ||
        query.includes("nasdaq") ||
        query.includes("exchange")
      ) {
        navigate("stocks");
      } else if (query.includes("news")) {
        navigate("news");
      } else {
        navigate("economy");
      }
    });
  }

  // REFRESH

  async function refreshLiveData() {
    await Promise.allSettled([
      loadCrypto(),
      loadCurrencies(),
      loadWorldSummary(),
      loadRegions(),
      loadTopCountries(),
      loadNews(false)
    ]);

    updateTimestamp();
  }

  // START

  function init() {
    initSearch();

    updateClock();
    setInterval(updateClock, 1000);

    loadChart();
    updateChartQuote();
    loadCountry("USA");
    loadMarketDirectory();
    loadCommodities();

    refreshLiveData();

    window.addEventListener("resize", () => {
      if (chartData.length) drawChart(chartData);
    });

    setInterval(() => {
      loadCrypto();
      updateChartQuote();
      updateTimestamp();
    }, 60000);

    setInterval(() => {
      loadCurrencies();
    }, 15 * 60 * 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
