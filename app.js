
"use strict";

(() => {
  const CONFIG = window.MA_CONFIG;

  if (!CONFIG) {
    console.error("MA_CONFIG не найден. Проверь подключение config.js.");
    return;
  }

  const $ = (id) => document.getElementById(id);

  const state = {
    category: CONFIG.defaultCategory,
    symbol: CONFIG.defaultSymbol,
    interval: CONFIG.defaultInterval,
    selected: null,
    chart: null,
    candleSeries: null,
    volumeChart: null,
    volumeSeries: null,
    refreshTimer: null,
    resizeObserver: null,
    requestId: 0,
    lastCandles: [],
    tickerCache: {},
    tvWidget: null
  };

  const INTERVALS = {
    "1m": "1m",
    "5m": "5m",
    "15m": "15m",
    "1h": "1h",
    "4h": "4h",
    "1d": "1d",
    "1w": "1w"
  };

  function formatPrice(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";

    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: n >= 1000 ? 2 : n >= 1 ? 2 : 4,
      maximumFractionDigits: n >= 1000 ? 2 : n >= 1 ? 2 : 6
    }).format(n);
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
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";
    return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
  }

  function formatTime(date = new Date()) {
    return date.toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  }

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
  }

  function setClass(id, className) {
    const element = $(id);
    if (element) element.className = className;
  }

  function setChangeColor(element, value) {
    if (!element) return;
    element.classList.remove("positive", "negative");

    const number = Number(value);
    if (!Number.isFinite(number)) return;

    element.classList.add(number >= 0 ? "positive" : "negative");
  }

  function currentCategory() {
    return CONFIG.categories[state.category];
  }

  function findInstrument(category, symbol) {
    const group = CONFIG.categories[category];
    return group?.instruments.find(item => item.symbol === symbol) || null;
  }

  function getSelectedInstrument() {
    return findInstrument(state.category, state.symbol);
  }

  async function api(path) {
    const response = await fetch(`${CONFIG.binanceBase}${path}`, {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`Market API error: ${response.status}`);
    }

    return response.json();
  }

  function updateClock() {
    const now = new Date();
    setText("clock", formatTime(now));
    setText("footer-time", now.toLocaleDateString("ru-RU"));
  }

  function updateSource(status, source) {
    setText("data-source", source || currentCategory().source);
    setText("data-source-status", status);
    setText("detail-updated", formatTime());
    setText("chart-updated", `UPDATED ${formatTime()}`);
  }

  function renderTabs() {
    document.querySelectorAll(".market-tab").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.category === state.category
      );
    });
  }

  function renderTimeframes() {
    document.querySelectorAll("#timeframes button").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.interval === state.interval
      );
    });

    setText("detail-interval", state.interval.toUpperCase());
  }

  function renderWatchlist() {
    const container = $("watchlist");
    if (!container) return;

    const instruments = currentCategory().instruments;
    const search = ($("instrument-search")?.value || "").toLowerCase();

    const filtered = instruments.filter(item => {
      return (
        item.name.toLowerCase().includes(search) ||
        item.symbol.toLowerCase().includes(search) ||
        item.short.toLowerCase().includes(search)
      );
    });

    container.replaceChildren();

    if (!filtered.length) {
      container.textContent = "No instruments found.";
      return;
    }

    filtered.forEach(item => {
      const button = document.createElement("button");
      button.className = "watch-item";
      button.type = "button";

      if (item.symbol === state.symbol) {
        button.classList.add("active");
      }

      const left = document.createElement("span");
      left.className = "watch-symbol";

      const name = document.createElement("strong");
      name.textContent = item.short;

      const description = document.createElement("small");
      description.textContent = item.name;

      left.append(name, description);

      const right = document.createElement("span");
      right.className = "watch-price";

      const price = document.createElement("strong");
      const change = document.createElement("small");

      if (state.category === "crypto" && state.tickerCache[item.symbol]) {
        const ticker = state.tickerCache[item.symbol];
        price.textContent = formatPrice(ticker.lastPrice);
        change.textContent = formatPercent(ticker.priceChangePercent);
        setChangeColor(change, ticker.priceChangePercent);
      } else {
        price.textContent = item.tv ? "TradingView" : "—";
        change.textContent = "Chart";
      }

      right.append(price, change);
      button.append(left, right);

      button.addEventListener("click", () => {
        selectInstrument(item.symbol);
      });

      container.append(button);
    });
  }

  function updateInstrumentHeader(item) {
    setText("instrument-category", currentCategory().label);
    setText("instrument-name", `${item.name} ${item.short}`);
    setText("instrument-subtitle", `${currentCategory().source} · Market data`);
    setText("chart-instrument", item.short);
  }

  function clearStats() {
    [
      "stat-high",
      "stat-low",
      "stat-volume",
      "stat-change",
      "stat-bid",
      "stat-ask",
      "detail-last",
      "detail-change",
      "detail-high",
      "detail-low",
      "detail-open",
      "detail-base-volume",
      "detail-quote-volume",
      "detail-bid",
      "detail-ask",
      "detail-spread"
    ].forEach(id => setText(id, "—"));

    setText("current-price", "—");
    setText("price-change", "Statistics unavailable from this source");
    setText("indicator-rsi", "—");
    setText("indicator-ema", "—");
    setText("indicator-ema50", "—");
    setText("indicator-volatility", "—");
    setText("indicator-rsi-label", "No candle data");
    setText("chart-ohlc", "OHLC —");
    setText("orderbook-asks", "");
    setText("orderbook-bids", "");
    setText("orderbook-spread", "Order book unavailable for this source");
  }

  function updateTickerStats(ticker) {
    const last = Number(ticker.lastPrice);
    const change = Number(ticker.priceChangePercent);
    const high = Number(ticker.highPrice);
    const low = Number(ticker.lowPrice);
    const open = Number(ticker.openPrice);
    const baseVolume = Number(ticker.volume);
    const quoteVolume = Number(ticker.quoteVolume);

    setText("current-price", formatPrice(last));
    setText("price-change", `${formatPercent(change)} · 24H`);
    setChangeColor($("price-change"), change);

    setText("stat-high", formatPrice(high));
    setText("stat-low", formatPrice(low));
    setText("stat-volume", formatCompact(quoteVolume));
    setText("stat-change", formatPercent(change));
    setChangeColor($("stat-change"), change);

    setText("detail-last", formatPrice(last));
    setText("detail-change", formatPercent(change));
    setChangeColor($("detail-change"), change);
    setText("detail-high", formatPrice(high));
    setText("detail-low", formatPrice(low));
    setText("detail-open", formatPrice(open));
    setText("detail-base-volume", formatCompact(baseVolume));
    setText("detail-quote-volume", formatCompact(quoteVolume));

    renderWatchlist();
    updateMarketOverviewValue(ticker);
  }

  function updateMarketOverviewValue(ticker) {
    if (ticker.symbol === "BTCUSDT") {
      setText("overview-btc", formatPrice(ticker.lastPrice));
      setText("overview-btc-change", formatPercent(ticker.priceChangePercent));
      setChangeColor($("overview-btc-change"), ticker.priceChangePercent);
    }

    if (ticker.symbol === "ETHUSDT") {
      setText("overview-eth", formatPrice(ticker.lastPrice));
      setText("overview-eth-change", formatPercent(ticker.priceChangePercent));
      setChangeColor($("overview-eth-change"), ticker.priceChangePercent);
    }
  }

  function createCharts() {
    const chartElement = $("price-chart");
    const volumeElement = $("volume-chart");

    if (!chartElement || !volumeElement || !window.LightweightCharts) {
      throw new Error("Lightweight Charts library did not load.");
    }

    if (state.chart) {
      state.chart.remove();
      state.chart = null;
    }

    if (state.volumeChart) {
      state.volumeChart.remove();
      state.volumeChart = null;
    }

    const commonLayout = {
      background: { color: "#0d0f10" },
      textColor: "#85877f",
      fontFamily: "DM Mono, monospace"
    };

    state.chart = LightweightCharts.createChart(chartElement, {
      width: chartElement.clientWidth,
      height: chartElement.clientHeight,
      layout: commonLayout,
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
        mode: LightweightCharts.CrosshairMode.Normal
      },
      handleScroll: true,
      handleScale: true
    });

    state.candleSeries = state.chart.addCandlestickSeries({
      upColor: "#64b995",
      downColor: "#d47770",
      borderUpColor: "#64b995",
      borderDownColor: "#d47770",
      wickUpColor: "#64b995",
      wickDownColor: "#d47770",
      priceLineColor: "#c5a46a"
    });

    state.volumeChart = LightweightCharts.createChart(volumeElement, {
      width: volumeElement.clientWidth,
      height: volumeElement.clientHeight,
      layout: commonLayout,
      grid: {
        vertLines: { color: "#1d2021" },
        horzLines: { color: "#1d2021" }
      },
      rightPriceScale: {
        borderColor: "#272a2b"
      },
      timeScale: {
        visible: false,
        borderColor: "#272a2b"
      },
      handleScroll: false,
      handleScale: false
    });

    state.volumeSeries = state.volumeChart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: ""
    });

    state.volumeChart.priceScale("").applyOptions({
      scaleMargins: {
        top: 0.1,
        bottom: 0
      }
    });

    state.chart.timeScale().subscribeVisibleLogicalRangeChange(range => {
      if (range) {
        state.volumeChart.timeScale().setVisibleLogicalRange(range);
      }
    });

    state.resizeObserver?.disconnect();

    state.resizeObserver = new ResizeObserver(() => {
      if (state.chart && chartElement.clientWidth) {
        state.chart.applyOptions({
          width: chartElement.clientWidth,
          height: chartElement.clientHeight
        });
      }

      if (state.volumeChart && volumeElement.clientWidth) {
        state.volumeChart.applyOptions({
          width: volumeElement.clientWidth,
          height: volumeElement.clientHeight
        });
      }
    });

    state.resizeObserver.observe(chartElement);
    state.resizeObserver.observe(volumeElement);
  }

  function calculateEMA(values, period) {
    if (values.length < period) return null;

    const multiplier = 2 / (period + 1);
    let ema = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;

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
      const difference = values[i] - values[i - 1];
      if (difference > 0) gains += difference;
      else losses += Math.abs(difference);
    }

    let averageGain = gains / period;
    let averageLoss = losses / period;

    for (let i = period + 1; i < values.length; i++) {
      const difference = values[i] - values[i - 1];
      const gain = Math.max(difference, 0);
      const loss = Math.max(-difference, 0);

      averageGain = (averageGain * (period - 1) + gain) / period;
      averageLoss = (averageLoss * (period - 1) + loss) / period;
    }

    if (averageLoss === 0) return 100;

    const relativeStrength = averageGain / averageLoss;
    return 100 - 100 / (1 + relativeStrength);
  }

  function calculateVolatility(values) {
    if (values.length < 2) return null;

    const returns = [];

    for (let i = 1; i < values.length; i++) {
      returns.push((values[i] - values[i - 1]) / values[i - 1]);
    }

    const average = returns.reduce((sum, value) => sum + value, 0) / returns.length;
    const variance = returns.reduce((sum, value) => {
      return sum + Math.pow(value - average, 2);
    }, 0) / returns.length;

    return Math.sqrt(variance) * 100;
  }

  function updateIndicators(candles) {
    const closes = candles.map(candle => candle.close);

    const rsi = calculateRSI(closes);
    const ema20 = calculateEMA(closes, 20);
    const ema50 = calculateEMA(closes, 50);
    const volatility = calculateVolatility(closes.slice(-30));

    setText("indicator-rsi", rsi === null ? "—" : rsi.toFixed(2));
    setText(
      "indicator-rsi-label",
      rsi === null ? "Not enough candles" :
        rsi >= 70 ? "Upper range" :
        rsi <= 30 ? "Lower range" : "Middle range"
    );

    setText("indicator-ema", ema20 === null ? "—" : formatPrice(ema20));
    setText("indicator-ema50", ema50 === null ? "—" : formatPrice(ema50));
    setText(
      "indicator-volatility",
      volatility === null ? "—" : `${volatility.toFixed(2)}%`
    );
  }

  async function loadCandles(requestId) {
    const symbol = state.symbol;
    const interval = INTERVALS[state.interval] || "1d";

    const data = await api(
      `/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=300`
    );

    if (requestId !== state.requestId || symbol !== state.symbol) return;

    const candles = data.map(row => ({
      time: Math.floor(Number(row[0]) / 1000),
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5])
    })).filter(candle => (
      Number.isFinite(candle.time) &&
      Number.isFinite(candle.open) &&
      Number.isFinite(candle.high) &&
      Number.isFinite(candle.low) &&
      Number.isFinite(candle.close)
    ));

    state.lastCandles = candles;

    state.candleSeries.setData(candles);

    state.volumeSeries.setData(
      candles.map(candle => ({
        time: candle.time,
        value: candle.volume,
        color: candle.close >= candle.open
          ? "rgba(100,185,149,.55)"
          : "rgba(212,119,112,.55)"
      }))
    );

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

  async function loadTicker(requestId) {
    const symbol = state.symbol;

    const ticker = await api(
      `/ticker/24hr?symbol=${encodeURIComponent(symbol)}`
    );

    if (requestId !== state.requestId || symbol !== state.symbol) return;

    state.tickerCache[symbol] = ticker;
    updateTickerStats(ticker);
    renderMarketTable();
  }

  async function loadOrderBook(requestId) {
    const symbol = state.symbol;

    const book = await api(
      `/depth?symbol=${encodeURIComponent(symbol)}&limit=10`
    );

    if (requestId !== state.requestId || symbol !== state.symbol) return;

    const asks = book.asks.slice(0, 5).reverse();
    const bids = book.bids.slice(0, 5);

    renderOrderBookRows("orderbook-asks", asks, "ask");
    renderOrderBookRows("orderbook-bids", bids, "bid");

    const bestAsk = Number(book.asks[0]?.[0]);
    const bestBid = Number(book.bids[0]?.[0]);

    if (Number.isFinite(bestAsk) && Number.isFinite(bestBid)) {
      const spread = bestAsk - bestBid;
      const spreadPercent = bestBid ? spread / bestBid * 100 : 0;

      setText("stat-bid", formatPrice(bestBid));
      setText("stat-ask", formatPrice(bestAsk));
      setText("detail-bid", formatPrice(bestBid));
      setText("detail-ask", formatPrice(bestAsk));
      setText("detail-spread", `${formatPrice(spread)} (${spreadPercent.toFixed(3)}%)`);
      setText("orderbook-spread", `Spread: ${formatPrice(spread)} · ${spreadPercent.toFixed(3)}%`);
    }
  }

  function renderOrderBookRows(elementId, levels, type) {
    const container = $(elementId);
    if (!container) return;

    container.replaceChildren();

    const quantities = levels.map(level => Number(level[1]));
    const maxQuantity = Math.max(...quantities, 1);
    let cumulative = 0;

    levels.forEach(level => {
      const price = Number(level[0]);
      const amount = Number(level[1]);
      cumulative += amount;

      const row = document.createElement("div");
      row.className = `book-row ${type}`;

      const depth = document.createElement("div");
      depth.className = "depth";
      depth.style.width = `${Math.max(3, amount / maxQuantity * 100)}%`;

      const priceSpan = document.createElement("span");
      priceSpan.className = "book-price";
      priceSpan.textContent = formatPrice(price);

      const amountSpan = document.createElement("span");
      amountSpan.textContent = amount.toFixed(4);

      const totalSpan = document.createElement("span");
      totalSpan.textContent = cumulative.toFixed(4);

      row.append(depth, priceSpan, amountSpan, totalSpan);
      container.append(row);
    });
  }

  function renderMarketTable() {
    const body = $("market-table-body");
    if (!body) return;

    body.replaceChildren();

    if (state.category !== "crypto") {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 7;
      cell.className = "empty-row";
      cell.textContent =
        "Detailed quote statistics for this market are not supplied by the current chart source.";
      row.append(cell);
      body.append(row);
      return;
    }

    const instruments = currentCategory().instruments;

    instruments.forEach(item => {
      const ticker = state.tickerCache[item.symbol];
      if (!ticker) return;

      const row = document.createElement("tr");
      row.className = "table-instrument";
      row.tabIndex = 0;

      const values = [
        item.short,
        "Crypto",
        formatPrice(ticker.lastPrice),
        formatPercent(ticker.priceChangePercent),
        formatPrice(ticker.highPrice),
        formatPrice(ticker.lowPrice),
        formatCompact(ticker.quoteVolume)
      ];

      values.forEach((value, index) => {
        const cell = document.createElement("td");
        cell.textContent = value;

        if (index === 3) {
          setChangeColor(cell, ticker.priceChangePercent);
        }

        row.append(cell);
      });

      const open = () => selectInstrument(item.symbol);

      row.addEventListener("click", open);
      row.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      });

      body.append(row);
    });

    if (!body.children.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 7;
      cell.className = "empty-row";
      cell.textContent = "Loading market data...";
      row.append(cell);
      body.append(row);
    }
  }

  async function loadOverview() {
    const symbols = ["BTCUSDT", "ETHUSDT"];

    await Promise.allSettled(
      symbols.map(async symbol => {
        const ticker = await api(
          `/ticker/24hr?symbol=${encodeURIComponent(symbol)}`
        );

        state.tickerCache[symbol] = ticker;
        updateMarketOverviewValue(ticker);
      })
    );

    const btc = state.tickerCache.BTCUSDT;
    if (btc) {
      setText("overview-btc", formatPrice(btc.lastPrice));
      setText("overview-btc-change", formatPercent(btc.priceChangePercent));
      setChangeColor($("overview-btc-change"), btc.priceChangePercent);
    }

    const eth = state.tickerCache.ETHUSDT;
    if (eth) {
      setText("overview-eth", formatPrice(eth.lastPrice));
      setText("overview-eth-change", formatPercent(eth.priceChangePercent));
      setChangeColor($("overview-eth-change"), eth.priceChangePercent);
    }
  }

  function showCryptoChart() {
    $("price-chart").classList.remove("hidden");
    $("volume-chart").classList.remove("hidden");
    $("tradingview-chart").classList.add("hidden");

    if (!state.chart || !state.candleSeries || !state.volumeChart) {
      createCharts();
    }
  }

  function showExternalChart(item) {
    $("price-chart").classList.add("hidden");
    $("tradingview-chart").classList.remove("hidden");

    if (!window.TradingView) {
      setText("chart-updated", "TRADINGVIEW LIBRARY NOT AVAILABLE");
      $("tradingview-chart").textContent =
        "TradingView chart could not be loaded. Check your connection.";
      return;
    }

    $("tradingview-chart").replaceChildren();

    state.tvWidget = new TradingView.widget({
      autosize: true,
      symbol: item.tv,
      interval: state.interval.toUpperCase(),
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      enable_publishing: false,
      hide_top_toolbar: false,
      hide_legend: false,
      save_image: false,
      backgroundColor: "#0d0f10",
      gridColor: "#1d2021",
      hide_side_toolbar: false,
      allow_symbol_change: false,
      container_id: "tradingview-chart"
    });

    setText("chart-source", "SOURCE: TRADINGVIEW");
    setText("chart-updated", "CHART PROVIDED BY TRADINGVIEW");
    updateSource("Chart loaded from TradingView", "TradingView");
  }

  async function loadCryptoInstrument() {
    const requestId = ++state.requestId;
    const item = getSelectedInstrument();

    if (!item) return;

    clearStats();
    updateInstrumentHeader(item);
    setText("chart-source", "SOURCE: BINANCE PUBLIC API");
    setText("data-source", "Binance Public API");
    setText("data-source-status", "Loading market data...");

    try {
      showCryptoChart();
    } catch (error) {
      console.error(error);
      setText("chart-updated", "CHART LIBRARY ERROR");
      setText("data-source-status", "Chart library unavailable");
      return;
    }

    const results = await Promise.allSettled([
      loadCandles(requestId),
      loadTicker(requestId),
      loadOrderBook(requestId)
    ]);

    if (requestId !== state.requestId) return;

    const failed = results.filter(result => result.status === "rejected");

    if (failed.length === 3) {
      setText("data-source-status", "Data connection failed");
      setText("chart-updated", "DATA UNAVAILABLE");
      console.error("Market data errors:", failed);
      return;
    }

    setText(
      "data-source-status",
      failed.length ? "Some data unavailable" : "Connected · Public API"
    );

    setText("market-status", failed.length ? "PARTIAL DATA" : "DATA CONNECTED");
    updateSource(
      failed.length ? "Some endpoints unavailable" : "Connected · Public API",
      "Binance Public API"
    );

    if (failed.length) {
      console.warn("Some market data requests failed:", failed);
    }

    renderWatchlist();
  }

  function loadExternalInstrument() {
    ++state.requestId;

    const item = getSelectedInstrument();
    if (!item) return;

    clearStats();
    updateInstrumentHeader(item);
    renderWatchlist();

    $("volume-chart").classList.add("hidden");
    $("price-chart").classList.add("hidden");
    $("tradingview-chart").classList.remove("hidden");

    setText("chart-source", "SOURCE: TRADINGVIEW");
    setText("data-source", "TradingView");
    setText("data-source-status", "Chart data supplied by TradingView");
    setText("market-status", "EXTERNAL CHART");

    showExternalChart(item);
  }

  async function selectInstrument(symbol) {
    state.symbol = symbol;

    renderWatchlist();

    if (state.category === "crypto") {
      await loadCryptoInstrument();
    } else {
      loadExternalInstrument();
    }
  }

  function selectCategory(category) {
    if (!CONFIG.categories[category]) return;

    state.category = category;
    state.symbol = CONFIG.categories[category].instruments[0].symbol;

    renderTabs();
    renderWatchlist();

    if (category === "crypto") {
      $("volume-chart").classList.remove("hidden");
      loadCryptoInstrument();
    } else {
      loadExternalInstrument();
    }
  }

  function selectInterval(interval) {
    if (!INTERVALS[interval]) return;

    state.interval = interval;
    renderTimeframes();

    if (state.category === "crypto") {
      loadCryptoInstrument();
    } else {
      loadExternalInstrument();
    }
  }

  async function refreshSelected() {
    if (state.category !== "crypto") return;

    const requestId = ++state.requestId;
    const symbol = state.symbol;

    const results = await Promise.allSettled([
      loadCandles(requestId),
      loadTicker(requestId),
      loadOrderBook(requestId)
    ]);

    if (requestId !== state.requestId || symbol !== state.symbol) return;

    const failed = results.filter(result => result.status === "rejected");

    if (failed.length) {
      setText("data-source-status", "Update incomplete");
      console.warn("Refresh errors:", failed);
    } else {
      setText("data-source-status", "Connected · Updated");
    }

    updateSource("Connected · Public API", "Binance Public API");
  }

  function bindEvents() {
    $("market-tabs").addEventListener("click", event => {
      const button = event.target.closest("[data-category]");
      if (!button) return;
      selectCategory(button.dataset.category);
    });

    $("timeframes").addEventListener("click", event => {
      const button = event.target.closest("[data-interval]");
      if (!button) return;
      selectInterval(button.dataset.interval);
    });

    $("instrument-search").addEventListener("input", renderWatchlist);
  }

  async function loadInitialMarketData() {
    await loadOverview();

    if (state.category === "crypto") {
      await Promise.allSettled(
        currentCategory().instruments.map(async item => {
          const ticker = await api(
            `/ticker/24hr?symbol=${encodeURIComponent(item.symbol)}`
          );

          state.tickerCache[item.symbol] = ticker;
        })
      );

      renderWatchlist();
      renderMarketTable();
      await loadCryptoInstrument();
    }
  }

  function init() {
    updateClock();
    window.setInterval(updateClock, 1000);

    bindEvents();
    renderTabs();
    renderTimeframes();

    const initial = getSelectedInstrument();
    if (initial) updateInstrumentHeader(initial);

    loadInitialMarketData().catch(error => {
      console.error("Initial market data error:", error);
      setText("data-source-status", "Connection failed");
      setText("chart-updated", "UNABLE TO LOAD MARKET DATA");
    });

    state.refreshTimer = window.setInterval(() => {
      refreshSelected();
      loadOverview();
    }, CONFIG.refreshInterval);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
