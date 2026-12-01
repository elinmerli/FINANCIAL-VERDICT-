"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];

  const state = {
    crypto: [],
    countries: [],
    economy: null,
    rates: null
  };

  const number = (value, digits = 2) => {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }

    return Number(value).toLocaleString("en-US", {
      maximumFractionDigits: digits
    });
  };

  const money = (value, digits = 2) =>
    value == null ? "—" : "$" + number(value, digits);

  const percent = value => {
    if (value == null || !Number.isFinite(Number(value))) return "—";
    const n = Number(value);
    return `${n > 0 ? "+" : ""}${number(n)}%`;
  };

  const escapeHTML = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  function setText(selector, value) {
    const node = $(selector);
    if (node) node.textContent = value;
  }

  function renderEconomy(data) {
    state.economy = data;

    const gdp = data?.gdp;
    const population = data?.population;

    setText(
      "#metric-gdp",
      gdp?.value ? `$${number(gdp.value / 1e12)}T` : "—"
    );
    setText(
      "#metric-population",
      population?.value ? `${number(population.value / 1e9, 2)}B` : "—"
    );
    setText("#metric-inflation", percent(data?.inflation?.value));
    setText("#metric-growth", percent(data?.growth?.value));
    setText("#metric-trade", percent(data?.trade?.value));

    setText(
      "#metric-gdp-year",
      gdp?.year ? `Nominal · USD · ${gdp.year}` : "Nominal · USD"
    );

    const years = Object.values(data || {})
      .map(item => item?.year)
      .filter(Boolean);

    setText(
      "#economy-updated",
      years.length
        ? `World Bank · latest observations: ${[...new Set(years)].join(", ")}`
        : "World Bank · data unavailable"
    );

    setText(
      "#strip-gdp",
      gdp?.value ? `$${number(gdp.value / 1e12)}T` : "—"
    );
  }

  function renderCrypto() {
    const cards = state.crypto.slice(0, 8);

    // The overview and crypto page have their own card containers.
    const containers = $$("#crypto-cards");

    containers.forEach(container => {
      const page = container.closest(".page");
      const isOverview = page?.dataset.page === "overview";
      const list = isOverview ? cards.slice(0, 4) : cards;

      container.innerHTML = list.map(coin => {
        const change = Number(coin.price_change_percentage_24h);
        const direction = change >= 0 ? "positive" : "negative";

        return `
          <article class="data-card">
            <div class="card-top">
              <span class="asset-symbol">${escapeHTML(coin.symbol.toUpperCase())}</span>
              <span class="muted">${escapeHTML(coin.name)}</span>
            </div>
            <div class="asset-price">${money(coin.current_price)}</div>
            <div class="asset-change ${direction}">
              ${percent(coin.price_change_percentage_24h)}
              <span>24H</span>
            </div>
            <div class="card-foot">Market cap ${money(coin.market_cap, 0)}</div>
          </article>
        `;
      }).join("");
    });

    const body = $("#crypto-table-body");

    if (body) {
      body.innerHTML = state.crypto.map((coin, index) => {
        const change = Number(coin.price_change_percentage_24h);
        const direction = change >= 0 ? "positive" : "negative";

        return `
          <tr>
            <td>${index + 1}</td>
            <td><strong>${escapeHTML(coin.name)}</strong></td>
            <td>${escapeHTML(coin.symbol.toUpperCase())}</td>
            <td>${money(coin.current_price)}</td>
            <td class="${direction}">${percent(coin.price_change_percentage_24h)}</td>
            <td>${money(coin.total_volume, 0)}</td>
            <td>${money(coin.market_cap, 0)}</td>
          </tr>
        `;
      }).join("");
    }

    const btc = state.crypto.find(coin => coin.symbol.toLowerCase() === "btc");
    const eth = state.crypto.find(coin => coin.symbol.toLowerCase() === "eth");

    setText("#strip-btc", btc ? money(btc.current_price) : "—");
    setText("#strip-eth", eth ? money(eth.current_price) : "—");
    setText("#crypto-status", "CoinGecko · market data · public API");
  }

  function renderCountries() {
    const body = $("#country-table-body");
    const top = $("#top-countries-list");

    if (body) {
      body.innerHTML = state.countries.map((country, index) => `
        <tr>
          <td>${index + 1}</td>
          <td><strong>${escapeHTML(country.name)}</strong></td>
          <td>${money(country.value, 0)}</td>
          <td>${escapeHTML(country.year)}</td>
        </tr>
      `).join("");
    }

    if (top) {
      top.innerHTML = state.countries.slice(0, 8).map((country, index) => `
        <div class="ranking-row">
          <span>${index + 1}</span>
          <strong>${escapeHTML(country.name)}</strong>
          <span>$${number(country.value / 1e12)}T</span>
        </div>
      `).join("");
    }
  }

  function renderForex(rates) {
    state.rates = rates;

    const body = $("#forex-table-body");
    if (!body) return;

    const rows = Object.entries(rates.rates || {});

    body.innerHTML = rows.map(([currency, value]) => `
      <tr>
        <td><strong>${escapeHTML(rates.base)}/${escapeHTML(currency)}</strong></td>
        <td>${number(value, 5)}</td>
        <td>${escapeHTML(rates.date || "—")}</td>
      </tr>
    `).join("");

    setText(
      "#forex-source",
      `Frankfurter · ECB reference rates · ${rates.date}. Not live trading quotes.`
    );

    setText(
      "#strip-eur",
      rates.rates?.USD ? `1 EUR = ${number(rates.rates.USD, 4)} USD` : "—"
    );
  }

  async function loadEconomy() {
    try {
      const data = await ArchiveData.getWorldEconomy();
      renderEconomy(data);
    } catch (error) {
      console.error("Economy data:", error);
      setText("#economy-updated", "World Bank data temporarily unavailable");
    }
  }

  async function loadCrypto() {
    try {
      state.crypto = await ArchiveData.getCryptoMarkets();
      renderCrypto();
    } catch (error) {
      console.error("Crypto data:", error);
      setText("#crypto-status", "Crypto data temporarily unavailable");
    }
  }

  async function loadCountries() {
    try {
      state.countries = await ArchiveData.getCountriesGDP();
      renderCountries();
    } catch (error) {
      console.error("Country GDP data:", error);
    }
  }

  async function loadForex(base = "EUR") {
    try {
      const rates = await ArchiveData.getExchangeRates(base);
      renderForex(rates);
    } catch (error) {
      console.error("Forex data:", error);
      const body = $("#forex-table-body");
      if (body) {
        body.innerHTML = '<tr><td colspan="3">Reference rates temporarily unavailable.</td></tr>';
      }
      setText("#forex-source", "Source unavailable");
    }
  }

  function setExchangeDirectory() {
    const config = window.ArchiveConfig;
    const body = $("#exchange-table-body");
    const overview = $("#overview-exchange-body");

    if (!body || !overview) return;

    const rows = config.exchanges;

    overview.innerHTML = rows.slice(0, 8).map(item => `
      <tr>
        <td><strong>${escapeHTML(item.name)}</strong></td>
        <td>${escapeHTML(item.region)}</td>
        <td>${escapeHTML(item.symbol)}</td>
        <td>—</td>
        <td>—</td>
        <td><span class="data-status">Not connected</span></td>
      </tr>
    `).join("");

    function renderDirectory(region = "all", query = "") {
      const filtered = rows.filter(item => {
        const matchesRegion = region === "all" || item.region === region;
        const text = `${item.name} ${item.symbol} ${item.region}`.toLowerCase();
        return matchesRegion && text.includes(query.toLowerCase());
      });

      body.innerHTML = filtered.map(item => `
        <tr>
          <td><strong>${escapeHTML(item.name)}</strong></td>
          <td>${escapeHTML(item.symbol)}</td>
          <td>${escapeHTML(item.region)}</td>
          <td>—</td>
          <td>—</td>
          <td><span class="data-status">Provider not connected</span></td>
          <td>
            <button class="table-expand" data-expand="${escapeHTML(item.symbol)}"
              aria-expanded="false" aria-label="Show details">+</button>
          </td>
        </tr>
        <tr class="detail-row" id="detail-${escapeHTML(item.symbol)}" hidden>
          <td colspan="7">
            <div class="detail-content">
              <strong>${escapeHTML(item.name)} · ${escapeHTML(item.symbol)}</strong>
              <p>Market price and daily change are not available because a licensed exchange feed has not been configured.</p>
              <p>Once connected, this panel can show last price, previous close, session high/low, trading volume and historical performance.</p>
            </div>
          </td>
        </tr>
      `).join("");

      body.querySelectorAll("[data-expand]").forEach(button => {
        button.addEventListener("click", () => {
          const symbol = button.dataset.expand;
          const detail = document.getElementById(`detail-${symbol}`);
          if (!detail) return;

          detail.hidden = !detail.hidden;
          button.textContent = detail.hidden ? "+" : "−";
          button.setAttribute("aria-expanded", String(!detail.hidden));
        });
      });
    }

    let selectedRegion = "all";
    let query = "";

    $$("[data-region]").forEach(button => {
      button.addEventListener("click", () => {
        selectedRegion = button.dataset.region;
        $$("[data-region]").forEach(other =>
          other.classList.toggle("active", other === button)
        );
        renderDirectory(selectedRegion, query);
      });
    });

    const search = $("#global-search");
    search?.addEventListener("input", () => {
      query = search.value.trim();
      renderDirectory(selectedRegion, query);
    });

    renderDirectory();
  }

  async function loadAll() {
    setText("#data-status", "UPDATING");
    setText("#footer-status", "UPDATING");

    await Promise.allSettled([
      loadEconomy(),
      loadCrypto(),
      loadCountries()
    ]);

    setText("#data-status", "CONNECTED");
    setText("#footer-status", "PARTIAL FEEDS");
  }

  function init() {
    setExchangeDirectory();

    $("#forex-base")?.addEventListener("change", event => {
      loadForex(event.target.value);
    });

    loadAll();
    loadForex("EUR");
  }

  window.ArchiveAnalytics = Object.freeze({
    init,
    loadAll,
    loadForex,
    loadEconomy,
    loadCrypto,
    loadCountries
  });
})();
