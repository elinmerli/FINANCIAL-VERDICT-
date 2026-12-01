/* THE MONETARY ARCHIVE — MAIN APPLICATION */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  let state = null;
  let selectedCurrency = "USD";
  let archiveRows = [];
  let charts = {};
  let toastTimer = null;

  const currencyNames = {
    USD: "US Dollar",
    EUR: "Euro",
    GBP: "Pound Sterling",
    CHF: "Swiss Franc",
    JPY: "Japanese Yen",
    CAD: "Canadian Dollar",
    AUD: "Australian Dollar",
    CNY: "Chinese Yuan",
    INR: "Indian Rupee",
    BRL: "Brazilian Real",
    PLN: "Polish Zloty",
    SEK: "Swedish Krona",
    NOK: "Norwegian Krone",
    DKK: "Danish Krone",
    CZK: "Czech Koruna",
    HUF: "Hungarian Forint",
    KRW: "South Korean Won",
    SGD: "Singapore Dollar",
    MXN: "Mexican Peso",
    ZAR: "South African Rand",
    TRY: "Turkish Lira",
    IDR: "Indonesian Rupiah",
    THB: "Thai Baht",
    NZD: "New Zealand Dollar",
    ARS: "Argentine Peso",
    NGN: "Nigerian Naira",
    EGP: "Egyptian Pound",
    RUB: "Russian Ruble",
    UAH: "Ukrainian Hryvnia"
  };

  const indicatorLabels = {
    inflation: "Inflation",
    gdp: "GDP growth",
    unemployment: "Unemployment"
  };

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function set(id, value) {
    const element = $(id);
    if (element) element.textContent = value ?? "—";
  }

  function format(value, currency = selectedCurrency, digits = 2) {
    return window.ArchiveData.format(value, currency, digits);
  }

  function converted(value, from = "USD", to = selectedCurrency) {
    return window.ArchiveData.convert(value, from, to);
  }

  function showToast(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove("show");
    }, 2600);
  }

  /* NAVIGATION */

  function navigate(page) {
    const target = $(`page-${page}`);
    if (!target) return;

    document.querySelectorAll(".page").forEach(section => {
      section.classList.toggle("active", section === target);
    });

    document.querySelectorAll(".nav-link").forEach(button => {
      button.classList.toggle("active", button.dataset.page === page);
    });

    set("breadcrumb", page.replaceAll("-", " ").toUpperCase());

    $("sidebar")?.classList.remove("open");

    if (page === "globe") {
      window.dispatchEvent(new Event("archive:globe-page-open"));
    }

    if (page === "overview") {
      window.dispatchEvent(new Event("archive:overview-open"));
    }

    if (page === "economy") renderEconomy();
    if (page === "currencies") renderCurrencies();
    if (page === "markets") renderMarkets();
    if (page === "statistics") renderArchive();

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  /* CURRENCY SELECTORS */

  function availableCurrencies() {
    const rates = state?.fx?.plnPerUnit || {};
    return Object.keys(rates).sort();
  }

  function fillCurrencySelect(id, defaultValue) {
    const select = $(id);
    if (!select) return;

    const currencies = availableCurrencies();
    if (!currencies.length) {
      select.innerHTML = '<option value="USD">USD</option><option value="PLN">PLN</option>';
      return;
    }

    select.innerHTML = currencies.map(code => `
      <option value="${escapeHTML(code)}">
        ${escapeHTML(code)} · ${escapeHTML(currencyNames[code] || code)}
      </option>
    `).join("");

    select.value = currencies.includes(defaultValue)
      ? defaultValue
      : currencies.includes("USD") ? "USD" : currencies[0];
  }

  /* SOURCE STATUS */

  function renderStatus() {
    const sources = state?.sources || [];
    const online = sources.filter(source => source.status === "online").length;

    const status = $("connection-status");

    if (status) {
      status.classList.toggle("offline", online === 0);
      status.innerHTML = `<i></i> ${online}/${sources.length} SOURCES ONLINE`;
    }

    const markup = sources.map(source => `
      <div class="source-row">
        <span>
          ${escapeHTML(source.name)}
          <small>${escapeHTML(source.detail || source.date || "Public data source")}</small>
        </span>
        <span style="color:${source.status === "online" ? "#8da78d" : "#bd7770"}">
          ${source.status === "online" ? "AVAILABLE" : "UNAVAILABLE"}
        </span>
      </div>
    `).join("");

    if ($("source-monitor")) {
      $("source-monitor").innerHTML = markup || '<div class="empty">No source information.</div>';
    }

    if ($("market-sources")) {
      $("market-sources").innerHTML = markup || '<div class="empty">No source information.</div>';
    }
  }

  /* OVERVIEW */

  function renderOverview() {
    const btc = state?.bitcoin;
    const fx = state?.fx;

    if (btc) {
      const price = converted(btc.usd);

      set("overview-btc", format(price));
      set(
        "overview-btc-meta",
        `24h ${btc.change24h === null ? "—" : btc.change24h.toFixed(2) + "%"} · CoinGecko`
      );

      set("ticker-btc", `BTC ${format(price)}`);
      set("btc-chart-current", format(price));

      drawBitcoinChart(btc.history, "btc-chart");

      const title = document.querySelector("#page-overview .chart-panel h2");
      if (title) title.textContent = `Bitcoin · ${selectedCurrency}`;
    } else {
      set("overview-btc", "Unavailable");
      set("overview-btc-meta", state?.errors?.bitcoin || "Source unavailable");
    }

    if (fx) {
      const gold = window.ArchiveData.goldIn(selectedCurrency, fx);
      const eurusd = window.ArchiveData.convert(1, "EUR", "USD", fx);

      set("overview-gold", gold === null ? "Unavailable" : format(gold));
      set("overview-gold-meta", `NBP · ${fx.goldDate || "date unavailable"}`);

      set("overview-eurusd", eurusd === null ? "Unavailable" : eurusd.toFixed(4));
      set("overview-fx-meta", `NBP reference · ${fx.tableDate}`);

      set("ticker-usd", "USD · NBP");
      set("ticker-eur", `EUR/USD ${eurusd === null ? "—" : eurusd.toFixed(4)}`);
      set("ticker-gold", `GOLD ${gold === null ? "—" : format(gold)}`);
    } else {
      set("overview-gold", "Unavailable");
      set("overview-eurusd", "Unavailable");
    }

    const usInflation = (state?.economy || [])
      .filter(row => row.country === "US" && row.kind === "inflation")
      .sort((a, b) => Number(b.year) - Number(a.year))[0];

    if (usInflation) {
      set("overview-inflation", `${usInflation.value.toFixed(2)}%`);
      set("overview-inflation-meta", `World Bank · ${usInflation.year}`);
    } else {
      set("overview-inflation", "Unavailable");
      set("overview-inflation-meta", "No current observation");
    }

    renderOverviewRates();
    renderOverviewIndicators();
    renderStatus();

    set(
      "last-updated",
      `Updated ${new Date().toLocaleTimeString()}`
    );
  }

  function renderOverviewRates() {
    const box = $("overview-rates");
    if (!box) return;

    const fx = state?.fx;

    if (!fx) {
      box.innerHTML = '<div class="empty">Reference rates unavailable.</div>';
      return;
    }

    const major = ["USD", "EUR", "GBP", "CHF", "JPY", "PLN"];
    const rows = major.filter(code => fx.plnPerUnit[code] !== undefined);

    box.innerHTML = rows.map(code => {
      const value = window.ArchiveData.convert(1, code, selectedCurrency, fx);

      return `
        <div class="rate-row">
          <div>
            <span class="rate-code">${code}</span>
            <span class="rate-name">${escapeHTML(currencyNames[code] || code)}</span>
          </div>
          <span class="rate-value">${value === null ? "—" : format(value)}</span>
        </div>
      `;
    }).join("");
  }

  function renderOverviewIndicators() {
    const box = $("overview-indicators");
    if (!box) return;

    const rows = (state?.economy || [])
      .filter(row => ["US", "GB", "DE", "PL", "JP"].includes(row.country))
      .filter(row => row.kind === "inflation" || row.kind === "gdp")
      .sort((a, b) => Number(b.year) - Number(a.year))
      .slice(0, 7);

    if (!rows.length) {
      box.innerHTML = '<div class="empty">No economic observations available.</div>';
      return;
    }

    box.innerHTML = rows.map(row => `
      <div class="indicator-row">
        <div>
          <b>${escapeHTML(row.countryName)} · ${escapeHTML(row.indicatorName)}</b>
          <small>${escapeHTML(row.year)} · World Bank</small>
        </div>
        <b>${row.value.toFixed(2)}%</b>
      </div>
    `).join("");
  }

  /* CHARTS */

  function drawBitcoinChart(points, canvasId) {
    const canvas = $(canvasId);

    if (!canvas || !window.Chart || !Array.isArray(points) || !points.length) {
      return;
    }

    const labels = points.map(point =>
      new Date(point.time).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short"
      })
    );

    const values = points.map(point => converted(point.value));

    if (charts[canvasId]) {
      charts[canvasId].destroy();
    }

    charts[canvasId] = new Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets: [{
          label: `BTC / ${selectedCurrency}`,
          data: values,
          borderColor: "#c5a16b",
          backgroundColor: "rgba(185,150,98,.10)",
          fill: true,
          tension: .28,
          pointRadius: 0,
          pointHoverRadius: 4,
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: "index" },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#171918",
            borderColor: "#806541",
            borderWidth: 1,
            titleColor: "#d3b47e",
            bodyColor: "#e8e1d6",
            callbacks: {
              label: context => format(context.parsed.y)
            }
          }
        },
        scales: {
          x: {
            ticks: { color: "#858078", maxTicksLimit: 7 },
            grid: { color: "rgba(255,255,255,.035)" }
          },
          y: {
            ticks: {
              color: "#858078",
              callback: value => format(Number(value), selectedCurrency, 0)
            },
            grid: { color: "rgba(255,255,255,.06)" }
          }
        }
      }
    });
  }

  /* CURRENCIES */

  function renderCurrencies() {
    const body = $("currency-table");
    if (!body) return;

    const fx = state?.fx;

    if (!fx) {
      body.innerHTML = '<tr><td colspan="5">Reference rates unavailable.</td></tr>';
      return;
    }

    const entries = Object.entries(fx.plnPerUnit);

    body.innerHTML = entries.map(([code, pln]) => {
      const inDisplay = window.ArchiveData.convert(1, code, selectedCurrency, fx);

      return `
        <tr>
          <td><b>${escapeHTML(code)}</b></td>
          <td>${escapeHTML(currencyNames[code] || code)}</td>
          <td>${inDisplay === null ? "—" : format(inDisplay)}</td>
          <td>${Number(pln).toFixed(4)}</td>
          <td>NBP · ${escapeHTML(fx.tableDate)}</td>
        </tr>
      `;
    }).join("");

    set("currency-date", `NBP TABLE ${fx.tableNo || "—"} · ${fx.tableDate}`);
    document.querySelectorAll(".display-code").forEach(node => {
      node.textContent = selectedCurrency;
    });

    renderConverter();
  }

  function renderConverter() {
    [
      ["convert-from", "USD"],
      ["convert-to", selectedCurrency],
      ["calc-from", "USD"],
      ["calc-to", selectedCurrency]
    ].forEach(([id, value]) => fillCurrencySelect(id, value));

    if ($("convert-to")) $("convert-to").value = selectedCurrency;
    if ($("calc-to")) $("calc-to").value = selectedCurrency;

    updateConversion(
      "convert-amount", "convert-from", "convert-to", "convert-result"
    );

    updateConversion(
      "calc-amount", "calc-from", "calc-to", "calc-currency-result"
    );
  }

  function updateConversion(amountId, fromId, toId, resultId) {
    const amount = Number($(amountId)?.value);
    const from = $(fromId)?.value || "USD";
    const to = $(toId)?.value || selectedCurrency;

    const result = window.ArchiveData.convert(amount, from, to);

    set(resultId, result === null ? "Rate unavailable" : format(result, to));

    if ($("converter-note")) {
      set(
        "converter-note",
        `NBP reference table date: ${state?.fx?.tableDate || "unavailable"}. Indicative conversion only.`
      );
    }
  }

  /* MARKETS */

  function renderMarkets() {
    const btc = state?.bitcoin;

    if (!btc) {
      [
        "market-btc", "market-btc-change", "market-btc-cap",
        "market-btc-volume", "market-gold"
      ].forEach(id => set(id, "Unavailable"));
      return;
    }

    set("market-btc", format(converted(btc.usd)));
    set(
      "market-btc-meta",
      `CoinGecko · ${new Date(btc.updatedAt).toLocaleString()}`
    );

    set(
      "market-btc-change",
      btc.change24h === null
        ? "—"
        : `${btc.change24h > 0 ? "+" : ""}${btc.change24h.toFixed(2)}%`
    );

    set(
      "market-btc-cap",
      btc.marketCapUsd === null
        ? "—"
        : format(converted(btc.marketCapUsd), selectedCurrency, 0)
    );

    set(
      "market-btc-volume",
      btc.volume24hUsd === null
        ? "—"
        : format(converted(btc.volume24hUsd), selectedCurrency, 0)
    );

    const gold = window.ArchiveData.goldIn(selectedCurrency);
    set("market-gold", gold === null ? "Unavailable" : format(gold));
    set("market-gold-meta", `NBP · ${state?.fx?.goldDate || "reference date unavailable"}`);

    drawBitcoinChart(btc.history, "market-btc-chart");

    const heading = document.querySelector("#page-markets .chart-panel h2");
    if (heading) heading.textContent = `BTC / ${selectedCurrency}`;
  }

  /* ECONOMY */

  function renderEconomy() {
    const body = $("economy-table");
    if (!body) return;

    const kind = $("indicator-select")?.value || "inflation";

    const rows = (state?.economy || [])
      .filter(row => row.kind === kind)
      .sort((a, b) => a.countryName.localeCompare(b.countryName));

    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="5">No observations returned for this indicator.</td></tr>';
    } else {
      body.innerHTML = rows.map(row => `
        <tr>
          <td>${escapeHTML(row.countryName)}</td>
          <td>${escapeHTML(row.indicatorName)}</td>
          <td>${row.value.toFixed(2)}%</td>
          <td>${escapeHTML(row.year)}</td>
          <td>${escapeHTML(row.source)}</td>
        </tr>
      `).join("");
    }

    const countryCount = new Set(rows.map(row => row.country)).size;
    const latestYear = rows.reduce(
      (latest, row) => Math.max(latest, Number(row.year) || 0), 0
    );

    set("economy-country-count", countryCount);
    set("economy-observation-count", rows.length);
    set("economy-latest-year", latestYear || "—");
  }

  /* STATISTICS ARCHIVE */

  function renderArchive() {
    const body = $("archive-table");
    if (!body) return;

    const query = ($("archive-search")?.value || "").trim().toLowerCase();
    const filter = $("archive-filter-indicator")?.value || "all";

    const rows = archiveRows.filter(row => {
      const text = [
        row.countryName,
        row.indicatorName,
        row.source,
        row.year
      ].join(" ").toLowerCase();

      return text.includes(query) && (filter === "all" || row.kind === filter);
    });

    const countries = new Set(rows.map(row => row.country)).size;
    const indicators = new Set(rows.map(row => row.kind)).size;
    const latestYear = rows.reduce(
      (latest, row) => Math.max(latest, Number(row.year) || 0), 0
    );

    set("archive-total", rows.length.toLocaleString("en-US"));
    set("archive-countries", countries);
    set("archive-indicators", indicators);
    set("archive-updated", latestYear || "—");
    set("archive-count", `${rows.length} observations · ${countries} countries`);

    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="6">No matching observations.</td></tr>';
      return;
    }

    body.innerHTML = rows.map((row, index) => `
      <tr data-row-index="${index}">
        <td>${escapeHTML(row.countryName)}</td>
        <td>${escapeHTML(row.indicatorName)}</td>
        <td>${row.value.toFixed(3)} ${escapeHTML(row.unit || "%")}</td>
        <td>${escapeHTML(row.year)}</td>
        <td>${escapeHTML(row.source)}</td>
        <td style="color:#b99662">VIEW ↗</td>
      </tr>
    `).join("");

    body.querySelectorAll("[data-row-index]").forEach(element => {
      element.addEventListener("click", () => {
        const row = rows[Number(element.dataset.rowIndex)];
        if (row) openArchiveDetail(row);
      });
    });
  }

  function openArchiveDetail(row) {
    set("archive-detail-title", `${row.countryName} · ${row.indicatorName}`);
    set("archive-detail-value", `${row.value.toFixed(3)} ${row.unit || "%"}`);
    set("archive-detail-year", row.year);
    set("archive-detail-country", row.countryName);
    set("archive-detail-source", `Source: ${row.source}. Observation year: ${row.year}.`);

    const detail = $("archive-detail");
    if (detail) {
      detail.hidden = false;
      detail.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function exportCSV() {
    const rows = archiveRows;
    if (!rows.length) {
      showToast("There are no records to export.");
      return;
    }

    const headers = [
      "Country", "Indicator", "Value", "Unit", "Year", "Source"
    ];

    const quote = value =>
      `"${String(value ?? "").replaceAll('"', '""')}"`;

    const csv = [
      headers,
      ...rows.map(row => [
        row.countryName,
        row.indicatorName,
        row.value,
        row.unit,
        row.year,
        row.source
      ])
    ].map(row => row.map(quote).join(",")).join("\r\n");

    const blob = new Blob(["\ufeff" + csv], {
      type: "text/csv;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "the-monetary-archive-statistics.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
    showToast("CSV archive exported.");
  }

  /* COUNTRY DOSSIER */

  async function renderCountryProfile(code) {
    const country = window.ArchiveData.countries[code];
    if (!country) return;

    navigate("globe");

    set("country-name", country.name);
    set(
      "country-description",
      `${country.currency} · ${country.name} country dossier`
    );
    set("country-stats", "Loading published economic indicators…");

    const exchangeBox = $("country-exchanges");
    if (exchangeBox) {
      exchangeBox.innerHTML = country.exchanges
        .map(name => `<div>◇ ${escapeHTML(name)}</div>`)
        .join("");
    }

    try {
      const result = await window.ArchiveData.getCountryData(code);

      const stats = result.indicators.map(indicator => {
        const latest = indicator.latest;

        return `
          <div class="country-stat">
            <small>${escapeHTML(indicator.name.toUpperCase())}</small>
            <strong>${latest ? latest.value.toFixed(2) + "%" : "—"}</strong>
            <small>${latest ? "Latest available · " + escapeHTML(latest.year) : "No observation available"}</small>
          </div>
        `;
      }).join("");

      const box = $("country-stats");
      if (box) {
        box.innerHTML = stats || '<div class="empty">No observations available.</div>';
      }
    } catch (error) {
      set("country-stats", `Country data unavailable: ${error.message}`);
    }
  }

  /* EXPANDABLE STATISTICS MODAL */

  async function openDetail(key) {
    const modal = $("detail-modal");
    if (!modal) return;

    const btc = state?.bitcoin;
    const fx = state?.fx;

    let title = "Archive indicator";
    let value = "—";
    let description = "Historical information from a public data source.";
    let source = "Public data archive.";
    let chartPoints = [];

    if (key === "bitcoin" && btc) {
      title = "Bitcoin · BTC";
      value = format(converted(btc.usd));
      description = "Bitcoin reference price, reported 24-hour change and historical price observations.";
      source = `CoinGecko · Updated ${new Date(btc.updatedAt).toLocaleString()}`;
      chartPoints = btc.history;
    } else if (key === "gold" && fx) {
      title = "Gold · Troy ounce";
      const gold = window.ArchiveData.goldIn(selectedCurrency);
      value = gold === null ? "Unavailable" : format(gold);
      description = "Indicative gold value calculated from the latest NBP gold reference price per gram.";
      source = `National Bank of Poland · ${fx.goldDate || "Reference date unavailable"}`;
    } else if (key === "eurusd" && fx) {
      title = "EUR / USD";
      const rate = window.ArchiveData.convert(1, "EUR", "USD", fx);
      value = rate === null ? "Unavailable" : rate.toFixed(4);
      description = "Euro to US dollar cross-rate calculated from NBP reference rates.";
      source = `National Bank of Poland · ${fx.tableDate}`;
    } else if (key === "inflation") {
      const row = (state?.economy || [])
        .filter(item => item.country === "US" && item.kind === "inflation")
        .sort((a, b) => Number(b.year) - Number(a.year))[0];

      title = "United States · Inflation";
      value = row ? `${row.value.toFixed(2)}%` : "Unavailable";
      description = row
        ? `Latest available annual inflation observation: ${row.year}.`
        : "No observation is currently available.";
      source = "World Bank · Annual data";
    } else if (key === "btc-change" && btc) {
      title = "Bitcoin · 24-hour change";
      value = btc.change24h === null ? "Unavailable" : `${btc.change24h.toFixed(2)}%`;
      description = "The reported change in Bitcoin's market price over the previous 24 hours.";
      source = "CoinGecko";
      chartPoints = btc.history;
    } else if (key === "btc-cap" && btc) {
      title = "Bitcoin · Market capitalization";
      value = btc.marketCapUsd === null
        ? "Unavailable"
        : format(converted(btc.marketCapUsd), selectedCurrency, 0);
      description = "Reported total market capitalization, converted into the selected display currency.";
      source = "CoinGecko";
    } else if (key === "btc-volume" && btc) {
      title = "Bitcoin · 24-hour volume";
      value = btc.volume24hUsd === null
        ? "Unavailable"
        : format(converted(btc.volume24hUsd), selectedCurrency, 0);
      description = "Reported trading volume over the previous 24 hours, converted into the selected display currency.";
      source = "CoinGecko";
    }

    set("modal-title", title);
    set("modal-value", value);
    set("modal-description", description);
    set("modal-source", source);

    modal.hidden = false;
    document.body.style.overflow = "hidden";

    const canvas = $("modal-chart");

    if (charts.modal) {
      charts.modal.destroy();
      charts.modal = null;
    }

    if (canvas && window.Chart && chartPoints.length) {
      const labels = chartPoints.map(point =>
        new Date(point.time).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short"
        })
      );

      const values = chartPoints.map(point => converted(point.value));

      charts.modal = new Chart(canvas, {
        type: "line",
        data: {
          labels,
          datasets: [{
            data: values,
            borderColor: "#c5a16b",
            backgroundColor: "rgba(185,150,98,.12)",
            fill: true,
            tension: .25,
            pointRadius: 0,
            borderWidth: 2
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              ticks: { color: "#858078", maxTicksLimit: 7 },
              grid: { color: "rgba(255,255,255,.04)" }
            },
            y: {
              ticks: {
                color: "#858078",
                callback: value => format(Number(value), selectedCurrency, 0)
              },
              grid: { color: "rgba(255,255,255,.06)" }
            }
          }
        }
      });
    }
  }

  function closeDetail() {
    const modal = $("detail-modal");
    if (modal) modal.hidden = true;
    document.body.style.overflow = "";

    if (charts.modal) {
      charts.modal.destroy();
      charts.modal = null;
    }
  }

  /* CALCULATORS */

  function calculateInflation() {
    const amount = Number($("inflation-amount")?.value);
    const rate = Number($("inflation-rate")?.value) / 100;
    const years = Number($("inflation-years")?.value);

    if (
      !Number.isFinite(amount) || amount < 0 ||
      !Number.isFinite(rate) || rate <= -1 ||
      !Number.isFinite(years) || years < 0 || years > 100
    ) {
      set("inflation-result", "Check your inputs");
      return;
    }

    const adjusted = amount / Math.pow(1 + rate, years);
    set("inflation-result", format(adjusted));
  }

  function calculateCompound() {
    const principal = Number($("compound-principal")?.value);
    const rate = Number($("compound-rate")?.value) / 100;
    const years = Number($("compound-years")?.value);

    if (
      !Number.isFinite(principal) || principal < 0 ||
      !Number.isFinite(rate) || rate <= -1 ||
      !Number.isFinite(years) || years < 0 || years > 100
    ) {
      set("compound-result", "Check your inputs");
      return;
    }

    const total = principal * Math.pow(1 + rate, years);
    set("compound-result", format(total));
  }

  /* EVENT BINDINGS */

  function bindEvents() {
    document.querySelectorAll("[data-page]").forEach(button => {
      button.addEventListener("click", () => {
        navigate(button.dataset.page);
      });
    });

    document.querySelectorAll("[data-go]").forEach(button => {
      button.addEventListener("click", () => {
        navigate(button.dataset.go);
      });
    });

    document.querySelectorAll("[data-detail]").forEach(card => {
      card.addEventListener("click", () => {
        openDetail(card.dataset.detail);
      });
    });

    $("mobile-menu")?.addEventListener("click", () => {
      $("sidebar")?.classList.toggle("open");
    });

    $("display-currency")?.addEventListener("change", event => {
      selectedCurrency = event.target.value;
      renderOverview();
      renderCurrencies();
      renderMarkets();
      renderConverter();
    });

    [
      ["convert-amount", "convert-from", "convert-to", "convert-result"],
      ["calc-amount", "calc-from", "calc-to", "calc-currency-result"]
    ].forEach(([amountId, fromId, toId, resultId]) => {
      [amountId, fromId, toId].forEach(id => {
        $(id)?.addEventListener("input", () => {
          updateConversion(amountId, fromId, toId, resultId);
        });

        $(id)?.addEventListener("change", () => {
          updateConversion(amountId, fromId, toId, resultId);
        });
      });
    });

    $("calc-convert")?.addEventListener("click", () => {
      updateConversion("calc-amount", "calc-from", "calc-to", "calc-currency-result");
    });

    $("calc-inflation")?.addEventListener("click", calculateInflation);
    $("calc-compound")?.addEventListener("click", calculateCompound);

    $("indicator-select")?.addEventListener("change", renderEconomy);

    $("archive-search")?.addEventListener("input", renderArchive);
    $("archive-filter-indicator")?.addEventListener("change", renderArchive);
    $("export-csv")?.addEventListener("click", exportCSV);

    $("archive-detail-close")?.addEventListener("click", () => {
      $("archive-detail").hidden = true;
    });

    $("modal-close")?.addEventListener("click", closeDetail);

    $("detail-modal")?.addEventListener("click", event => {
      if (event.target === $("detail-modal")) closeDetail();
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeDetail();
    });

    $("btc-period")?.addEventListener("change", async event => {
      try {
        const history = await window.ArchiveData.loadBitcoinHistory(
          Number(event.target.value)
        );

        drawBitcoinChart(history, "market-btc-chart");
      } catch (error) {
        set("market-btc-note", `Price history unavailable: ${error.message}`);
      }
    });

    window.addEventListener("archive:country-selected", event => {
      renderCountryProfile(event.detail.code);
    });

    window.addEventListener("archive:country-unavailable", event => {
      navigate("globe");
      set("country-name", event.detail.name || "Country unavailable");
      set(
        "country-description",
        "This country is visible on the world map, but its profile is not included in the current configured dataset."
      );
      set("country-stats", "No verified country indicators are configured.");
      set("country-exchanges", "No exchange directory is available.");
    });
  }

  /* REFRESH */

  async function refresh(force = false) {
    const status = $("connection-status");

    if (status) {
      status.classList.remove("offline");
      status.innerHTML = "<i></i> CHECKING SOURCES";
    }

    try {
      state = await window.ArchiveData.loadDashboard(force);

      const currencySelect = $("display-currency");
      const currencies = availableCurrencies();

      if (currencySelect && currencies.length) {
        currencySelect.innerHTML = currencies.map(code => `
          <option value="${escapeHTML(code)}">${escapeHTML(code)}</option>
        `).join("");

        if (!currencies.includes(selectedCurrency)) {
          selectedCurrency = currencies.includes("USD") ? "USD" : currencies[0];
        }

        currencySelect.value = selectedCurrency;
      }

      archiveRows = state?.economy || [];

      renderOverview();
      renderCurrencies();
      renderMarkets();
      renderEconomy();
      renderArchive();
      renderConverter();
      calculateInflation();
      calculateCompound();

      set("footer-time", `LAST CHECK · ${new Date().toLocaleString()}`);
    } catch (error) {
      console.error("Archive refresh failed:", error);

      if (status) {
        status.classList.add("offline");
        status.textContent = "DATA UNAVAILABLE";
      }

      showToast("Some public data sources could not be reached.");
    }
  }

  function startClock() {
    const update = () => {
      set("live-clock", new Date().toLocaleString("en-GB"));
    };

    update();
    setInterval(update, 1000);
  }

  function init() {
    bindEvents();
    startClock();
    refresh();

    // Refresh public source data every five minutes.
    setInterval(() => refresh(true), 5 * 60 * 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
