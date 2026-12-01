
"use strict";

(() => {
  const CFG = window.MA_CONFIG;
  if (!CFG) {
    console.error("The Monetary Archive: config.js was not loaded.");
    return;
  }

  const $ = (id) => document.getElementById(id);

  const state = {
    category: CFG.defaultCategory,
    symbol: CFG.defaultSymbol,
    interval: CFG.defaultInterval,
    search: "",
    quotes: new Map(),
    selectedQuote: null,
    candles: [],
    chart: null,
    candleSeries: null,
    volumeChart: null,
    volumeSeries: null,
    requestId: 0,
    refreshTimer: null,
    chartResizeObserver: null,
    loading: false
  };

  const number = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };

  const formatPrice = (value) => {
    const n = number(value);
    if (n === null) return "—";

    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: n >= 1000 ? 2 : n >= 1 ? 2 : 4,
      maximumFractionDigits: n >= 1000 ? 2 : n >= 1 ? 2 : 8
    }).format(n);
  };

  const formatCompact = (value) => {
    const n = number(value);
    if (n === null) return "—";

    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 2
    }).format(n);
  };

  const formatPercent = (value) => {
    const n = number(value);
    if (n === null) return "—";
    return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
  };

  const formatTime = (date = new Date()) =>
    date.toLocaleTimeString("en-GB", { hour12: false });

  const setText = (id, value) => {
    const el = $(id);
    if (el) el.textContent = value;
  };

  const setTone = (el, value) => {
    if (!el) return;
    el.classList.remove("positive", "negative");
    const n = number(value);
    if (n === null) return;
    el.classList.add(n >= 0 ? "positive" : "negative");
  };

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);

  const currentCategory = () => CFG.categories[state.category];

  const allCurrentInstruments = () =>
    currentCategory()?.instruments || [];

  const selectedInstrument = () =>
    allCurrentInstruments().find((item) => item.symbol === state.symbol) ||
    allCurrentInstruments()[0] ||
    null;

  async function fetchJSON(url, timeout = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("Request timed out");
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function binance(path) {
    let lastError = null;

    for (const base of CFG.binanceBases) {
      try {
        return await fetchJSON(`${base}/${path}`);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError || new Error("All Binance endpoints failed");
  }

  function showStatus(message, isError = false) {
    setText("market-status", message);
    const el = $("market-status");
    if (el) {
      el.style.color = isError ? "var(--red)" : "";
    }
  }

  function updateClock() {
    const now = new Date();
    setText("clock", formatTime(now));
    setText("footer-time", now.toLocaleString("en-GB"));
  }

  function setSource(source, status) {
    setText("data-source", source);
    setText("data-source-status", status);
  }

  function renderTabs() {
    document.querySelectorAll(".market-tab").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.category === state.category
      );
    });
  }

  function renderTimeframes() {
    document.querySelectorAll("#timeframes button").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.interval === state.interval
      );
    });
    setText("detail-interval", state.interval.toUpperCase());
  }

  function renderInstrumentHeader(instrument) {
    if (!instrument) return;

    setText("instrument-category", currentCategory().label);
    setText(
      "instrument-name",
      `${instrument.name} ${instrument.ticker}`
    );

    const subtitle = state.category === "crypto"
      ? "Binance · Spot Market"
      : "TradingView · Market Chart";

    setText("instrument-subtitle", subtitle);
    setText("chart-instrument", instrument.ticker);
  }

  function renderWatchlist() {
    const container = $("watchlist");
    if (!container) return;

    const query = state.search.trim().toLowerCase();

    const instruments = allCurrentInstruments().filter((item) => {
      if (!query) return true;
      return `${item.name} ${item.ticker} ${item.symbol}`
        .toLowerCase()
        .includes(query);
    });

    if (!instruments.length) {
      container.innerHTML =
        '<div class="empty-row">No matching instruments</div>';
      return;
    }

    container.innerHTML = instruments.map((item) => {
      const quote = state.quotes.get(item.symbol);
      const active = item.symbol === state.symbol;
      const price = quote ? formatPrice(quote.lastPrice) : "—";
      const change = quote ? formatPercent(quote.priceChangePercent) : "—";
      const changeClass = quote
        ? (Number(quote.priceChangePercent) >= 0 ? "positive" : "negative")
        : "";

      return `
        <button class="watch-item ${active ? "active" : ""}"
                type="button"
                data-symbol="${escapeHTML(item.symbol)}">
          <span class="watch-symbol">
            <strong>${escapeHTML(item.ticker)}</strong>
            <small>${escapeHTML(item.name)}</small>
          </span>
          <span class="watch-price">
            <strong>${price}</strong>
            <small class="${changeClass}">${change}</small>
          </span>
        </button>
      `;
    }).join("");
  }

  function updateOverview() {
    const btc = state.quotes.get("BTCUSDT");
    const eth = state.quotes.get("ETHUSDT");

    setText("overview-btc", btc ? formatPrice(btc.lastPrice) : "—");
    setText("overview-btc-change",
      btc ? formatPercent(btc.priceChangePercent) : "Binance");

    setText("overview-eth", eth ? formatPrice(eth.lastPrice) : "—");
    setText("overview-eth-change",
      eth ? formatPercent(eth.priceChangePercent) : "Binance");

    setTone($("overview-btc-change"), btc?.priceChangePercent);
    setTone($("overview-eth-change"), eth?.priceChangePercent);

    setText("overview-sp", "TradingView");
    setText("overview-nasdaq", "TradingView");
    setText("overview-gold", "TradingView");
  }

  function renderQuote(quote, instrument) {
    if (!quote || !instrument) return;

    state.selectedQuote = quote;

    const price = formatPrice(quote.lastPrice);
    const change = number(quote.priceChangePercent);
    const changeText = formatPercent(change);

    setText("current-price", price);
    setText("price-change", `${changeText} · 24H`);
    setTone($("price-change"), change);

    setText("stat-high", formatPrice(quote.highPrice));
    setText("stat-low", formatPrice(quote.lowPrice));
    setText("stat-volume", formatCompact(quote.quoteVolume));
    setText("stat-change", changeText);
    setText("stat-bid", formatPrice(quote.bidPrice));
    setText("stat-ask", formatPrice(quote.askPrice));

    setText("detail-last", price);
    setText("detail-change", changeText);
    setText("detail-high", formatPrice(quote.highPrice));
    setText("detail-low", formatPrice(quote.lowPrice));
    setText("detail-open", formatPrice(quote.openPrice));

    setText("detail-base-volume", formatCompact(quote.volume));
    setText("detail-quote-volume", formatCompact(quote.quoteVolume));
    setText("detail-bid", formatPrice(quote.bidPrice));
    setText("detail-ask", formatPrice(quote.askPrice));

    const bid = number(quote.bidPrice);
    const ask = number(quote.askPrice);
    const spread = bid !== null && ask !== null ? ask - bid : null;

    setText("detail-spread", spread === null ? "—" : formatPrice(spread));
    setText("orderbook-spread",
      spread === null ? "Spread: —" : `Spread: ${formatPrice(spread)} USDT`);

    setText("chart-updated", `UPDATED ${formatTime()}`);
    setText("detail-updated", formatTime());

    setSource("Binance Public API", "Connected · Spot market");
    showStatus("LIVE MARKET DATA");

    const changeEl = $("stat-change");
    setTone(changeEl, change);
    setTone($("detail-change"), change);
  }

  function renderUnavailableQuote() {
    setText("current-price", "Unavailable");
    setText("price-change", "Numerical quote unavailable for this source");
    [
      "stat-high", "stat-low", "stat-volume", "stat-change",
      "stat-bid", "stat-ask", "detail-last", "detail-change",
      "detail-high", "detail-low", "detail-open", "detail-base-volume",
      "detail-quote-volume", "detail-bid", "detail-ask",
      "detail-spread"
    ].forEach((id) => setText(id, "—"));

    setText("orderbook-asks", "");
    setText("orderbook-bids", "");
    setText("orderbook-spread", "Order book unavailable for this market");
    setText("chart-updated", "TRADINGVIEW CHART");
    setText("chart-source", "SOURCE: TRADINGVIEW");
    setText("detail-updated", "—");
    setSource("TradingView", "Chart provider · Numerical quote not connected");
    showStatus("CHART PROVIDER CONNECTED");
  }

  function createCharts() {
    if (!window.LightweightCharts) {
      showStatus("CHART LIBRARY FAILED TO LOAD", true);
      return;
    }

    const priceEl = $("price-chart");
    const volumeEl = $("volume-chart");
    if (!priceEl || !volumeEl) return;

    const commonOptions = {
      layout: {
        background: { color: "#0d0f10" },
        textColor: "#85877f",
        fontFamily: '"DM Mono", monospace'
      },
      grid: {
        vertLines: { color: "#1d2021" },
        horzLines: { color: "#1d2021" }
      },
      rightPriceScale: {
        borderColor: "#272a2b"
      },
      timeScale: {
        borderColor: "#272a2b",
        timeVisible: true,
        secondsVisible: false
      },
      crosshair: {
        vertLine: { color: "#8e754e", width: 1, style: 2 },
        horzLine: { color: "#8e754e", width: 1, style: 2 }
      },
      localization: {
        priceFormatter: (value) => formatPrice(value)
      },
      handleScroll: true,
      handleScale: true
    };

    state.chart = LightweightCharts.createChart(priceEl, {
      ...commonOptions,
      width: priceEl.clientWidth || 600,
      height: priceEl.clientHeight || 490
    });

    state.candleSeries = state.chart.addCandlestickSeries({
      upColor: "#64b995",
      downColor: "#d47770",
      borderUpColor: "#64b995",
      borderDownColor: "#d47770",
      wickUpColor: "#64b995",
      wickDownColor: "#d47770"
    });

    state.volumeChart = LightweightCharts.createChart(volumeEl, {
      ...commonOptions,
      width: volumeEl.clientWidth || 300,
      height: volumeEl.clientHeight || 150,
      rightPriceScale: {
        visible: false,
        borderColor: "#272a2b"
      },
      timeScale: {
        visible: false,
        borderColor: "#272a2b"
      }
    });

    state.volumeSeries = state.volumeChart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false
    });

    state.chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (range && state.volumeChart) {
        state.volumeChart.timeScale().setVisibleLogicalRange(range);
      }
    });

    if ("ResizeObserver" in window) {
      state.chartResizeObserver = new ResizeObserver(() => {
        if (state.chart && priceEl.clientWidth) {
          state.chart.applyOptions({ width: priceEl.clientWidth });
        }
        if (state.volumeChart && volumeEl.clientWidth) {
          state.volumeChart.applyOptions({ width: volumeEl.clientWidth });
        }
      });

      state.chartResizeObserver.observe(priceEl);
      state.chartResizeObserver.observe(volumeEl);
    }

    state.chart.timeScale().fitContent();
  }

  function clearCharts() {
    if (state.candleSeries) state.candleSeries.setData([]);
    if (state.volumeSeries) state.volumeSeries.setData([]);
    state.candles = [];
    setText("chart-ohlc", "O — H — L — C —");
    clearIndicators();
  }

  function renderCandles(rawCandles) {
    if (!state.candleSeries || !state.volumeSeries) return;

    const candles = rawCandles.map((item) => ({
      time: Math.floor(Number(item[0]) / 1000),
      open: Number(item[1]),
      high: Number(item[2]),
      low: Number(item[3]),
      close: Number(item[4]),
      volume: Number(item[5])
    })).filter((item) =>
      Number.isFinite(item.time) &&
      Number.isFinite(item.open) &&
      Number.isFinite(item.high) &&
      Number.isFinite(item.low) &&
      Number.isFinite(item.close)
    );

    state.candles = candles;

    state.candleSeries.setData(candles);
    state.volumeSeries.setData(candles.map((item) => ({
      time: item.time,
      value: item.volume,
      color: item.close >= item.open
        ? "rgba(100,185,149,.45)"
        : "rgba(212,119,112,.45)"
    })));

    state.chart.timeScale().fitContent();
    state.volumeChart.timeScale().fitContent();

    updateIndicators(candles);
    updateOHLC(candles[candles.length - 1]);
  }

  function updateOHLC(candle) {
    if (!candle) return;
    setText(
      "chart-ohlc",
      `O ${formatPrice(candle.open)}  H ${formatPrice(candle.high)}  L ${formatPrice(candle.low)}  C ${formatPrice(candle.close)}`
    );
  }

  function clearIndicators() {
    setText("indicator-rsi", "—");
    setText("indicator-rsi-label", "Waiting for candles");
    setText("indicator-ema", "—");
    setText("indicator-ema50", "—");
    setText("indicator-volatility", "—");
  }

  function calculateEMA(values, period) {
    if (values.length < period) return null;
    const multiplier = 2 / (period + 1);
    let ema = values.slice(0, period)
      .reduce((sum, value) => sum + value, 0) / period;

    for (let i = period; i < values.length; i++) {
      ema = (values[i] - ema) * multiplier + ema;
    }
    return ema;
  }

  function calculateRSI(values, period = 14) {
    if (values.length <= period) return null;

    let gains = 0;
    let losses = 0;

    for (let i = 1; i <= period; i++) {
      const diff = values[i] - values[i - 1];
      if (diff >= 0) gains += diff;
      else losses -= diff;
    }

    let avgGain = gains / period;
    let avgLoss = losses / period;

    for (let i = period + 1; i < values.length; i++) {
      const diff = values[i] - values[i - 1];
      avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period;
      avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period;
    }

    if (avgLoss === 0) return 100;
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  }

  function updateIndicators(candles) {
    const closes = candles.map((item) => item.close);
    const rsi = calculateRSI(closes);
    const ema20 = calculateEMA(closes, 20);
    const ema50 = calculateEMA(closes, 50);

    setText("indicator-rsi", rsi === null ? "—" : rsi.toFixed(2));
    setText(
      "indicator-rsi-label",
      rsi === null ? "Not enough candles" :
        rsi >= 70 ? "Potentially overbought" :
        rsi <= 30 ? "Potentially oversold" : "Neutral range"
    );

    setText("indicator-ema", ema20 === null ? "—" : formatPrice(ema20));
    setText("indicator-ema50", ema50 === null ? "—" : formatPrice(ema50));

    if (closes.length > 1) {
      const returns = [];
      for (let i = 1; i < closes.length; i++) {
        returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
      }

      const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
      const variance = returns.reduce(
        (sum, value) => sum + Math.pow(value - mean, 2), 0
      ) / returns.length;

      setText("indicator-volatility", `${(Math.sqrt(variance) * 100).toFixed(2)}%`);
    } else {
      setText("indicator-volatility", "—");
    }
  }

  function renderOrderBook(book) {
    const asksEl = $("orderbook-asks");
    const bidsEl = $("orderbook-bids");
    if (!asksEl || !bidsEl) return;

    const asks = (book.asks || []).slice(0, 10).reverse();
    const bids = (book.bids || []).slice(0, 10);

    const maxTotal = Math.max(
      ...asks.map((row) => Number(row[1])),
      ...bids.map((row) => Number(row[1])),
      1
    );

    let askTotal = 0;
    asksEl.innerHTML = asks.map(([price, amount]) => {
      askTotal += Number(amount);
      const width = Math.min(100, askTotal / maxTotal * 100);
      return `
        <div class="book-row ask">
          <div class="depth" style="width:${width}%"></div>
          <span class="book-price">${formatPrice(price)}</span>
          <span>${formatPrice(amount)}</span>
          <span>${formatPrice(askTotal)}</span>
        </div>
      `;
    }).join("");

    let bidTotal = 0;
    bidsEl.innerHTML = bids.map(([price, amount]) => {
      bidTotal += Number(amount);
      const width = Math.min(100, bidTotal / maxTotal * 100);
      return `
        <div class="book-row bid">
          <div class="depth" style="width:${width}%"></div>
          <span class="book-price">${formatPrice(price)}</span>
          <span>${formatPrice(amount)}</span>
          <span>${formatPrice(bidTotal)}</span>
        </div>
      `;
    }).join("");
  }

  function renderMarketTable() {
    const body = $("market-table-body");
    if (!body) return;

    const instruments = CFG.categories.crypto.instruments;

    body.innerHTML = instruments.map((item) => {
      const quote = state.quotes.get(item.symbol);

      if (!quote) {
        return `
          <tr class="table-instrument" data-symbol="${escapeHTML(item.symbol)}">
            <td>${escapeHTML(item.name)} (${escapeHTML(item.ticker)})</td>
            <td>Crypto</td>
            <td>—</td><td>—</td><td>—</td><td>—</td><td>—</td>
          </tr>
        `;
      }

      const change = Number(quote.priceChangePercent);
      const tone = change >= 0 ? "positive" : "negative";

      return `
        <tr class="table-instrument" data-symbol="${escapeHTML(item.symbol)}">
          <td>${escapeHTML(item.name)} (${escapeHTML(item.ticker)})</td>
          <td>Crypto</td>
          <td>${formatPrice(quote.lastPrice)}</td>
          <td class="${tone}">${formatPercent(change)}</td>
          <td>${formatPrice(quote.highPrice)}</td>
          <td>${formatPrice(quote.lowPrice)}</td>
          <td>${formatCompact(quote.quoteVolume)}</td>
        </tr>
      `;
    }).join("");
  }

  async function loadAllCryptoQuotes() {
    const data = await binance("ticker/24hr");
    const allowed = new Set(CFG.categories.crypto.instruments.map((x) => x.symbol));

    data.forEach((quote) => {
      if (allowed.has(quote.symbol)) {
        state.quotes.set(quote.symbol, quote);
      }
    });

    renderWatchlist();
    renderMarketTable();
    updateOverview();
  }

  async function loadSelectedCrypto(requestId) {
    const instrument = selectedInstrument();
    if (!instrument) return;

    const symbol = encodeURIComponent(instrument.symbol);
    const interval = encodeURIComponent(state.interval);
    const limit = CFG.candleLimit;
    const depthLimit = CFG.orderBookLimit;

    const results = await Promise.allSettled([
      binance(`ticker/24hr?symbol=${symbol}`),
      binance(`klines?symbol=${symbol}&interval=${interval}&limit=${limit}`),
      binance(`depth?symbol=${symbol}&limit=${depthLimit}`)
    ]);

    if (requestId !== state.requestId) return;

    const [quoteResult, candleResult, bookResult] = results;

    if (quoteResult.status === "fulfilled") {
      state.quotes.set(instrument.symbol, quoteResult.value);
      renderQuote(quoteResult.value, instrument);
    } else {
      setText("price-change", `Quote unavailable: ${quoteResult.reason.message}`);
      setSource("Binance Public API", "Quote request failed");
      showStatus("QUOTE REQUEST FAILED", true);
    }

    if (candleResult.status === "fulfilled") {
      renderCandles(candleResult.value);
      setText("chart-source", "SOURCE: BINANCE PUBLIC API");
    } else {
      clearCharts();
      setText("chart-updated", "CANDLE DATA UNAVAILABLE");
    }

    if (bookResult.status === "fulfilled") {
      renderOrderBook(bookResult.value);
    } else {
      setText("orderbook-asks", "");
      setText("orderbook-bids", "");
      setText("orderbook-spread", "Order book unavailable");
    }

    renderWatchlist();
    renderMarketTable();
    updateOverview();
  }

  function showTradingView(instrument) {
    const priceEl = $("price-chart");
    const volumeEl = $("volume-chart");
    const tvEl = $("tradingview-chart");

    if (!priceEl || !tvEl) return;

    priceEl.classList.add("hidden");
    volumeEl?.classList.add("hidden");
    tvEl.classList.remove("hidden");
    tvEl.innerHTML = "";

    const chartSymbol = instrument.symbol;
    const intervalMap = {
      "1m": "1",
      "5m": "5",
      "15m": "15",
      "1h": "60",
      "4h": "240",
      "1d": "D",
      "1w": "W"
    };

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.src =
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;

    script.textContent = JSON.stringify({
      autosize: true,
      symbol: chartSymbol,
      interval: intervalMap[state.interval] || "D",
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "#0d0f10",
      gridColor: "#1d2021",
      hide_top_toolbar: false,
      hide_legend: false,
      allow_symbol_change: false,
      save_image: false,
      calendar: false,
      support_host: "https://www.tradingview.com"
    });

    tvEl.appendChild(script);

    setText("chart-instrument", instrument.ticker);
    setText("chart-ohlc", "LIVE CHART · TRADINGVIEW");
    setText("chart-source", "SOURCE: TRADINGVIEW");
    setText("chart-updated", "CHART PROVIDER");
    setText("current-price", "—");
    setText("price-change", "Numerical quote not provided by this connection");

    renderUnavailableQuote();
  }

  function showLightweightChart() {
    $("price-chart")?.classList.remove("hidden");
    $("volume-chart")?.classList.remove("hidden");
    $("tradingview-chart")?.classList.add("hidden");
  }

  async function loadSelected() {
    const instrument = selectedInstrument();
    if (!instrument) return;

    state.symbol = instrument.symbol;
    const requestId = ++state.requestId;

    renderInstrumentHeader(instrument);
    renderTabs();
    renderTimeframes();
    renderWatchlist();

    if (state.category !== "crypto") {
      clearCharts();
      showTradingView(instrument);
      return;
    }

    showLightweightChart();
    setText("chart-source", "SOURCE: BINANCE PUBLIC API");
    setText("chart-updated", "LOADING MARKET DATA");
    setSource("Binance Public API", "Connecting...");
    setText("current-price", "Loading...");
    setText("price-change", "Connecting to market data");

    await loadSelectedCrypto(requestId);
  }

  async function refreshAll() {
    if (state.loading) return;
    state.loading = true;

    try {
      await loadAllCryptoQuotes();

      if (state.category === "crypto") {
        await loadSelected();
      }
    } catch (error) {
      console.error("Market refresh failed:", error);
      showStatus("MARKET DATA CONNECTION FAILED", true);
      setSource("Binance Public API", error.message || "Connection failed");
    } finally {
      state.loading = false;
    }
  }

  function selectCategory(category) {
    if (!CFG.categories[category]) return;

    state.category = category;
    state.search = "";
    setText("instrument-search", "");

    const first = CFG.categories[category].instruments[0];
    if (first) state.symbol = first.symbol;

    renderTabs();
    renderWatchlist();
    loadSelected();
  }

  function bindEvents() {
    $("market-tabs")?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-category]");
      if (!button) return;
      selectCategory(button.dataset.category);
    });

    $("watchlist")?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-symbol]");
      if (!button) return;
      state.symbol = button.dataset.symbol;
      loadSelected();
    });

    $("instrument-search")?.addEventListener("input", (event) => {
      state.search = event.target.value || "";
      renderWatchlist();
    });

    $("timeframes")?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-interval]");
      if (!button) return;

      state.interval = button.dataset.interval;
      renderTimeframes();
      loadSelected();
    });

    $("market-table-body")?.addEventListener("click", (event) => {
      const row = event.target.closest("[data-symbol]");
      if (!row) return;

      selectCategory("crypto");
      state.symbol = row.dataset.symbol;
      loadSelected();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function startRefresh() {
    if (state.refreshTimer) clearInterval(state.refreshTimer);

    state.refreshTimer = setInterval(async () => {
      try {
        await loadAllCryptoQuotes();
        if (state.category === "crypto") {
          await loadSelected();
        }
      } catch (error) {
        console.warn("Automatic refresh failed:", error);
        showStatus("DATA UPDATE FAILED", true);
      }
    }, CFG.refreshCrypto);
  }

  async function init() {
    updateClock();
    setInterval(updateClock, 1000);

    bindEvents();
    renderTabs();
    renderTimeframes();
    createCharts();

    const initial = selectedInstrument();
    renderInstrumentHeader(initial);
    renderWatchlist();
    renderMarketTable();

    setText("chart-source", "SOURCE: BINANCE PUBLIC API");
    setText("chart-updated", "CONNECTING...");
    setSource("Binance Public API", "Connecting...");

    await refreshAll();
    startRefresh();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
