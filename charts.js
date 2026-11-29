// js/charts.js

import { store } from "./data.js";
import { formatNumber } from "./config.js";

const chartInstances = new Map();

const GOLD = "#d4a65e";
const GREEN = "#83b978";

function destroyChart(id) {
  const existing = chartInstances.get(id);
  if (existing) {
    existing.destroy();
    chartInstances.delete(id);
  }
}

export function drawLineChart(id, labels, values, label, color = GOLD) {
  const canvas = document.getElementById(id);
  if (!canvas || !window.Chart) return false;

  destroyChart(id);

  chartInstances.set(id, new Chart(canvas, {
    type: "line",
    data: {
      labels,
      datasets: [{
        label,
        data: values,
        borderColor: color,
        backgroundColor: "rgba(190,145,75,.12)",
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        fill: true,
        tension: .28,
        spanGaps: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { intersect: false, mode: "index" },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#100d08",
          borderColor: "#bd9250",
          borderWidth: 1,
          titleColor: "#e1bd7b",
          bodyColor: "#e7d6b7",
          callbacks: {
            label: context => `${label}: ${formatNumber(context.parsed.y, 2)}`
          }
        }
      },
      scales: {
        x: {
          ticks: { color: "#9b896d", maxTicksLimit: 7 },
          grid: { color: "rgba(190,145,75,.07)" }
        },
        y: {
          ticks: { color: "#9b896d", maxTicksLimit: 5 },
          grid: { color: "rgba(190,145,75,.10)" }
        }
      }
    }
  }));

  return true;
}

export function drawSparkline(id, values, color = GOLD) {
  const canvas = document.getElementById(id);
  if (!canvas || !window.Chart || !values?.length) return false;

  destroyChart(id);

  chartInstances.set(id, new Chart(canvas, {
    type: "line",
    data: {
      labels: values.map((_, index) => index),
      datasets: [{
        data: values,
        borderColor: color,
        borderWidth: 1.6,
        pointRadius: 0,
        tension: .3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false }
      },
      scales: {
        x: { display: false },
        y: { display: false }
      }
    }
  }));

  return true;
}

export function renderBitcoinCharts() {
  const history = store.bitcoinHistory;
  if (!history.length) return;

  const labels = history.map(item => item.date);
  const values = history.map(item => item.price);

  drawLineChart("overview-chart", labels, values, "Bitcoin · USD");
  drawLineChart("bitcoin-chart", labels, values, "Bitcoin · USD");
  drawLineChart("market-chart", labels, values, "Bitcoin · USD");
  drawLineChart("history-btc-chart", labels, values, "Bitcoin · USD");

  drawSparkline("spark-btc", values.slice(-30));
}

export function renderGoldCharts() {
  const history = store.goldHistory;
  if (!history.length) return;

  const labels = history.map(item => item.date);
  const values = history.map(item => item.price);

  drawLineChart("gold-chart", labels, values, "Gold · PLN/g");
  drawLineChart("history-gold-chart", labels, values, "Gold · PLN/g");
  drawSparkline("spark-gold", values.slice(-30));
}

export function renderCurrencySparks() {
  const rates = store.rates;

  if (rates.EUR) {
    drawSparkline("spark-eur", [1 / rates.EUR]);
  }

  if (rates.GBP) {
    drawSparkline("spark-gbp", [1 / rates.GBP]);
  }
}

export function renderHistoryCharts() {
  renderBitcoinCharts();
  renderGoldCharts();
}

export function resizeCharts() {
  for (const chart of chartInstances.values()) {
    chart.resize();
  }
}
