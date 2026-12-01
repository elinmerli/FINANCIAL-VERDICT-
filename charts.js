"use strict";

(() => {
  const $ = selector => document.querySelector(selector);

  function formatPrice(value) {
    return Number(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function drawCandles(canvas, candles) {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width));
    const height = 300;
    const ratio = window.devicePixelRatio || 1;

    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = "#11151a";
    ctx.fillRect(0, 0, width, height);

    if (!candles.length) {
      ctx.fillStyle = "#8c949e";
      ctx.font = "12px sans-serif";
      ctx.fillText("No historical data available", 20, 150);
      return;
    }

    const high = Math.max(...candles.map(item => item.high));
    const low = Math.min(...candles.map(item => item.low));
    const range = high - low || 1;

    const left = 62;
    const right = width - 15;
    const top = 18;
    const bottom = height - 27;
    const plotHeight = bottom - top;
    const plotWidth = right - left;
    const step = plotWidth / candles.length;

    const y = value => bottom - ((value - low) / range) * plotHeight;

    ctx.font = "10px monospace";
    ctx.lineWidth = 1;

    for (let i = 0; i <= 4; i++) {
      const yy = top + (plotHeight * i) / 4;
      const value = high - (range * i) / 4;

      ctx.strokeStyle = "#293039";
      ctx.beginPath();
      ctx.moveTo(left, yy);
      ctx.lineTo(right, yy);
      ctx.stroke();

      ctx.fillStyle = "#89929c";
      ctx.fillText(formatPrice(value), 5, yy + 3);
    }

    candles.forEach((candle, index) => {
      const x = left + index * step + step / 2;
      const rising = candle.close >= candle.open;
      const color = rising ? "#64b995" : "#d47777";

      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y(candle.high));
      ctx.lineTo(x, y(candle.low));
      ctx.stroke();

      const bodyTop = y(Math.max(candle.open, candle.close));
      const bodyBottom = y(Math.min(candle.open, candle.close));
      const bodyWidth = Math.max(2, Math.min(9, step * 0.62));

      ctx.fillRect(
        x - bodyWidth / 2,
        bodyTop,
        bodyWidth,
        Math.max(1, bodyBottom - bodyTop)
      );
    });
  }

  async function renderChart(asset, days) {
    const canvas = $("#market-chart");
    const source = $("#chart-data-source");
    const price = $("#chart-last-price");

    if (!canvas) return;

    if (!window.ArchiveData) {
      if (source) source.textContent = "Data module unavailable";
      return;
    }

    if (source) source.textContent = "Loading historical data…";

    try {
      const candles = await ArchiveData.getCryptoHistory(asset, days);

      if (!candles.length) {
        throw new Error("No historical observations returned.");
      }

      drawCandles(canvas, candles);

      const latest = candles[candles.length - 1];
      if (price) price.textContent = `$${formatPrice(latest.close)}`;
      if (source) {
        source.textContent = `Binance · ${asset}/USDT · ${candles.length} observations`;
      }
    } catch (error) {
      const ctx = canvas.getContext("2d");
      const rect = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;

      canvas.width = Math.max(320, Math.floor(rect.width)) * ratio;
      canvas.height = 300 * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#11151a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#d47777";
      ctx.font = "12px sans-serif";
      ctx.fillText("Chart data unavailable", 20, 150);

      if (price) price.textContent = "—";
      if (source) source.textContent = error.message;
    }
  }

  window.ArchiveCharts = Object.freeze({
    render: renderChart,
    drawCandles
  });
})();
