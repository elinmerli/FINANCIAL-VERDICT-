
"use strict";

(() => {
  const CFG = window.MA_CONFIG;
  if (!CFG) {
    console.error("MA_CONFIG not found. Check config.js.");
    return;
  }

  const $ = (id) => document.getElementById(id);

  const state = {
    category: CFG.defaultCategory,
    symbol: CFG.defaultSymbol,
    interval: CFG.defaultInterval,
    search: "",
    quotes: new Map(),
    chart: null,
    candleSeries: null,
    volumeChart: null,
    volumeSeries: null,
    candles: [],
    requestId: 0,
    timer: null,
    observer: null,
    loading: false
  };

  const category = () => CFG.categories[state.category];
  const instruments = () => category()?.instruments || [];
  const selected = () =>
    instruments().find((item) => item.symbol === state.symbol) ||
    instruments()[0] || null;

  const n = (value) => {
    const result = Number(value);
    return Number.isFinite(result) ? result : null;
  };

  const fmt = (value) => {
    const valueNumber = n(value);
    if (valueNumber === null) return "—";

    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: valueNumber >= 100 ? 2 : valueNumber >= 1 ? 2 : 4,
      maximumFractionDigits: valueNumber >= 100 ? 2 : valueNumber >= 1 ? 4 : 8
    }).format(valueNumber);
  };

  const compact = (value) => {
    const valueNumber = n(value);
    if (valueNumber === null) return "—";

    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 2
    }).format(valueNumber);
  };

  const pct = (value) => {
    const valueNumber = n(value);
    if (valueNumber === null) return "—";
    return `${valueNumber >= 0 ? "+" : ""}${valueNumber.toFixed(2)}%`;
  };

  const clock = () => new Date().toLocaleTimeString("en-GB", {
    hour12: false
  });

  const set = (id, value) => {
    const el = $(id);
    if (el) el.textContent = value;
  };

  const tone = (id, value) => {
    const el = $(id);
    if (!el) return;
    el.classList.remove("positive", "negative");
    const valueNumber = n(value);
    if (valueNumber !== null) {
      el.classList.add(valueNumber >= 0 ? "positive" : "negative");
    }
  };

  const safe = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[c]);

  async function getJSON(url, timeout = 18000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
        credentials: "omit"
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("Request timeout");
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function binance(path) {
    let lastError;

    for (const base of CFG.binanceBases) {
      try {
        return await getJSON(`${base}/${path}`);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError || new Error("Binance connection failed");
  }

  function yahooRange(interval) {
    const map = {
      "1m": ["1d", "1m"],
      "5m": ["5d", "5m"],
      "15m": ["1mo", "15m"],
      "1h": ["3mo", "60m"],
      "4h": ["6mo", "60m"],
      "1d": ["1y", "1d"],
      "1w": ["5y", "1wk"]
    };
    return map[interval] || map["1d"];
  }

  async function yahooChart(symbol, interval = state.interval) {
    const [range, yahooInterval] = yahooRange(interval);
    const target =
      `${CFG.yahooBase}${encodeURIComponent(symbol)}` +
      `?range=${range}&interval=${yahooInterval}&includePrePost=false`;

    const url = CFG.yahooProxy + target;
    const json = await getJSON(url);
    const result = json?.chart?.result?.[0];

    if (!result) {
      const message = json?.chart?.error?.description || "No chart data";
      throw new Error(message);
    }

    return result;
  }

  function makeYahooQuote(result) {
    const meta = result.meta || {};
    const quote = result.indicators?.quote?.[0] || {};

    const lastClose = [...(quote.close || [])]
      .reverse()
      .find((value) => n(value) !== null);

    const price = n(meta.regularMarketPrice) ?? n(lastClose);
    const previous = n(meta.chartPreviousClose) ??
      n(meta.previousClose) ??
      n(meta.regularMarketPreviousClose);

    const change = price !== null && previous
      ? ((price - previous) / previous) * 100
      : null;

    return {
      lastPrice: price,
      openPrice: meta.regularMarketOpen ?? quote.open?.filter((v) => n(v) !== null).at(-1),
      highPrice: meta.regularMarketDayHigh ?? quote.high?.filter((v) => n(v) !== null).at(-1),
      lowPrice: meta.regularMarketDayLow ?? quote.low?.filter((v) => n(v) !== null).at(-1),
      volume: meta.regularMarketVolume ?? quote.volume?.filter((v) => n(v) !== null).at(-1),
      quoteVolume: null,
      priceChangePercent: change,
      previousClose: previous,
      bidPrice: null,
      askPrice: null,
      currency: meta.currency || "",
      exchange: meta.exchangeName || meta.fullExchangeName || "",
      marketState: meta.marketState || "Market data",
      timestamp: meta.regularMarketTime || null
    };
  }

  function makeYahooCandles(result) {
    const times = result.timestamp || [];
    const quote = result.indicators?.quote?.[0] || {};

    const bars = times.map((time, index) => ({
      time: Number(time),
      open: n(quote.open?.[index]),
      high: n(quote.high?.[index]),
      low: n(quote.low?.[index]),
      close: n(quote.close?.[index]),
      volume: n(quote.volume?.[index]) || 0
    })).filter((bar) =>
      bar.open !== null &&
      bar.high !== null &&
      bar.low !== null &&
      bar.close !== null
    );

    if (state.interval !== "4h") return bars;

    const grouped = new Map();

    for (const bar of bars) {
      const bucket = Math.floor(bar.time / 14400) * 14400;
      const old = grouped.get(bucket);

      if (!old) {
        grouped.set(bucket, { ...bar, time: bucket });
      } else {
        old.high = Math.max(old.high, bar.high);
        old.low = Math.min(old.low, bar.low);
        old.close = bar.close;
        old.volume += bar.volume;
      }
    }

    return [...grouped.values()];
  }

  function updateClock() {
    set("clock", clock());
    set("footer-time", new Date().toLocaleString("en-GB"));
  }

  function status(message, error = false) {
    set("market-status", message);
    const el = $("market-status");
    if (el) el.style.color = error ? "var(--red)" : "";
  }

  function source(name, message) {
    set("data-source", name);
    set("data-source-status", message);
  }

  function renderTabs() {
    document.querySelectorAll(".market-tab").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.category === state.category
      );
    });
  }

  function renderIntervals() {
    document.querySelectorAll("#timeframes button").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.interval === state.interval
      );
    });
    set("detail-interval", state.interval.toUpperCase());
  }

  function renderHeader(item) {
    if (!item) return;
    set("instrument-category", category().label);
    set("instrument-name", `${item.name} ${item.ticker}`);
    set("instrument-subtitle",
      state.category === "crypto"
        ? "Binance · Spot Market"
        : `${category().source} · Market Data`
    );
    set("chart-instrument", item.ticker);
  }

  function renderWatchlist() {
    const el = $("watchlist");
    if (!el) return;

    const query = state.search.toLowerCase().trim();

    const list = instruments().filter((item) =>
      !query ||
      `${item.name} ${item.ticker} ${item.symbol}`
        .toLowerCase().includes(query)
    );

    if (!list.length) {
      el.innerHTML = '<div class="empty-row">No matching instruments</div>';
      return;
    }

    el.innerHTML = list.map((item) => {
      const quote = state.quotes.get(item.symbol);
      const active = item.symbol === state.symbol;
      const price = quote ? fmt(quote.lastPrice) : "—";
      const change = quote ? pct(quote.priceChangePercent) : "—";
      const cls = quote && n(quote.priceChangePercent) !== null
        ? (Number(quote.priceChangePercent) >= 0 ? "positive" : "negative")
        : "";

      return `
        <button type="button"
          class="watch-item ${active ? "active" : ""}"
          data-symbol="${safe(item.symbol)}">
          <span class="watch-symbol">
            <strong>${safe(item.ticker)}</strong>
            <small>${safe(item.name)}</small>
          </span>
          <span class="watch-price">
            <strong>${price}</strong>
            <small class="${cls}">${change}</small>
          </span>
        </button>
      `;
    }).join("");
  }

  function renderMarketTable() {
    const body = $("market-table-body");
    if (!body) return;

    const list = instruments();

    body.innerHTML = list.map((item) => {
      const quote = state.quotes.get(item.symbol);
      const change = quote ? n(quote.priceChangePercent) : null;
      const cls = change === null ? "" : change >= 0 ? "positive" : "negative";

      return `
        <tr class="table-instrument" data-symbol="${safe(item.symbol)}">
          <td>${safe(item.name)} (${safe(item.ticker)})</td>
          <td>${safe(state.category.toUpperCase())}</td>
          <td>${quote ? fmt(quote.lastPrice) : "—"}</td>
          <td class="${cls}">${quote ? pct(change) : "—"}</td>
          <td>${quote ? fmt(quote.highPrice) : "—"}</td>
          <td>${quote ? fmt(quote.lowPrice) : "—"}</td>
          <td>${quote ? compact(quote.volume) : "—"}</td>
        </tr>
      `;
    }).join("");
  }

  function renderOverview() {
    const btc = state.quotes.get("BTCUSDT");
    const eth = state.quotes.get("ETHUSDT");
    const sp = state.quotes.get("^GSPC");
    const nasdaq = state.quotes.get("^NDX");
    const gold = state.quotes.get("GC=F");

    set("overview-btc", btc ? fmt(btc.lastPrice) : "—");
    set("overview-btc-change", btc ? pct(btc.priceChangePercent) : "Binance");
    tone("overview-btc-change", btc?.priceChangePercent);

    set("overview-eth", eth ? fmt(eth.lastPrice) : "—");
    set("overview-eth-change", eth ? pct(eth.priceChangePercent) : "Binance");
    tone("overview-eth-change", eth?.priceChangePercent);

    set("overview-sp", sp ? fmt(sp.lastPrice) : "—");
    set("overview-sp-change", sp ? pct(sp.priceChangePercent) : "Yahoo Finance");
    set("overview-nasdaq", nasdaq ? fmt(nasdaq.lastPrice) : "—");
    set("overview-gold", gold ? fmt(gold.lastPrice) : "—");
  }

  function renderQuote(quote, item) {
    if (!quote || !item) return;

    const price = fmt(quote.lastPrice);
    const change = quote.priceChangePercent;

    set("current-price", price);
    set("price-change", `${pct(change)} · ${quote.marketState || "MARKET DATA"}`);
    tone("price-change", change);

    set("stat-high", fmt(quote.highPrice));
    set("stat-low", fmt(quote.lowPrice));
    set("stat-volume", compact(quote.volume));
    set("stat-change", pct(change));
    set("stat-bid", fmt(quote.bidPrice));
    set("stat-ask", fmt(quote.askPrice));

    set("detail-last", price);
    set("detail-change", pct(change));
    set("detail-high", fmt(quote.highPrice));
    set("detail-low", fmt(quote.lowPrice));
    set("detail-open", fmt(quote.openPrice));

    set("detail-base-volume", compact(quote.volume));
    set("detail-quote-volume", compact(quote.quoteVolume));
    set("detail-bid", fmt(quote.bidPrice));
    set("detail-ask", fmt(quote.askPrice));

    const bid = n(quote.bidPrice);
    const ask = n(quote.askPrice);
    const spread = bid !== null && ask !== null ? ask - bid : null;

    set("detail-spread", spread === null ? "Not supplied" : fmt(spread));
    set("orderbook-spread",
      spread === null ? "Spread: Not supplied" : `Spread: ${fmt(spread)}`);

    set("chart-updated", `UPDATED ${clock()}`);
    set("detail-updated", clock());
    set("chart-source", `SOURCE: ${category().source.toUpperCase()}`);

    tone("stat-change", change);
    tone("detail-change", change);

    source(category().source, quote.exchange || "Market data connected");
    status("MARKET DATA CONNECTED");
  }

  function clearOrderBook(message) {
    set("orderbook-asks", "");
    set("orderbook-bids", "");
    set("orderbook-spread", message);
  }

  function renderOrderBook(book) {
    const asksEl = $("orderbook-asks");
    const bidsEl = $("orderbook-bids");
    if (!asksEl || !bidsEl) return;

    const asks = (book.asks || []).slice(0, 10).reverse();
    const bids = (book.bids || []).slice(0, 10);
    const max = Math.max(
      ...asks.map((x) => Number(x[1])),
      ...bids.map((x) => Number(x[1])),
      1
    );

    let total = 0;
    asksEl.innerHTML = asks.map(([price, amount]) => {
      total += Number(amount);
      return `
        <div class="book-row ask">
          <div class="depth" style="width:${Math.min(100, total / max * 100)}%"></div>
          <span class="book-price">${fmt(price)}</span>
          <span>${fmt(amount)}</span>
          <span>${fmt(total)}</span>
        </div>`;
    }).join("");

    total = 0;
    bidsEl.innerHTML = bids.map(([price, amount]) => {
      total += Number(amount);
      return `
        <div class="book-row bid">
          <div class="depth" style="width:${Math.min(100, total / max * 100)}%"></div>
          <span class="book-price">${fmt(price)}</span>
          <span>${fmt(amount)}</span>
          <span>${fmt(total)}</span>
        </div>`;
    }).join("");
  }

  function createCharts() {
    if (!window.LightweightCharts) {
      status("LIGHTWEIGHT CHARTS FAILED TO LOAD", true);
      return;
    }

    const priceEl = $("price-chart");
    const volumeEl = $("volume-chart");
    if (!priceEl || !volumeEl) return;

    const baseOptions = {
      layout: {
        background: { color: "#0d0f10" },
        textColor: "#85877f",
        fontFamily: '"DM Mono", monospace'
      },
      grid: {
        vertLines: { color: "#1d2021" },
        horzLines: { color: "#1d2021" }
      },
      rightPriceScale: { borderColor: "#272a2b" },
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
        priceFormatter: (value) => fmt(value)
      }
    };

    state.chart = LightweightCharts.createChart(priceEl, {
      ...baseOptions,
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
      ...baseOptions,
      width: volumeEl.clientWidth || 300,
      height: volumeEl.clientHeight || 150,
      rightPriceScale: { visible: false },
      timeScale: { visible: false }
    });

    state.volumeSeries = state.volumeChart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false
    });

    state.chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (!range || !state.volumeChart) return;
      try {
        state.volumeChart.timeScale().setVisibleLogicalRange(range);
      } catch (_) {}
    });

    if ("ResizeObserver" in window) {
      state.observer = new ResizeObserver(() => {
        if (state.chart && priceEl.clientWidth) {
          state.chart.applyOptions({ width: priceEl.clientWidth });
        }
        if (state.volumeChart && volumeEl.clientWidth) {
          state.volumeChart.applyOptions({ width: volumeEl.clientWidth });
        }
      });
      state.observer.observe(priceEl);
      state.observer.observe(volumeEl);
    }
  }

  function clearIndicators() {
    set("indicator-rsi", "—");
    set("indicator-rsi-label", "Waiting for candles");
    set("indicator-ema", "—");
    set("indicator-ema50", "—");
    set("indicator-volatility", "—");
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

    let gain = 0;
    let loss = 0;

    for (let i = 1; i <= period; i++) {
      const diff = values[i] - values[i - 1];
      if (diff >= 0) gain += diff;
      else loss -= diff;
    }

    let averageGain = gain / period;
    let averageLoss = loss / period;

    for (let i = period + 1; i < values.length; i++) {
      const diff = values[i] - values[i - 1];
      averageGain = (averageGain * (period - 1) + Math.max(diff, 0)) / period;
      averageLoss = (averageLoss * (period - 1) + Math.max(-diff, 0)) / period;
    }

    if (averageLoss === 0) return 100;
    return 100 - 100 / (1 + averageGain / averageLoss);
  }

  function calculateIndicators(candles) {
    const closes = candles.map((bar) => bar.close);
    const rsiValue = rsi(closes);
    const ema20 = ema(closes, 20);
    const ema50 = ema(closes, 50);

    set("indicator-rsi", rsiValue === null ? "—" : rsiValue.toFixed(2));
    set("indicator-rsi-label",
      rsiValue === null ? "Not enough candles" :
      rsiValue >= 70 ? "Potentially overbought" :
      rsiValue <= 30 ? "Potentially oversold" : "Neutral range"
    );

    set("indicator-ema", ema20 === null ? "—" : fmt(ema20));
    set("indicator-ema50", ema50 === null ? "—" : fmt(ema50));

    if (closes.length > 1) {
      const returns = [];
      for (let i = 1; i < closes.length; i++) {
        returns.push((closes[i] - closes[i - 1]) / closes[i - 1]);
      }

      const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
      const variance = returns.reduce(
        (sum, value) => sum + (value - mean) ** 2, 0
      ) / returns.length;

      set("indicator-volatility", `${(Math.sqrt(variance) * 100).toFixed(2)}%`);
    } else {
      set("indicator-volatility", "—");
    }
  }

  function renderCandles(candles) {
    if (!state.candleSeries || !state.volumeSeries) return;

    const clean = candles.filter((bar) =>
      Number.isFinite(bar.time) &&
      Number.isFinite(bar.open) &&
      Number.isFinite(bar.high) &&
      Number.isFinite(bar.low) &&
      Number.isFinite(bar.close)
    );

    state.candles = clean;

    state.candleSeries.setData(clean.map((bar) => ({
      time: bar.time,
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close
    })));

    state.volumeSeries.setData(clean.map((bar) => ({
      time: bar.time,
      value: bar.volume || 0,
      color: bar.close >= bar.open
        ? "rgba(100,185,149,.45)"
        : "rgba(212,119,112,.45)"
    })));

    state.chart.timeScale().fitContent();
    state.volumeChart.timeScale().fitContent();

    calculateIndicators(clean);

    const last = clean[clean.length - 1];
    if (last) {
      set("chart-ohlc",
        `O ${fmt(last.open)}  H ${fmt(last.high)}  L ${fmt(last.low)}  C ${fmt(last.close)}`
      );
    }
  }

  function clearCharts() {
    if (state.candleSeries) state.candleSeries.setData([]);
    if (state.volumeSeries) state.volumeSeries.setData([]);
    state.candles = [];
    set("chart-ohlc", "O — H — L — C —");
    clearIndicators();
  }

  async function loadCrypto(item, requestId) {
    const symbol = encodeURIComponent(item.symbol);
    const interval = encodeURIComponent(state.interval);

    const results = await Promise.allSettled([
      binance(`ticker/24hr?symbol=${symbol}`),
      binance(`klines?symbol=${symbol}&interval=${interval}&limit=${CFG.candleLimit}`),
      binance(`depth?symbol=${symbol}&limit=${CFG.orderBookLimit}`)
    ]);

    if (requestId !== state.requestId) return;

    const [quoteResult, candleResult, bookResult] = results;

    if (quoteResult.status === "fulfilled") {
      const quote = quoteResult.value;
      quote.exchange = "Binance Spot";
      quote.marketState = "LIVE";
      state.quotes.set(item.symbol, quote);
      renderQuote(quote, item);
    } else {
      throw quoteResult.reason;
    }

    if (candleResult.status === "fulfilled") {
      const candles = candleResult.value.map((row) => ({
        time: Math.floor(Number(row[0]) / 1000),
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5])
      }));
      renderCandles(candles);
    } else {
      clearCharts();
      set("chart-updated", "CANDLE DATA UNAVAILABLE");
    }

    if (bookResult.status === "fulfilled") {
      renderOrderBook(bookResult.value);
    } else {
      clearOrderBook("Order book unavailable");
    }
  }

  async function loadOther(item, requestId) {
    const result = await yahooChart(item.symbol, state.interval);
    if (requestId !== state.requestId) return;

    const quote = makeYahooQuote(result);
    const candles = makeYahooCandles(result);

    if (quote.lastPrice === null) {
      throw new Error("Provider did not return a current price");
    }

    state.quotes.set(item.symbol, quote);
    renderQuote(quote, item);
    renderCandles(candles);

    clearOrderBook("Not supplied by this market data source");
    set("stat-bid", "N/A");
    set("stat-ask", "N/A");
    set("detail-bid", "N/A");
    set("detail-ask", "N/A");
    set("detail-spread", "N/A");
  }

  async function loadSelected() {
    const item = selected();
    if (!item) return;

    state.symbol = item.symbol;
    const requestId = ++state.requestId;

    renderTabs();
    renderIntervals();
    renderHeader(item);
    renderWatchlist();

    set("current-price", "Loading...");
    set("price-change", "Loading market data...");
    set("chart-updated", "LOADING...");
    source(category().source, "Connecting...");
    status("LOADING MARKET DATA");

    try {
      if (state.category === "crypto") {
        await loadCrypto(item, requestId);
      } else {
        await loadOther(item, requestId);
      }

      if (requestId !== state.requestId) return;

      renderWatchlist();
      renderMarketTable();
      set("chart-updated", `UPDATED ${clock()}`);
      set("detail-updated", clock());
    } catch (error) {
      if (requestId !== state.requestId) return;

      console.error("Instrument data error:", error);
      set("current-price", "Unavailable");
      set("price-change", error.message || "Data unavailable");
      set("chart-updated", "DATA REQUEST FAILED");
      source(category().source, error.message || "Connection failed");
      status("DATA UNAVAILABLE", true);

      clearCharts();
      clearOrderBook("Data unavailable");
    }
  }

  async function loadCategoryQuotes() {
    const list = instruments();

    const results = await Promise.allSettled(
      list.map(async (item) => {
        if (state.category === "crypto") {
          return await binance(`ticker/24hr?symbol=${encodeURIComponent(item.symbol)}`);
        }
        const result = await yahooChart(item.symbol, "1d");
        return makeYahooQuote(result);
      })
    );

    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        const quote = result.value;
        if (state.category === "crypto") {
          quote.exchange = "Binance Spot";
          quote.marketState = "LIVE";
        }
        state.quotes.set(list[index].symbol, quote);
      } else {
        console.warn("Quote unavailable:", list[index].symbol, result.reason);
      }
    });

    renderWatchlist();
    renderMarketTable();
    renderOverview();
  }

  async function loadOverviewQuotes() {
    const symbols = [
      { symbol: "BTCUSDT", type: "crypto" },
      { symbol: "ETHUSDT", type: "crypto" },
      { symbol: "^GSPC", type: "yahoo" },
      { symbol: "^NDX", type: "yahoo" },
      { symbol: "GC=F", type: "yahoo" }
    ];

    await Promise.allSettled(symbols.map(async (entry) => {
      let quote;

      if (entry.type === "crypto") {
        quote = await binance(`ticker/24hr?symbol=${entry.symbol}`);
      } else {
        const result = await yahooChart(entry.symbol, "1d");
        quote = makeYahooQuote(result);
      }

      state.quotes.set(entry.symbol, quote);
    }));

    renderOverview();
  }

  function changeCategory(nextCategory) {
    if (!CFG.categories[nextCategory]) return;

    state.category = nextCategory;
    state.search = "";
    set("instrument-search", "");

    const first = CFG.categories[nextCategory].instruments[0];
    if (first) state.symbol = first.symbol;

    renderTabs();
    renderWatchlist();
    loadSelected();
    loadCategoryQuotes();
  }

  function bindEvents() {
    $("market-tabs")?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-category]");
      if (button) changeCategory(button.dataset.category);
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
      renderIntervals();
      loadSelected();
    });

    $("market-table-body")?.addEventListener("click", (event) => {
      const row = event.target.closest("[data-symbol]");
      if (!row) return;

      state.symbol = row.dataset.symbol;
      loadSelected();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function startAutoRefresh() {
    if (state.timer) clearInterval(state.timer);

    state.timer = setInterval(async () => {
      if (state.loading) return;
      state.loading = true;

      try {
        await loadCategoryQuotes();
        await loadSelected();
        await loadOverviewQuotes();
      } catch (error) {
        console.warn("Automatic refresh:", error);
      } finally {
        state.loading = false;
      }
    }, state.category === "crypto" ? CFG.refreshCrypto : CFG.refreshOther);
  }

  async function init() {
    updateClock();
    setInterval(updateClock, 1000);

    bindEvents();
    renderTabs();
    renderIntervals();
    createCharts();

    const item = selected();
    renderHeader(item);
    renderWatchlist();

    set("chart-source", `SOURCE: ${category().source.toUpperCase()}`);
    set("chart-updated", "CONNECTING...");
    source(category().source, "Connecting to provider...");

    await Promise.allSettled([
      loadSelected(),
      loadCategoryQuotes(),
      loadOverviewQuotes()
    ]);

    startAutoRefresh();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
