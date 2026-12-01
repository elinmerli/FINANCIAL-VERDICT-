"use strict";

(() => {
  const API = "https://data-api.binance.vision/api/v3";

  const $ = id => document.getElementById(id);

  const instruments = [
    { symbol: "BTCUSDT", name: "Bitcoin", category: "crypto", icon: "₿", exchange: "BINANCE", tv: "BINANCE:BTCUSDT" },
    { symbol: "ETHUSDT", name: "Ethereum", category: "crypto", icon: "Ξ", exchange: "BINANCE", tv: "BINANCE:ETHUSDT" },
    { symbol: "BNBUSDT", name: "BNB", category: "crypto", icon: "◆", exchange: "BINANCE", tv: "BINANCE:BNBUSDT" },
    { symbol: "SOLUSDT", name: "Solana", category: "crypto", icon: "◎", exchange: "BINANCE", tv: "BINANCE:SOLUSDT" },
    { symbol: "XRPUSDT", name: "XRP", category: "crypto", icon: "X", exchange: "BINANCE", tv: "BINANCE:XRPUSDT" },
    { symbol: "ADAUSDT", name: "Cardano", category: "crypto", icon: "A", exchange: "BINANCE", tv: "BINANCE:ADAUSDT" },
    { symbol: "DOGEUSDT", name: "Dogecoin", category: "crypto", icon: "Ð", exchange: "BINANCE", tv: "BINANCE:DOGEUSDT" },
    { symbol: "AVAXUSDT", name: "Avalanche", category: "crypto", icon: "A", exchange: "BINANCE", tv: "BINANCE:AVAXUSDT" },
    { symbol: "LINKUSDT", name: "Chainlink", category: "crypto", icon: "L", exchange: "BINANCE", tv: "BINANCE:LINKUSDT" },
    { symbol: "DOTUSDT", name: "Polkadot", category: "crypto", icon: "●", exchange: "BINANCE", tv: "BINANCE:DOTUSDT" },
    { symbol: "LTCUSDT", name: "Litecoin", category: "crypto", icon: "Ł", exchange: "BINANCE", tv: "BINANCE:LTCUSDT" },
    { symbol: "TRXUSDT", name: "TRON", category: "crypto", icon: "T", exchange: "BINANCE", tv: "BINANCE:TRXUSDT" },

    { symbol: "SPX", name: "S&P 500", category: "indices", icon: "S", exchange: "NYSE", tv: "SP:SPX" },
    { symbol: "NDX", name: "NASDAQ 100", category: "indices", icon: "N", exchange: "NASDAQ", tv: "NASDAQ:NDX" },
    { symbol: "DJI", name: "Dow Jones", category: "indices", icon: "D", exchange: "NYSE", tv: "DJ:DJI" },
    { symbol: "DAX", name: "DAX 40", category: "indices", icon: "D", exchange: "XETR", tv: "XETR:DAX" },
    { symbol: "FTSE", name: "FTSE 100", category: "indices", icon: "F", exchange: "LSE", tv: "TVC:UKX" },
    { symbol: "N225", name: "Nikkei 225", category: "indices", icon: "N", exchange: "TSE", tv: "TVC:NI225" },

    { symbol: "EURUSD", name: "Euro / US Dollar", category: "forex", icon: "€", exchange: "FOREX", tv: "FX:EURUSD" },
    { symbol: "GBPUSD", name: "British Pound / USD", category: "forex", icon: "£", exchange: "FOREX", tv: "FX:GBPUSD" },
    { symbol: "USDJPY", name: "US Dollar / Yen", category: "forex", icon: "¥", exchange: "FOREX", tv: "FX:USDJPY" },
    { symbol: "USDCHF", name: "US Dollar / Swiss Franc", category: "forex", icon: "₣", exchange: "FOREX", tv: "FX:USDCHF" },
    { symbol: "AUDUSD", name: "Australian Dollar / USD", category: "forex", icon: "A", exchange: "FOREX", tv: "FX:AUDUSD" },

    { symbol: "GOLD", name: "Gold", category: "commodities", icon: "Au", exchange: "COMEX", tv: "TVC:GOLD" },
    { symbol: "SILVER", name: "Silver", category: "commodities", icon: "Ag", exchange: "COMEX", tv: "TVC:SILVER" },
    { symbol: "OIL", name: "WTI Crude Oil", category: "commodities", icon: "O", exchange: "NYMEX", tv: "NYMEX:CL1!" },
    { symbol: "BRENT", name: "Brent Crude Oil", category: "commodities", icon: "B", exchange: "ICE", tv: "TVC:UKOIL" },
    { symbol: "NATGAS", name: "Natural Gas", category: "commodities", icon: "G", exchange: "NYMEX", tv: "NYMEX:NG1!" }
  ];

  const state = {
    selected: instruments[0],
    category: "all",
    search: "",
    interval: "1",
    chartStyle: "Candles",
    cryptoData: new Map(),
    refreshTimer: null
  };

  function formatNumber(value, digits = 2) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }

    return Number(value).toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function compactNumber(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }

    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 2
    }).format(Number(value));
  }

  function money(value, digits = 2) {
    return value == null ? "—" : "$" + formatNumber(value, digits);
  }

  function signedPercent(value) {
    if (value == null || !Number.isFinite(Number(value))) return "—";
    const n = Number(value);
    return `${n > 0 ? "+" : ""}${formatNumber(n)}%`;
  }

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
  }

  function setTone(element, value) {
    if (!element) return;
    element.classList.remove("positive", "negative");

    if (Number(value) > 0) element.classList.add("positive");
    if (Number(value) < 0) element.classList.add("negative");
  }

  async function getJSON(url) {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`Market data error: HTTP ${response.status}`);
    }

    return response.json();
  }

  function renderInstrumentList() {
    const container = $("instrument-list");
    if (!container) return;

    const filtered = instruments.filter(item => {
      const categoryMatches =
        state.category === "all" || item.category === state.category;

      const text = `${item.name} ${item.symbol} ${item.exchange}`.toLowerCase();
      const searchMatches = text.includes(state.search.toLowerCase());

      return categoryMatches && searchMatches;
    });

    setText("instrument-count", filtered.length);

    container.innerHTML = filtered.map(item => {
      const data = state.cryptoData.get(item.symbol);
      const price = data ? money(data.lastPrice, 2) : "—";
      const change = data ? Number(data.priceChangePercent) : null;

      return `
        <div class="instrument-row ${state.selected.symbol === item.symbol ? "active" : ""}"
             data-symbol="${item.symbol}">
          <div class="instrument-main">
            <strong>${item.symbol}</strong>
            <small>${item.name}</small>
          </div>
          <div class="instrument-last">${price}</div>
          <div class="instrument-change ${change > 0 ? "positive" : change < 0 ? "negative" : ""}">
            ${change == null ? "—" : signedPercent(change)}
          </div>
        </div>
      `;
    }).join("");

    container.querySelectorAll(".instrument-row").forEach(row => {
      row.addEventListener("click", () => {
        const instrument = instruments.find(
          item => item.symbol === row.dataset.symbol
        );

        if (instrument) selectInstrument(instrument);
      });
    });
  }

  function renderTicker() {
    const symbols = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"];

    $("ticker-items").innerHTML = symbols.map(symbol => {
      const data = state.cryptoData.get(symbol);
      const short = symbol.replace("USDT", "");
      const price = data ? money(data.lastPrice) : "—";
      const change = data ? Number(data.priceChangePercent) : null;

      return `
        <span>${short}/USD
          <b class="${change > 0 ? "positive" : change < 0 ? "negative" : ""}">
            ${price}
          </b>
        </span>
      `;
    }).join("");
  }

  function renderCryptoTable() {
    const body = $("market-table-body");
    if (!body) return;

    const crypto = instruments.filter(item => item.category === "crypto");

    body.innerHTML = crypto.map(item => {
      const data = state.cryptoData.get(item.symbol);

      if (!data) {
        return `
          <tr>
            <td><strong>${item.name}</strong> · ${item.symbol}</td>
            <td>—</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td>
          </tr>
        `;
      }

      const change = Number(data.priceChangePercent);

      return `
        <tr>
          <td><strong>${item.name}</strong> · ${item.symbol}</td>
          <td>${money(data.lastPrice)}</td>
          <td class="${change > 0 ? "positive" : change < 0 ? "negative" : ""}">
            ${signedPercent(change)}
          </td>
          <td>${money(data.highPrice)}</td>
          <td>${money(data.lowPrice)}</td>
          <td>${compactNumber(data.volume)}</td>
          <td>${money(data.quoteVolume, 0)}</td>
        </tr>
      `;
    }).join("");
  }

  function renderSelectedHeader(item) {
    setText("asset-name", item.name);
    setText("asset-symbol", item.symbol);
    setText("asset-icon", item.icon);
    setText("instrument-description", `${item.exchange} · ${item.category.toUpperCase()}`);
    setText("chart-instrument", `${item.symbol} · ${intervalLabel(state.interval)}`);

    setText("side-symbol", item.symbol);
    setText("side-market", item.category.toUpperCase());
    setText("side-source", item.category === "crypto" ? "BINANCE" : "TRADINGVIEW");
  }

  function intervalLabel(value) {
    const labels = {
      "1": "1 MINUTE",
      "5": "5 MINUTES",
      "15": "15 MINUTES",
      "60": "1 HOUR",
      "240": "4 HOURS",
      "D": "1 DAY",
      "W": "1 WEEK"
    };

    return labels[value] || value;
  }

  function renderTradingView(item) {
    const root = $("tradingview-chart");
    if (!root) return;

    root.innerHTML = "";

    setText("chart-instrument", `${item.symbol} · ${intervalLabel(state.interval)}`);

    if (typeof window.TradingView === "undefined") {
      root.innerHTML = `
        <div class="book-empty">
          TradingView не загрузился. Проверь подключение к интернету и блокировщик скриптов.
        </div>
      `;
      return;
    }

    try {
      new window.TradingView.widget({
        autosize: true,
        symbol: item.tv,
        interval: state.interval,
        timezone: "Etc/UTC",
        theme: "dark",
        style: state.chartStyle === "Candles" ? "1" :
               state.chartStyle === "Bars" ? "0" : "2",
        locale: "en",
        enable_publishing: false,
        allow_symbol_change: false,
        hide_side_toolbar: false,
        hide_top_toolbar: false,
        save_image: false,
        details: false,
        hotlist: false,
        calendar: false,
        withdateranges: true,
        studies: [
          "Volume@tv-basicstudies",
          "RSI@tv-basicstudies",
          "MACD@tv-basicstudies",
          "MASimple@tv-basicstudies",
          "MAExp@tv-basicstudies",
          "BB@tv-basicstudies"
        ],
        container_id: "tradingview-chart",
        overrides: {
          "paneProperties.background": "#0b1016",
          "paneProperties.backgroundType": "solid",
          "paneProperties.vertGridProperties.color": "#1d2730",
          "paneProperties.horzGridProperties.color": "#1d2730",
          "scalesProperties.textColor": "#9ba6b2",
          "mainSeriesProperties.candleStyle.upColor": "#55b58d",
          "mainSeriesProperties.candleStyle.downColor": "#d66f76",
          "mainSeriesProperties.candleStyle.borderUpColor": "#55b58d",
          "mainSeriesProperties.candleStyle.borderDownColor": "#d66f76",
          "mainSeriesProperties.candleStyle.wickUpColor": "#55b58d",
          "mainSeriesProperties.candleStyle.wickDownColor": "#d66f76"
        }
      });

      setText("chart-source", "TradingView · external market feed");
    } catch (error) {
      console.error("TradingView:", error);
      root.innerHTML = '<div class="book-empty">Не удалось открыть график.</div>';
    }
  }

  function clearStats() {
    const ids = [
      "main-price", "main-change",
      "stat-high", "stat-low", "stat-volume",
      "stat-turnover", "stat-bid", "stat-ask",
      "detail-base-volume", "detail-quote-volume",
      "detail-trades", "detail-change",
      "side-price", "side-change", "side-open",
      "side-high", "side-low", "side-prev",
      "side-change", "side-vwap", "side-volume",
      "side-quote-volume", "side-trades", "side-range",
      "range-low", "range-high"
    ];

    ids.forEach(id => setText(id, "—"));

    const marker = $("range-marker");
    if (marker) marker.style.left = "50%";

    const asks = $("asks");
    const bids = $("bids");

    if (asks) asks.innerHTML = '<div class="book-empty">Данные стакана недоступны для этого инструмента.</div>';
    if (bids) bids.innerHTML = '<div class="book-empty">Данные стакана недоступны для этого инструмента.</div>';

    setText("book-spread", "—");
  }

  function renderStatistics(data) {
    const last = Number(data.lastPrice);
    const high = Number(data.highPrice);
    const low = Number(data.lowPrice);
    const open = Number(data.openPrice);
    const change = Number(data.priceChangePercent);
    const volume = Number(data.volume);
    const quoteVolume = Number(data.quoteVolume);
    const vwap = volume > 0 ? quoteVolume / volume : null;

    setText("main-price", money(last));
    setText("main-change", `${signedPercent(change)} · 24H`);
    setTone($("main-change"), change);

    setText("stat-high", money(high));
    setText("stat-low", money(low));
    setText("stat-volume", compactNumber(volume));
    setText("stat-turnover", money(quoteVolume, 0));

    setText("side-price", money(last));
    setText("side-change", signedPercent(change));
    setTone($("side-change"), change);

    setText("side-open", money(open));
    setText("side-high", money(high));
    setText("side-low", money(low));
    setText("side-prev", money(data.prevClosePrice));
    setText("side-change", signedPercent(change));
    setTone($("side-change"), change);
    setText("side-vwap", vwap == null ? "—" : money(vwap, 4));
    setText("side-volume", compactNumber(volume));
    setText("side-quote-volume", money(quoteVolume, 0));
    setText("side-trades", Number(data.count).toLocaleString("en-US"));
    setText("side-range", `${money(low)} — ${money(high)}`);

    setText("detail-base-volume", compactNumber(volume));
    setText("detail-quote-volume", money(quoteVolume, 0));
    setText("detail-trades", Number(data.count).toLocaleString("en-US"));
    setText("detail-change", signedPercent(change));
    setTone($("detail-change"), change);

    setText("range-low", money(low));
    setText("range-high", money(high));

    const range = high - low;
    const position = range > 0
      ? Math.max(0, Math.min(100, ((last - low) / range) * 100))
      : 50;

    const marker = $("range-marker");
    if (marker) marker.style.left = `${position}%`;
  }

  function renderOrderBook(data) {
    const asks = [...data.asks].slice(0, 10).reverse();
    const bids = [...data.bids].slice(0, 10);

    const askTotal = asks.reduce((sum, row) => sum + Number(row[1]), 0);
    const bidTotal = bids.reduce((sum, row) => sum + Number(row[1]), 0);

    $("asks").innerHTML = asks.map(row => {
      const price = Number(row[0]);
      const amount = Number(row[1]);
      const total = price * amount;
      const depth = askTotal ? (amount / askTotal) * 100 : 0;

      return `
        <div class="book-row ask" style="--depth:${depth}%">
          <span>${formatNumber(price, 2)}</span>
          <span>${formatNumber(amount, 5)}</span>
          <span>${formatNumber(total, 2)}</span>
        </div>
      `;
    }).join("");

    $("bids").innerHTML = bids.map(row => {
      const price = Number(row[0]);
      const amount = Number(row[1]);
      const total = price * amount;
      const depth = bidTotal ? (amount / bidTotal) * 100 : 0;

      return `
        <div class="book-row bid" style="--depth:${depth}%">
          <span>${formatNumber(price, 2)}</span>
          <span>${formatNumber(amount, 5)}</span>
          <span>${formatNumber(total, 2)}</span>
        </div>
      `;
    }).join("");

    const bestAsk = Number(data.asks[0]?.[0]);
    const bestBid = Number(data.bids[0]?.[0]);

    if (bestAsk && bestBid) {
      setText("book-spread", `${formatNumber(bestAsk - bestBid, 4)} USDT`);
      setText("stat-bid", money(bestBid, 4));
      setText("stat-ask", money(bestAsk, 4));
    }
  }

  async function loadCryptoTicker(item) {
    const data = await getJSON(
      `${API}/ticker/24hr?symbol=${encodeURIComponent(item.symbol)}`
    );

    state.cryptoData.set(item.symbol, data);
    return data;
  }

  async function loadSelectedMarket(item) {
    clearStats();

    if (item.category !== "crypto") {
      setText("main-price", "See chart");
      setText("main-change", "Quote statistics are not connected to this terminal.");
      setText("chart-source", "TradingView chart · quote data may be delayed");
      setText("connection-status", "CHART CONNECTED");
      return;
    }

    try {
      const data = await loadCryptoTicker(item);
      renderStatistics(data);
      renderInstrumentList();
      renderTicker();
      renderCryptoTable();

      const depth = await getJSON(
        `${API}/depth?symbol=${encodeURIComponent(item.symbol)}&limit=10`
      );

      renderOrderBook(depth);

      setText("connection-status", "BINANCE DATA CONNECTED");
      setText("last-updated", `LAST UPDATE: ${new Date().toLocaleTimeString()}`);
    } catch (error) {
      console.error("Selected market:", error);
      setText("connection-status", "DATA UNAVAILABLE");
      setText("main-change", "Market data temporarily unavailable");
      setText("chart-source", error.message);
    }
  }

  async function loadAllCrypto() {
    const crypto = instruments.filter(item => item.category === "crypto");

    await Promise.allSettled(
      crypto.map(item => loadCryptoTicker(item))
    );

    renderInstrumentList();
    renderTicker();
    renderCryptoTable();

    const selected = state.selected;
    if (selected.category === "crypto") {
      const data = state.cryptoData.get(selected.symbol);

      if (data) {
        renderStatistics(data);

        try {
          const depth = await getJSON(
            `${API}/depth?symbol=${encodeURIComponent(selected.symbol)}&limit=10`
          );
          renderOrderBook(depth);
        } catch (error) {
          console.warn("Order book unavailable:", error);
        }
      }
    }

    setText("last-updated", `LAST UPDATE: ${new Date().toLocaleTimeString()}`);
  }

  function selectInstrument(item) {
    state.selected = item;

    renderInstrumentList();
    renderSelectedHeader(item);
    renderTradingView(item);

    loadSelectedMarket(item);
  }

  function initCategories() {
    document.querySelectorAll("[data-category]").forEach(button => {
      button.addEventListener("click", () => {
        state.category = button.dataset.category;

        document.querySelectorAll("[data-category]").forEach(other => {
          other.classList.toggle("active", other === button);
        });

        renderInstrumentList();
      });
    });
  }

  function initSearch() {
    $("instrument-search").addEventListener("input", event => {
      state.search = event.target.value.trim();
      renderInstrumentList();
    });
  }

  function initTimeframes() {
    document.querySelectorAll("[data-interval]").forEach(button => {
      button.addEventListener("click", () => {
        state.interval = button.dataset.interval;

        document.querySelectorAll("[data-interval]").forEach(other => {
          other.classList.toggle("active", other === button);
        });

        renderTradingView(state.selected);
      });
    });
  }

  function initChartStyle() {
    $("chart-style").addEventListener("change", event => {
      state.chartStyle = event.target.value;
      renderTradingView(state.selected);
    });
  }

  function initClock() {
    const update = () => {
      const now = new Date();
      setText(
        "clock",
        now.toLocaleTimeString("en-GB", {
          timeZone: "UTC",
          hour12: false
        }) + " UTC"
      );
    };

    update();
    setInterval(update, 1000);
  }

  function initRefresh() {
    $("refresh-button").addEventListener("click", async () => {
      const button = $("refresh-button");
      button.disabled = true;

      try {
        await loadAllCrypto();
        await loadSelectedMarket(state.selected);
      } finally {
        button.disabled = false;
      }
    });
  }

  async function init() {
    initClock();
    initCategories();
    initSearch();
    initTimeframes();
    initChartStyle();
    initRefresh();

    renderSelectedHeader(state.selected);
    renderInstrumentList();
    renderTradingView(state.selected);

    await loadAllCrypto();

    state.refreshTimer = setInterval(loadAllCrypto, 15000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
