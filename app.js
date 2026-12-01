
"use strict";

(() => {
  const C = window.MA_CONFIG;
  const $ = id => document.getElementById(id);

  if (!C) {
    console.error("MA_CONFIG не найден.");
    return;
  }

  const state = {
    category: C.defaultCategory,
    symbol: C.defaultSymbol,
    interval: C.defaultInterval,
    chart: null,
    candles: null,
    volumeChart: null,
    volume: null,
    refreshTimer: null,
    candleTimer: null,
    requestId: 0,
    cache: {},
    tvWidget: null
  };

  const number = value => {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };

  function text(id, value) {
    const el = $(id);
    if (el) el.textContent = value == null || value === "" ? "—" : String(value);
  }

  function price(value) {
    const n = number(value);
    if (n === null) return "—";

    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: n >= 100 ? 2 : n >= 1 ? 2 : 4,
      maximumFractionDigits: n >= 100 ? 2 : n >= 1 ? 4 : 7
    }).format(n);
  }

  function compact(value) {
    const n = number(value);
    return n === null ? "—" : new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 2
    }).format(n);
  }

  function pct(value) {
    const n = number(value);
    return n === null ? "—" : `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
  }

  function color(id, value) {
    const el = $(id);
    if (!el) return;

    el.classList.remove("positive", "negative");

    const n = number(value);
    if (n !== null) el.classList.add(n >= 0 ? "positive" : "negative");
  }

  function timeNow() {
    return new Date().toLocaleTimeString("ru-RU");
  }

  function category() {
    return C.categories[state.category];
  }

  function instrument() {
    return category().instruments.find(x => x.symbol === state.symbol);
  }

  async function getJSON(url) {
    const response = await fetch(url, { cache: "no-store" });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || data.status === "error" || data.code || data.error) {
      throw new Error(data.message || data.error || `HTTP ${response.status}`);
    }

    return data;
  }

  async function twelve(action, symbol, interval) {
    if (!C.dataProxy || C.dataProxy.includes("YOUR-WORKER")) {
      throw new Error("Сначала подключи адрес Cloudflare Worker в config.js.");
    }

    const url = new URL(C.dataProxy);
    url.searchParams.set("action", action);
    url.searchParams.set("symbol", symbol);

    if (interval) url.searchParams.set("interval", interval);

    return getJSON(url.toString());
  }

  function updateClock() {
    const now = timeNow();
    text("clock", now);
    text("footer-time", new Date().toLocaleDateString("ru-RU"));
  }

  function setSource(source, status) {
    text("data-source", source);
    text("data-source-status", status);
    text("detail-updated", timeNow());
    text("chart-updated", `UPDATED ${timeNow()}`);
  }

  function setUnavailable(message) {
    const ids = [
      "stat-high", "stat-low", "stat-volume", "stat-change",
      "stat-bid", "stat-ask", "detail-last", "detail-change",
      "detail-high", "detail-low", "detail-open",
      "detail-base-volume", "detail-quote-volume",
      "detail-bid", "detail-ask", "detail-spread"
    ];

    ids.forEach(id => text(id, message));

    text("current-price", message);
    text("price-change", message);
    text("indicator-rsi", "—");
    text("indicator-ema", "—");
    text("indicator-ema50", "—");
    text("indicator-volatility", "—");
    text("indicator-rsi-label", "No indicator data");
    text("orderbook-asks", "");
    text("orderbook-bids", "");
    text("orderbook-spread", message);
  }

  function createCharts() {
    if (!window.LightweightCharts) {
      throw new Error("Библиотека Lightweight Charts не загрузилась.");
    }

    const chartEl = $("price-chart");
    const volumeEl = $("volume-chart");

    if (state.chart) state.chart.remove();
    if (state.volumeChart) state.volumeChart.remove();

    const baseOptions = {
      layout: {
        background: { color: "#0d0f10" },
        textColor: "#85877f",
        fontFamily: "DM Mono, monospace"
      },
      grid: {
        vertLines: { color: "#1d2021" },
        horzLines: { color: "#1d2021" }
      },
      rightPriceScale: { borderColor: "#272a2b" },
      timeScale: { borderColor: "#272a2b", timeVisible: true },
      crosshair: {
        mode: LightweightCharts.CrosshairMode.Normal
      }
    };

    state.chart = LightweightCharts.createChart(chartEl, {
      ...baseOptions,
      width: chartEl.clientWidth,
      height: chartEl.clientHeight
    });

    state.candles = state.chart.addCandlestickSeries({
      upColor: "#64b995",
      downColor: "#d47770",
      borderUpColor: "#64b995",
      borderDownColor: "#d47770",
      wickUpColor: "#64b995",
      wickDownColor: "#d47770"
    });

    state.volumeChart = LightweightCharts.createChart(volumeEl, {
      ...baseOptions,
      width: volumeEl.clientWidth,
      height: volumeEl.clientHeight,
      timeScale: {
        visible: false,
        borderColor: "#272a2b"
      }
    });

    state.volume = state.volumeChart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: ""
    });

    state.volumeChart.priceScale("").applyOptions({
      scaleMargins: { top: 0.1, bottom: 0 }
    });

    state.chart.timeScale().subscribeVisibleLogicalRangeChange(range => {
      if (range && state.volumeChart) {
        state.volumeChart.timeScale().setVisibleLogicalRange(range);
      }
    });

    if (state.resizeObserver) state.resizeObserver.disconnect();

    state.resizeObserver = new ResizeObserver(() => {
      if (state.chart) {
        state.chart.applyOptions({
          width: chartEl.clientWidth,
          height: chartEl.clientHeight
        });
      }

      if (state.volumeChart) {
        state.volumeChart.applyOptions({
          width: volumeEl.clientWidth,
          height: volumeEl.clientHeight
        });
      }
    });

    state.resizeObserver.observe(chartEl);
    state.resizeObserver.observe(volumeEl);
  }

  function showCandles() {
    $("price-chart").classList.remove("hidden");
    $("volume-chart").classList.remove("hidden");
    $("tradingview-chart").classList.add("hidden");

    if (!state.chart) createCharts();
  }

  function showTradingView(item) {
    $("price-chart").classList.add("hidden");
    $("volume-chart").classList.add("hidden");
    $("tradingview-chart").classList.remove("hidden");

    if (!window.TradingView) {
      $("tradingview-chart").textContent =
        "TradingView не загрузился. Проверь подключение к интернету.";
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
      container_id: "tradingview-chart"
    });
  }

  function toUnix(datetime) {
    const value = String(datetime || "").replace(" ", "T");
    const stamp = Date.parse(value.endsWith("Z") ? value : `${value}Z`);
    return Math.floor(stamp / 1000);
  }

  function calculateEMA(values, period) {
    if (values.length < period) return null;

    let result = values.slice(0, period)
      .reduce((a, b) => a + b, 0) / period;

    const multiplier = 2 / (period + 1);

    for (let i = period; i < values.length; i++) {
      result = (values[i] - result) * multiplier + result;
    }

    return result;
  }

  function calculateRSI(values, period = 14) {
    if (values.length <= period) return null;

    let gain = 0;
    let loss = 0;

    for (let i = 1; i <= period; i++) {
      const change = values[i] - values[i - 1];
      if (change > 0) gain += change;
      else loss -= change;
    }

    let avgGain = gain / period;
    let avgLoss = loss / period;

    for (let i = period + 1; i < values.length; i++) {
      const change = values[i] - values[i - 1];
      avgGain = (avgGain * (period - 1) + Math.max(change, 0)) / period;
      avgLoss = (avgLoss * (period - 1) + Math.max(-change, 0)) / period;
    }

    if (avgLoss === 0) return 100;
    return 100 - 100 / (1 + avgGain / avgLoss);
  }

  function updateIndicators(rows) {
    const closes = rows.map(x => x.close);
    const rsi = calculateRSI(closes);
    const ema20 = calculateEMA(closes, 20);
    const ema50 = calculateEMA(closes, 50);

    const changes = closes.slice(-30);
    let volatility = null;

    if (changes.length > 1) {
      const returns = [];

      for (let i = 1; i < changes.length; i++) {
        returns.push((changes[i] - changes[i - 1]) / changes[i - 1]);
      }

      const avg = returns.reduce((a, b) => a + b, 0) / returns.length;
      const variance = returns.reduce((sum, x) => sum + (x - avg) ** 2, 0) / returns.length;
      volatility = Math.sqrt(variance) * 100;
    }

    text("indicator-rsi", rsi === null ? "—" : rsi.toFixed(2));
    text("indicator-rsi-label", rsi === null ? "Not enough candles" :
      rsi >= 70 ? "Upper range" : rsi <= 30 ? "Lower range" : "Middle range");
    text("indicator-ema", ema20 === null ? "—" : price(ema20));
    text("indicator-ema50", ema50 === null ? "—" : price(ema50));
    text("indicator-volatility", volatility === null ? "—" : `${volatility.toFixed(2)}%`);
  }

  function drawCandles(rows) {
    if (!rows.length) throw new Error("Источник не вернул свечи.");

    showCandles();

    const clean = rows
      .filter(x => Number.isFinite(x.time) && Number.isFinite(x.open) &&
        Number.isFinite(x.high) && Number.isFinite(x.low) &&
        Number.isFinite(x.close))
      .sort((a, b) => a.time - b.time);

    state.candles.setData(clean);

    state.volume.setData(clean.map(x => ({
      time: x.time,
      value: x.volume || 0,
      color: x.close >= x.open
        ? "rgba(100,185,149,.55)"
        : "rgba(212,119,112,.55)"
    })));

    state.chart.timeScale().fitContent();
    state.volumeChart.timeScale().fitContent();

    const last = clean[clean.length - 1];

    text("chart-ohlc",
      `O ${price(last.open)}  H ${price(last.high)}  L ${price(last.low)}  C ${price(last.close)}`
    );

    updateIndicators(clean);
  }

  function updateQuote(q) {
    const last = q.close;
    const change = q.percent_change;
    const volume = q.volume;

    text("current-price", price(last));
    text("price-change", `${pct(change)} · ${q.currency || ""}`);
    color("price-change", change);

    text("stat-high", price(q.high));
    text("stat-low", price(q.low));
    text("stat-volume", compact(volume));
    text("stat-change", pct(change));
    color("stat-change", change);

    text("detail-last", price(last));
    text("detail-change", pct(change));
    color("detail-change", change);
    text("detail-high", price(q.high));
    text("detail-low", price(q.low));
    text("detail-open", price(q.open));

    text("detail-base-volume", compact(volume));
    text("detail-quote-volume", "Not supplied");

    // Twelve Data quote does not provide order-book bid/ask fields.
    text("stat-bid", "Not supplied");
    text("stat-ask", "Not supplied");
    text("detail-bid", "Not supplied");
    text("detail-ask", "Not supplied");
    text("detail-spread", "Not supplied");
    text("orderbook-asks", "");
    text("orderbook-bids", "");
    text("orderbook-spread", "Order book not supplied by this API");

    text("overview-sp", "—");
    text("overview-nasdaq", "—");

    state.cache[state.symbol] = q;
    renderWatchlist();
    renderMarketTable();
  }

  async function loadTwelveQuote(requestId) {
    const item = instrument();
    const q = await twelve("quote", item.td);

    if (requestId !== state.requestId) return;

    if (!q.close) throw new Error("Провайдер не вернул котировку для этого инструмента.");

    updateQuote(q);
    setSource("Twelve Data", "Quote received");
    text("market-status", "DATA CONNECTED");
  }

  async function loadTwelveCandles(requestId) {
    const item = instrument();
    const interval = C.intervals[state.interval];

    const data = await twelve("series", item.td, interval);

    if (requestId !== state.requestId) return;

    if (!Array.isArray(data.values) || !data.values.length) {
      throw new Error("Провайдер не вернул исторические свечи.");
    }

    const rows = data.values.map(x => ({
      time: toUnix(x.datetime),
      open: Number(x.open),
      high: Number(x.high),
      low: Number(x.low),
      close: Number(x.close),
      volume: Number(x.volume || 0)
    })).filter(x => Number.isFinite(x.time));

    drawCandles(rows);
  }

  async function loadCryptoQuote(requestId) {
    const item = instrument();

    const q = await getJSON(
      `${C.binanceBase}/ticker/24hr?symbol=${encodeURIComponent(item.symbol)}`
    );

    if (requestId !== state.requestId) return;

    text("current-price", price(q.lastPrice));
    text("price-change", `${pct(q.priceChangePercent)} · 24H`);
    color("price-change", q.priceChangePercent);

    text("stat-high", price(q.highPrice));
    text("stat-low", price(q.lowPrice));
    text("stat-volume", compact(q.quoteVolume));
    text("stat-change", pct(q.priceChangePercent));
    color("stat-change", q.priceChangePercent);

    text("detail-last", price(q.lastPrice));
    text("detail-change", pct(q.priceChangePercent));
    color("detail-change", q.priceChangePercent);
    text("detail-high", price(q.highPrice));
    text("detail-low", price(q.lowPrice));
    text("detail-open", price(q.openPrice));
    text("detail-base-volume", compact(q.volume));
    text("detail-quote-volume", compact(q.quoteVolume));

    state.cache[state.symbol] = q;
    renderWatchlist();
    renderMarketTable();

    const book = await getJSON(
      `${C.binanceBase}/depth?symbol=${encodeURIComponent(item.symbol)}&limit=10`
    );

    if (requestId !== state.requestId) return;

    const bid = Number(book.bids[0]?.[0]);
    const ask = Number(book.asks[0]?.[0]);

    text("stat-bid", price(bid));
    text("stat-ask", price(ask));
    text("detail-bid", price(bid));
    text("detail-ask", price(ask));

    if (Number.isFinite(bid) && Number.isFinite(ask)) {
      const spread = ask - bid;
      text("detail-spread", `${price(spread)} (${(spread / bid * 100).toFixed(3)}%)`);
      text("orderbook-spread", `Spread: ${price(spread)}`);
    }

    drawBook("orderbook-asks", book.asks.slice(0, 5).reverse(), "ask");
    drawBook("orderbook-bids", book.bids.slice(0, 5), "bid");

    setSource("Binance Public API", "Connected · Spot market");
    text("market-status", "DATA CONNECTED");
  }

  function drawBook(id, levels, side) {
    const box = $(id);
    box.replaceChildren();

    const max = Math.max(...levels.map(x => Number(x[1])), 1);

    levels.forEach(level => {
      const row = document.createElement("div");
      row.className = `book-row ${side}`;

      const depth = document.createElement("div");
      depth.className = "depth";
      depth.style.width = `${Number(level[1]) / max * 100}%`;

      const p = document.createElement("span");
      p.className = "book-price";
      p.textContent = price(level[0]);

      const amount = document.createElement("span");
      amount.textContent = Number(level[1]).toFixed(4);

      const total = document.createElement("span");
      total.textContent = "—";

      row.append(depth, p, amount, total);
      box.append(row);
    });
  }

  async function loadCryptoCandles(requestId) {
    const item = instrument();

    const data = await getJSON(
      `${C.binanceBase}/klines?symbol=${encodeURIComponent(item.symbol)}&interval=${state.interval}&limit=300`
    );

    if (requestId !== state.requestId) return;

    const rows = data.map(x => ({
      time: Math.floor(Number(x[0]) / 1000),
      open: Number(x[1]),
      high: Number(x[2]),
      low: Number(x[3]),
      close: Number(x[4]),
      volume: Number(x[5])
    }));

    drawCandles(rows);
  }

  function renderTabs() {
    document.querySelectorAll(".market-tab").forEach(button => {
      button.classList.toggle("active", button.dataset.category === state.category);
    });
  }

  function renderIntervals() {
    document.querySelectorAll("#timeframes button").forEach(button => {
      button.classList.toggle("active", button.dataset.interval === state.interval);
    });
    text("detail-interval", state.interval.toUpperCase());
  }

  function renderWatchlist() {
    const box = $("watchlist");
    box.replaceChildren();

    const search = ($("instrument-search").value || "").toLowerCase();

    const list = category().instruments.filter(item =>
      `${item.name} ${item.symbol} ${item.short}`.toLowerCase().includes(search)
    );

    list.forEach(item => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "watch-item";

      if (item.symbol === state.symbol) button.classList.add("active");

      const left = document.createElement("span");
      left.className = "watch-symbol";

      const title = document.createElement("strong");
      title.textContent = item.short;

      const name = document.createElement("small");
      name.textContent = item.name;

      left.append(title, name);

      const right = document.createElement("span");
      right.className = "watch-price";

      const cached = state.cache[item.symbol];
      const p = document.createElement("strong");
      const ch = document.createElement("small");

      if (state.category === "crypto" && cached) {
        p.textContent = price(cached.lastPrice);
        ch.textContent = pct(cached.priceChangePercent);
        ch.className = Number(cached.priceChangePercent) >= 0 ? "positive" : "negative";
      } else if (state.category !== "crypto" && cached) {
        p.textContent = price(cached.close);
        ch.textContent = pct(cached.percent_change);
        ch.className = Number(cached.percent_change) >= 0 ? "positive" : "negative";
      } else {
        p.textContent = "Select";
        ch.textContent = "Load data";
      }

      right.append(p, ch);
      button.append(left, right);

      button.addEventListener("click", () => selectInstrument(item.symbol));
      box.append(button);
    });
  }

  function renderMarketTable() {
    const body = $("market-table-body");
    body.replaceChildren();

    const instruments = category().instruments;
    let count = 0;

    instruments.forEach(item => {
      const q = state.cache[item.symbol];
      if (!q) return;

      const isCrypto = state.category === "crypto";

      const values = isCrypto
        ? [
            item.short, "Crypto", price(q.lastPrice),
            pct(q.priceChangePercent), price(q.highPrice),
            price(q.lowPrice), compact(q.quoteVolume)
          ]
        : [
            item.short, state.category.toUpperCase(), price(q.close),
            pct(q.percent_change), price(q.high),
            price(q.low), compact(q.volume)
          ];

      const row = document.createElement("tr");
      row.className = "table-instrument";

      values.forEach((value, index) => {
        const cell = document.createElement("td");
        cell.textContent = value;

        if (index === 3) {
          const n = isCrypto ? q.priceChangePercent : q.percent_change;
          cell.className = Number(n) >= 0 ? "positive" : "negative";
        }

        row.append(cell);
      });

      row.addEventListener("click", () => selectInstrument(item.symbol));
      body.append(row);
      count++;
    });

    if (!count) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 7;
      cell.className = "empty-row";
      cell.textContent = "Выбери инструмент, чтобы загрузить его рыночные данные.";
      row.append(cell);
      body.append(row);
    }
  }

  function updateHeader(item) {
    text("instrument-category", category().label);
    text("instrument-subtitle", `${category().source} · Market data`);
    text("chart-instrument", item.short);

    const heading = $("instrument-name");
    heading.replaceChildren();

    const name = document.createTextNode(item.name + " ");
    const ticker = document.createElement("span");
    ticker.textContent = item.short;
    heading.append(name, ticker);
  }

  async function loadSelected() {
    const requestId = ++state.requestId;
    const item = instrument();

    if (!item) return;

    updateHeader(item);
    renderWatchlist();
    renderIntervals();
    setUnavailable("Loading...");
    text("market-status", "CONNECTING");

    try {
      if (state.category === "crypto") {
        text("chart-source", "SOURCE: BINANCE PUBLIC API");
        await Promise.all([
          loadCryptoQuote(requestId),
          loadCryptoCandles(requestId)
        ]);
      } else if (item.td) {
        text("chart-source", "SOURCE: TWELVE DATA");

        try {
          showCandles();

          await Promise.all([
            loadTwelveQuote(requestId),
            loadTwelveCandles(requestId)
          ]);

          setSource("Twelve Data", "Connected · Quote and candles");
          text("market-status", "DATA CONNECTED");
        } catch (error) {
          console.error(error);
          showTradingView(item);
          setUnavailable("API data unavailable");
          text("data-source-status", error.message);
          text("chart-source", "SOURCE: TRADINGVIEW FALLBACK");
          text("market-status", "PARTIAL DATA");
        }
      } else {
        showTradingView(item);
        setUnavailable("Not supplied by current API");
        setSource("TradingView", "Chart only · Statistics API not connected");
        text("chart-source", "SOURCE: TRADINGVIEW");
        text("market-status", "CHART ONLY");
      }
    } catch (error) {
      console.error(error);
      setUnavailable("Data unavailable");
      text("data-source-status", error.message);
      text("chart-updated", "DATA REQUEST FAILED");
      text("market-status", "CONNECTION ERROR");
    }

    renderWatchlist();
  }

  async function refreshQuoteOnly() {
    const requestId = ++state.requestId;
    const item = instrument();

    if (!item) return;

    try {
      if (state.category === "crypto") {
        await loadCryptoQuote(requestId);
      } else if (item.td) {
        await loadTwelveQuote(requestId);
      }
    } catch (error) {
      console.warn("Quote refresh:", error);
      text("data-source-status", error.message);
    }
  }

  function selectInstrument(symbol) {
    state.symbol = symbol;
    loadSelected();
    restartRefresh();
  }

  function selectCategory(name) {
    if (!C.categories[name]) return;

    state.category = name;
    state.symbol = C.categories[name].instruments[0].symbol;

    renderTabs();
    renderWatchlist();
    loadSelected();
    restartRefresh();
  }

  function selectInterval(value) {
    if (!C.intervals[value]) return;

    state.interval = value;
    renderIntervals();
    loadSelected();
    restartRefresh();
  }

  function restartRefresh() {
    clearInterval(state.refreshTimer);
    clearInterval(state.candleTimer);

    if (state.category === "crypto") {
      state.refreshTimer = setInterval(refreshQuoteOnly, C.refreshCrypto);
      state.candleTimer = setInterval(loadSelected, 60000);
    } else if (instrument()?.td) {
      state.refreshTimer = setInterval(refreshQuoteOnly, C.refreshOther);
      state.candleTimer = setInterval(loadSelected, 900000);
    }
  }

  function bindEvents() {
    $("market-tabs").addEventListener("click", event => {
      const button = event.target.closest("[data-category]");
      if (button) selectCategory(button.dataset.category);
    });

    $("timeframes").addEventListener("click", event => {
      const button = event.target.closest("[data-interval]");
      if (button) selectInterval(button.dataset.interval);
    });

    $("instrument-search").addEventListener("input", renderWatchlist);
  }

  function init() {
    updateClock();
    setInterval(updateClock, 1000);

    bindEvents();
    renderTabs();
    renderIntervals();
    renderWatchlist();

    loadSelected();
    restartRefresh();
  }

  document.addEventListener("DOMContentLoaded", init);
})();

