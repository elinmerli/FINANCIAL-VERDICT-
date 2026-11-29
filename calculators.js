// js/calculators.js

import { formatMoney } from "./config.js";

function getNumber(id) {
  const value = Number(document.getElementById(id)?.value);

  if (!Number.isFinite(value) || value < 0) {
    throw new Error("Enter a valid non-negative number.");
  }

  return value;
}

function setOutput(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

export function calculateCompoundInterest() {
  try {
    const principal = getNumber("principal");
    const rate = getNumber("interest-rate") / 100;
    const years = getNumber("interest-years");
    const periods = getNumber("compound-period");

    if (periods <= 0) throw new Error("Invalid compounding period.");

    const result = principal * Math.pow(
      1 + rate / periods,
      periods * years
    );

    setOutput("interest-result", formatMoney(result, "USD"));
  } catch (error) {
    setOutput("interest-result", error.message);
  }
}

export function calculateInflation() {
  try {
    const amount = getNumber("inflation-amount");
    const rate = getNumber("inflation-rate") / 100;
    const years = getNumber("inflation-years");

    const futureAmount = amount * Math.pow(1 + rate, years);

    setOutput("inflation-result", formatMoney(futureAmount, "USD"));
  } catch (error) {
    setOutput("inflation-result", error.message);
  }
}

export function initCalculators() {
  document.getElementById("interest-calculate")
    ?.addEventListener("click", calculateCompoundInterest);

  document.getElementById("inflation-calculate")
    ?.addEventListener("click", calculateInflation);

  calculateCompoundInterest();
  calculateInflation();
}
