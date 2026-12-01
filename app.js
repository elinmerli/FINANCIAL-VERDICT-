"use strict";

(() => {
  const CONFIG = window.MA_CONFIG;

  if (!CONFIG) {
    console.error("MA_CONFIG was not loaded.");
    return;
  }

  const $ = (id) => document.getElementById(id);

  const state = {
    category: CONFIG.defaultCategory,
    symbol: CONFIG.defaultSymbol,
    interval: CONFIG.defaultInterval,
    candles: [],
    quote: null,
    orderBook: null,
    chart: null,
    candleSeries: null,
    volumeSeries: null,
    volumeChart: null,
    volumeHistogram: null,
    refreshTimer: null,
    resizeObserver: null,
    requestNumber: 0,
    activeBinanceBase: CONFIG.binanceBases[0],
    chartReady: false
  };

  const number = (value, digits = 2) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";

    return n.toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  };

  const compact = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";

    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 2
    }).format(n);
  };

  const signedPercent = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return "—";

    return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
  };

  const setText = (id, value) => {
    const el = $(id);
    if (el) el.textContent = value == null ? "—" : String(value);
  };

  const setClass = (id, className) => {
    const el = $(id);
    if (el) el.className = className;
  };

  const selectedInstrument = () => {
    const group = CONFIG.categories[state.category];
    return group.instruments.find(item => item.symbol === state.symbol)
      || group.instruments[0];
  };

  const isCrypto = () => state.category === "crypto";

  function setMessage(message, type = "") {
    const strip = $("error-strip");
    if (strip) strip.className = `error-strip ${type}`;

    setText("error-message", message);
  }

  function setConnection(status, color) {
    const el = $("connection-indicator");
    if (!el) return;

    el.textContent = status;
    el.style.color = color || "var(--gold)";
  }

  function updateClock() {
    const now = new Date();

    setText(
      "market-clock",
      now.toISOString().slice(11, 19) + " UTC"
    );

    setText(
      "current-date",
      now.toISOString().slice(0, 10)
    );

    setText(
      "footer-time",
      "UTC " + now.toISOString().slice(11, 19)
    );
  }

  function clearStats(message = "—") {
    const ids = [
      "current-price", "price-change",
      "stat-high", "stat-low", "stat-volume",
      "stat-change", "stat-bid", "stat-ask",
      "detail-last", "detail-change", "detail-high",
      "detail-low", "detail-open", "detail-base-volume",
      "detail-quote-volume", "detail-bid", "detail-ask",
      "detail-spread", "indicator-rsi", "indicator-ema",
      "indicator-ema50", "indicator-volatility",
      "orderbook-spread", "volume-summary"
    ];

    ids.forEach(id => setText(id, message));

    ["orderbook-asks", "orderbook-bids"].forEach(id => {
      const el = $(id);
      if (el) el.replaceChildren();
    });
  }

  function setInstrumentHeader() {
    const instrument = selectedInstrument();

    setText("instrument-category", CONFIG.categories[state.category].title);
    setText("instrument-name", instrument.name);
    setText("instrument-symbol", instrument.symbol);
    setText("instrument-subtitle", `${instrument.name} · ${instrument.symbol}`);
    setText("chart-instrument", instrument.symbol);

    if (state.category === "crypto") {
      setText("chart-source", "SOURCE: BINANCE PUBLIC API");
      setText("statistics-source", "SOURCE: BINANCE SPOT API");
    } else {
      setText("chart-source", "SOURCE: TRADINGVIEW");
      setText("statistics-source", "LIVE STATISTICS NOT AVAILABLE FROM THIS EMBED");
    }
  }

  function updateActiveButtons() {
    document.querySelectorAll("[data-category]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.category === state.category
      );
    });

    document.querySelectorAll("[data-interval]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.interval === state.interval
      );
    });
  }

  function makeUrl(base, endpoint, params = {}) {
    const url = new URL(`${base}/${endpoint}`);

    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    });

    return url.toString();
  }

  async function fetchJson(url, timeout = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        method: "GET",
        mode: "cors",
        cache: "no-store",
        signal: controller.signal,
        headers: { "Accept": "application/json" }
      });

      const text = await response.text();

      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`Invalid JSON response (HTTP ${response.status})`);
      }

      if (!response.ok) {
        const message = data && data.msg ? data.msg : response.statusText;
        throw new Error(`HTTP ${response.status}: ${message}`);
      }

      if (data && data.code && Number(data.code) < 0) {
        throw new Error(data.msg || `API error ${data.code}`);
      }

      return data;
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("Request timed out");
      }

      if (error instanceof TypeError) {
        throw new Error("Network/CORS error: browser could not reach API");
      }

      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function binanceRequest(endpoint, params = {}) {
    const failures = [];

    const bases = [
      state.activeBinanceBase,
      ...CONFIG.binanceBases.filter(base => base !== state.activeBinanceBase)
    ];

    for (const base of bases) {
      try {
        const url = makeUrl(base, endpoint, params);
        const result = await fetchJson(url);

        state.activeBinanceBase = base;
        return result;
      } catch (error) {
        failures.push(`${base}: ${error.message}`);
      }
    }

    throw new Error(
      "All Binance endpoints failed. " + failures.join(" | ")
    );
  }

  async function loadCryptoQuote(symbol) {
    const data = await binanceRequest("ticker/24hr", { symbol });

    const price = Number(data.lastPrice);
    const change = Number(data.priceChangePercent);

    if (!Number.isFinite(price)) {
      throw new Error("Binance returned an invalid last price");
    }

    state.quote = data;
    renderQuote(data);

    return data;
  }

  function renderQuote(data) {
    const price = Number(data.lastPrice);
    const change = Number(data.priceChangePercent);
    const high = Number(data.highPrice);
    const low = Number(data.lowPrice);
    const open = Number(data.openPrice);
    const baseVolume = Number(data.volume);
    const quoteVolume = Number(data.quoteVolume);

    setText("current-price", number(price, 2));

    setText("price-change", signedPercent(change));
    setClass(
      "price-change",
      `price-change ${change > 0 ? "positive" : change < 0 ? "negative" : "neutral"}`
    );

    setText("stat-high", number(high, 2));
    setText("stat-low", number(low, 2));
    setText("stat-volume", compact(quoteVolume));
    setText("stat-change", signedPercent(change));

    setText("detail-last", number(price, 4));
    setText("detail-change", signedPercent(change));
    setText("detail-high", number(high, 4));
    setText("detail-low", number(low, 4));
    setText("detail-open", number(open, 4));
    setText("detail-base-volume", compact(baseVolume));
    setText("detail-quote-volume", compact(quoteVolume));

    setText("volume-summary", compact(quoteVolume) + " USDT");

    setText("global-data-status", "LIVE DATA");
    setText("last-updated", "Quote updated " + new Date().toLocaleTimeString());
    setText("detail-updated", "UPDATED " + new Date().toLocaleTimeString());

    setConnection("CONNECTED", "var(--green)");
  }

  async function loadCryptoCandles(symbol, interval) {
    const data = await binanceRequest("klines", {
      symbol,
      interval: CONFIG.intervals[interval] || "1d",
      limit: 300
    });

    if (!Array.isArray(data) || data.length === 0) {
      throw new Error("Binance returned no candlesticks");
    }

    const candles = data.map(row => ({
      time: Math.floor(Number(row[0]) / 1000),
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5])
    })).filter(candle =>
      Number.isFinite(candle.time) &&
      Number.isFinite(candle.open) &&
      Number.isFinite(candle.high) &&
      Number.isFinite(candle.low) &&
      Number.isFinite(candle.close)
    );

    if (candles.length < 2) {
      throw new Error("Not enough valid candles returned");
    }

    state.candles = candles;

    renderCandles(candles);
    calculateIndicators(candles);
    renderOhlc(candles[candles.length - 1]);

    setText("chart-status", `Loaded ${candles.length} candles · Binance`);
    setText("chart-updated", "UPDATED " + new Date().toLocaleTimeString());

    return candles;
  }

  async function loadCryptoBook(symbol) {
    const data = await binanceRequest("depth", {
      symbol,
      limit: 10
    });

    if (!data || !Array.isArray(data.bids) || !Array.isArray(data.asks)) {
      throw new Error("Invalid order book response");
    }

    state.orderBook = data;
    renderOrderBook(data);

    return data;
  }

  function renderOhlc(candle) {
    setText(
      "chart-ohlc",
      `O ${number(candle.open, 2)}  H ${number(candle.high, 2)}  L ${number(candle.low, 2)}  C ${number(candle.close, 2)}`
    );
  }

  function createCharts() {
    if (!window.LightweightCharts) {
      setMessage("Chart library did not load. Check internet access.", "error");
      return false;
    }

    const priceElement = $("price-chart");
    const volumeElement = $("volume-chart");

    if (!priceElement || !volumeElement) return false;

    if (state.chart) {
      state.chart.remove();
      state.chart = null;
    }

    if (state.volumeChart) {
      state.volumeChart.remove();
      state.volumeChart = null;
    }

    const commonOptions = {
      layout: {
        background: { color: "#10100f" },
        textColor: "#898579",
        fontFamily: "DM Mono, monospace",
        fontSize: 10
      },
      grid: {
        vertLines: { color: "#1d1c18" },
        horzLines: { color: "#1d1c18" }
      },
      rightPriceScale: {
        borderColor: "#292720",
        scaleMargins: { top: 0.12, bottom: 0.12 }
      },
      timeScale: {
        borderColor: "#292720",
        timeVisible: true,
        secondsVisible: false
      },
      crosshair: {
        vertLine: { color: "#8f7950", width: 1, style: 2 },
        horzLine: { color: "#8f7950", width: 1, style: 2 }
      },
      handleScroll: true,
      handleScale: true
    };

    state.chart = LightweightCharts.createChart(priceElement, {
      ...commonOptions,
      width: priceElement.clientWidth,
      height: priceElement.clientHeight
    });

    state.candleSeries = state.chart.addCandlestickSeries({
      upColor: "#63b58b",
      downColor: "#d47770",
      borderUpColor: "#63b58b",
      borderDownColor: "#d47770",
      wickUpColor: "#63b58b",
      wickDownColor: "#d47770",
      priceLineColor: "#c8a96a"
    });

    state.volumeChart = LightweightCharts.createChart(volumeElement, {
      ...commonOptions,
      width: volumeElement.clientWidth,
      height: volumeElement.clientHeight,
      rightPriceScale: {
        borderColor: "#292720",
        scaleMargins: { top: 0.08, bottom: 0.05 }
      }
    });

    state.volumeHistogram = state.volumeChart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false
    });

    state.volumeChart.priceScale("").applyOptions({
      scaleMargins: { top: 0.08, bottom: 0 }
    });

    state.chart.timeScale().subscribeVisibleLogicalRangeChange(range => {
      if (range && state.volumeChart) {
        state.volumeChart.timeScale().setVisibleLogicalRange(range);
      }
    });

    state.volumeChart.timeScale().subscribeVisibleLogicalRangeChange(range => {
      if (range && state.chart) {
        state.chart.timeScale().setVisibleLogicalRange(range);
      }
    });

    if (state.resizeObserver) {
      state.resizeObserver.disconnect();
    }

    state.resizeObserver = new ResizeObserver(() => {
      if (!state.chart || !state.volumeChart) return;

      state.chart.applyOptions({
        width: priceElement.clientWidth,
        height: priceElement.clientHeight
      });

      state.volumeChart.applyOptions({
        width: volumeElement.clientWidth,
        height: volumeElement.clientHeight
      });
    });

    state.resizeObserver.observe(priceElement);
    state.resizeObserver.observe(volumeElement);

    state.chartReady = true;
    return true;
  }

  function renderCandles(candles) {
    if (!$("price-chart")) return;

    $("price-chart").classList.remove("hidden");
    $("tradingview-chart").classList.add("hidden");

    if (!state.chart || !state.candleSeries) {
      if (!createCharts()) return;
    }

    const chartData = candles.map(candle => ({
      time: candle.time,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close
    }));

    const volumeData = candles.map(candle => ({
      time: candle.time,
      value: candle.volume,
      color: candle.close >= candle.open
        ? "rgba(99,181,139,.48)"
        : "rgba(212,119,112,.48)"
    }));

    state.candleSeries.setData(chartData);
    state.volumeHistogram.setData(volumeData);

    state.chart.timeScale().fitContent();
    state.volumeChart.timeScale().fitContent();
  }

  function renderOrderBook(book) {
    const asksElement = $("orderbook-asks");
    const bidsElement = $("orderbook-bids");

    if (!asksElement || !bidsElement) return;

    asksElement.replaceChildren();
    bidsElement.replaceChildren();

    const asks = book.asks.slice(0, 5).reverse();
    const bids = book.bids.slice(0, 5);

    let askTotal = 0;
    asks.forEach(item => askTotal += Number(item[1]));

    let bidTotal = 0;
    bids.forEach(item => bidTotal += Number(item[1]));

    const maxTotal = Math.max(askTotal, bidTotal, 1);

    let cumulativeAsk = 0;

    asks.forEach(([price, amount]) => {
      cumulativeAsk += Number(amount);

      asksElement.appendChild(
        createBookRow(
          price,
          amount,
          cumulativeAsk,
          cumulativeAsk / maxTotal * 100,
          "ask"
        )
      );
    });

    let cumulativeBid = 0;

    bids.forEach(([price, amount]) => {
      cumulativeBid += Number(amount);

      bidsElement.appendChild(
        createBookRow(
          price,
          amount,
          cumulativeBid,
          cumulativeBid / maxTotal * 100,
          "bid"
        )
      );
    });

    const bestBid = Number(book.bids[0][0]);
    const bestAsk = Number(book.asks[0][0]);
    const spread = bestAsk - bestBid;

    setText("stat-bid", number(bestBid, 2));
    setText("stat-ask", number(bestAsk, 2));
    setText("detail-bid", number(bestBid, 4));
    setText("detail-ask", number(bestAsk, 4));
    setText("detail-spread", number(spread, 6));
    setText("orderbook-spread", number(spread, 4));
  }

  function createBookRow(price, amount, total, width, type) {
    const row = document.createElement("div");
    row.className = `book-row ${type}`;

    const depth = document.createElement("div");
    depth.className = "book-depth";
    depth.style.width = `${Math.max(0, Math.min(100, width))}%`;

    const priceEl = document.createElement("span");
    priceEl.className = "book-price";
    priceEl.textContent = number(price, 2);

    const amountEl = document.createElement("span");
    amountEl.textContent = number(amount, 4);

    const totalEl = document.createElement("span");
    totalEl.textContent = number(total, 4);

    row.append(depth, priceEl, amountEl, totalEl);
    return row;
  }

  function ema(values, period) {
    if (values.length < period) return null;

    const multiplier = 2 / (period + 1);
    let result = values.slice(0, period)
      .reduce((sum, value) => sum + value, 0) / period;

    for (let i = period; i < values.length; i++) {
      result = (values[i] - result) * multiplier + result;
    }

    return result;
  }

  function rsi(values, period = 14) {
    if (values.length <= period) return null;

    let gains = 0;
    let losses = 0;

    for (let i = 1; i <= period; i++) {
      const change = values[i] - values[i - 1];

      if (change >= 0) gains += change;
      else losses -= change;
    }

    let averageGain = gains / period;
    let averageLoss = losses / period;

    for (let i = period + 1; i < values.length; i++) {
      const change = values[i] - values[i - 1];
      const gain = Math.max(change, 0);
      const loss = Math.max(-change, 0);

      averageGain = ((averageGain * (period - 1)) + gain) / period;
      averageLoss = ((averageLoss * (period - 1)) + loss) / period;
    }

    if (averageLoss === 0) return 100;

    const rs = averageGain / averageLoss;
    return 100 - (100 / (1 + rs));
  }

  function calculateIndicators(candles) {
    const closes = candles.map(candle => candle.close);

    const rsiValue = rsi(closes, 14);
    const ema20 = ema(closes, 20);
    const ema50 = ema(closes, 50);

    const returns = [];

    for (let i = 1; i < closes.length; i++) {
      if (closes[i - 1] !== 0) {
        returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
      }
    }

    let volatility = null;

    if (returns.length > 1) {
      const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
      const variance = returns.reduce(
        (sum, value) => sum + Math.pow(value - mean, 2),
        0
      ) / (returns.length - 1);

      volatility = Math.sqrt(variance) * 100;
    }

    setText("indicator-rsi", rsiValue === null ? "Insufficient candles" : number(rsiValue, 2));
    setText("indicator-ema", ema20 === null ? "Insufficient candles" : number(ema20, 2));
    setText("indicator-ema50", ema50 === null ? "Insufficient candles" : number(ema50, 2));
    setText("indicator-volatility", volatility === null ? "Insufficient candles" : number(volatility, 3) + "%");

    setText(
      "indicator-note",
      `Calculated from ${candles.length} loaded candles · RSI period 14`
    );
  }

  function showTradingView(instrument) {
    const chartElement = $("price-chart");
    const tvElement = $("tradingview-chart");

    if (!chartElement || !tvElement) return;

    chartElement.classList.add("hidden");
    tvElement.classList.remove("hidden");
    tvElement.replaceChildren();

    const wrapper = document.createElement("div");
    wrapper.className = "tradingview-widget-container";
    wrapper.style.width = "100%";
    wrapper.style.height = "100%";

    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    widget.style.width = "100%";
    widget.style.height = "100%";

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;

    const config = {
      autosize: true,
      symbol: instrument.tv,
      interval: state.interval === "1m" ? "1" :
        state.interval === "5m" ? "5" :
        state.interval === "15m" ? "15" :
        state.interval === "1h" ? "60" :
        state.interval === "4h" ? "240" :
        state.interval === "1w" ? "W" : "D",
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "#10100f",
      gridColor: "rgba(200,169,106,0.08)",
      hide_top_toolbar: false,
      hide_legend: false,
      save_image: false,
      calendar: false,
      hide_volume: false,
      support_host: "https://www.tradingview.com"
    };

    script.textContent = JSON.stringify(config);

    wrapper.append(widget, script);
    tvElement.appendChild(wrapper);

    setText("chart-status", "Chart provided by TradingView");
    setText("chart-updated", "TRADINGVIEW EMBED");
    setText("chart-ohlc", "OHLC statistics are not supplied by this embed");
  }

  function setUnavailable(message) {
    setText("global-data-status", "DATA LIMITED");
    setText("last-updated", message);
    setText("chart-status", message);
    setText("chart-updated", "NO CANDLE DATA");

    setText("indicator-rsi", "—");
    setText("indicator-ema", "—");
    setText("indicator-ema50", "—");
    setText("indicator-volatility", "—");
    setText("indicator-note", "No candle data available for calculation.");

    setMessage(message, "error");
    setConnection("DATA ERROR", "var(--red)");
  }

  function renderWatchlist() {
    const container = $("watchlist");
    if (!container) return;

    const instruments = CONFIG.categories[state.category].instruments;
    const search = ($("instrument-search")?.value || "").trim().toLowerCase();

    container.replaceChildren();

    instruments
      .filter(item =>
        item.symbol.toLowerCase().includes(search) ||
        item.name.toLowerCase().includes(search)
      )
      .forEach(item => {
        const button = document.createElement("button");
        button.className = "watch-item";
        button.classList.toggle("selected", item.symbol === state.symbol);

        const name = document.createElement("span");
        name.className = "watch-name";

        const symbol = document.createElement("span");
        symbol.className = "watch-symbol";
        symbol.textContent = item.symbol;

        const description = document.createElement("span");
        description.className = "watch-description";
        description.textContent = item.name;

        name.append(symbol, description);

        const values = document.createElement("span");
        values.className = "watch-values";

        const price = document.createElement("span");
        price.className = "watch-price";
        price.textContent = item.symbol === state.symbol && state.quote
          ? number(state.quote.lastPrice, 2)
          : "—";

        const change = document.createElement("span");
        change.className = "watch-change";
        change.textContent = item.symbol === state.symbol && state.quote
          ? signedPercent(state.quote.priceChangePercent)
          : "—";

        values.append(price, change);
        button.append(name, values);

        button.addEventListener("click", () => {
          selectInstrument(item.symbol);
        });

        container.appendChild(button);
      });

    if (!container.children.length) {
      const empty = document.createElement("div");
      empty.className = "empty-row";
      empty.textContent = "No matching instruments";
      container.appendChild(empty);
    }
  }

  function renderMarketTable() {
    const tbody = $("market-table-body");
    if (!tbody) return;

    tbody.replaceChildren();

    const instruments = CONFIG.categories[state.category].instruments;

    instruments.forEach(item => {
      const tr = document.createElement("tr");

      const nameCell = document.createElement("td");
      nameCell.textContent = item.name;

      const symbolCell = document.createElement("td");
      symbolCell.className = "table-symbol";
      symbolCell.textContent = item.symbol;

      const cells = [nameCell, symbolCell];

      const isSelected = item.symbol === state.symbol;
      const quote = isSelected ? state.quote : null;

      const priceCell = document.createElement("td");
      priceCell.textContent = quote ? number(quote.lastPrice, 2) : "—";

      const changeCell = document.createElement("td");
      changeCell.textContent = quote ? signedPercent(quote.priceChangePercent) : "—";

      if (quote) {
        changeCell.className = Number(quote.priceChangePercent) >= 0
          ? "positive" : "negative";
      }

      const highCell = document.createElement("td");
      highCell.textContent = quote ? number(quote.highPrice, 2) : "—";

      const lowCell = document.createElement("td");
      lowCell.textContent = quote ? number(quote.lowPrice, 2) : "—";

      const volumeCell = document.createElement("td");
      volumeCell.textContent = quote ? compact(quote.quoteVolume) : "—";

      const statusCell = document.createElement("td");
      statusCell.textContent = quote ? "LIVE" : "SELECT TO LOAD";
      statusCell.className = quote ? "positive" : "";

      cells.push(priceCell, changeCell, highCell, lowCell, volumeCell, statusCell);
      cells.forEach(cell => tr.appendChild(cell));

      tr.addEventListener("click", () => selectInstrument(item.symbol));
      tbody.appendChild(tr);
    });
  }

  function clearNonCryptoStatistics() {
    clearStats("Not supplied");
    setText("indicator-note", "Select a crypto instrument for calculated indicators.");
    setText("chart-status", "TradingView chart is loading.");
    setText("global-data-status", "TRADINGVIEW CHART");
    setConnection("CHART EMBED", "var(--gold)");
  }

  async function loadCrypto() {
    const symbol = state.symbol;
    const interval = state.interval;
    const requestId = ++state.requestNumber;

    setInstrumentHeader();
    setMessage("Connecting to Binance public market data…");
    setConnection("CONNECTING", "var(--gold)");

    const results = await Promise.allSettled([
      loadCryptoQuote(symbol),
      loadCryptoCandles(symbol, interval),
      loadCryptoBook(symbol)
    ]);

    if (requestId !== state.requestNumber) return;

    const quoteResult = results[0];
    const candleResult = results[1];
    const bookResult = results[2];

    const errors = [];

    if (quoteResult.status === "rejected") {
      errors.push("Quote: " + quoteResult.reason.message);
    }

    if (candleResult.status === "rejected") {
      errors.push("Candles: " + candleResult.reason.message);
    }

    if (bookResult.status === "rejected") {
      errors.push("Order book: " + bookResult.reason.message);
      setText("stat-bid", "Unavailable");
      setText("stat-ask", "Unavailable");
      setText("detail-bid", "Unavailable");
      setText("detail-ask", "Unavailable");
      setText("detail-spread", "Unavailable");
      setText("orderbook-spread", "Unavailable");
    }

    renderWatchlist();
    renderMarketTable();

    if (errors.length === 0) {
      setMessage(
        `Connected to Binance · ${state.activeBinanceBase}`,
        "success"
      );
      setConnection("CONNECTED", "var(--green)");
      setText("global-data-status", "LIVE DATA");
    } else {
      setMessage(errors.join(" | "), "error");
      setConnection("PARTIAL DATA", "var(--gold)");
      setText("global-data-status", "PARTIAL DATA");
    }
  }

  async function loadNonCrypto() {
    const instrument = selectedInstrument();

    setInstrumentHeader();
    clearNonCryptoStatistics();
    showTradingView(instrument);

    setText(
      "chart-status",
      `TradingView chart · ${instrument.tv}`
    );

    setMessage(
      "TradingView chart loaded. Separate numerical statistics are not provided by this embed.",
      "success"
    );

    renderWatchlist();
    renderMarketTable();
  }

  async function loadSelected() {
    clearTimeout(state.refreshTimer);

    if (isCrypto()) {
      await loadCrypto();

      state.refreshTimer = setTimeout(() => {
        if (isCrypto()) loadSelected();
      }, CONFIG.refreshCrypto);
    } else {
      await loadNonCrypto();
    }
  }

  async function selectInstrument(symbol) {
    state.symbol = symbol;
    state.quote = null;
    state.orderBook = null;
    state.candles = [];

    clearStats();
    updateActiveButtons();
    renderWatchlist();
    renderMarketTable();

    await loadSelected();
  }

  async function selectCategory(category) {
    if (!CONFIG.categories[category]) return;

    clearTimeout(state.refreshTimer);

    state.category = category;
    state.symbol = CONFIG.categories[category].instruments[0].symbol;
    state.quote = null;
    state.orderBook = null;
    state.candles = [];

    clearStats();
    updateActiveButtons();
    setInstrumentHeader();
    renderWatchlist();
    renderMarketTable();

    await loadSelected();
  }

  function bindEvents() {
    $("market-tabs")?.addEventListener("click", event => {
      const button = event.target.closest("[data-category]");
      if (!button) return;
      selectCategory(button.dataset.category);
    });

    $("timeframes")?.addEventListener("click", event => {
      const button = event.target.closest("[data-interval]");
      if (!button) return;

      const interval = button.dataset.interval;
      if (!CONFIG.intervals[interval]) return;

      state.interval = interval;
      updateActiveButtons();

      if (isCrypto()) {
        loadSelected();
      } else {
        showTradingView(selectedInstrument());
      }
    });

    $("instrument-search")?.addEventListener("input", renderWatchlist);

    window.addEventListener("beforeunload", () => {
      clearTimeout(state.refreshTimer);

      if (state.resizeObserver) {
        state.resizeObserver.disconnect();
      }
    });
  }

  function initialize() {
    updateClock();
    setInterval(updateClock, 1000);

    bindEvents();
    updateActiveButtons();
    setInstrumentHeader();
    renderWatchlist();
    renderMarketTable();

    if (isCrypto()) {
      loadSelected();
    }
  }

  initialize();
})();
