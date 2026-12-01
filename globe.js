"use strict";

(() => {
  const WORLD_URL =
    "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

  const GOLD = "#c5a15b";
  const GOLD_LIGHT = "#e5c987";
  const DARK = "#11100c";

  let worldFeatures = [];
  let countryMap = new Map();
  let globes = [];
  let selectedCode = "USA";
  let rotationTimer = null;

  function countryCode(feature) {
    const id = String(feature.id || "").padStart(3, "0");
    return window.ArchiveData?.COUNTRY_CODES?.[id] || null;
  }

  function countryName(code) {
    return window.ArchiveData?.COUNTRY_NAMES?.[code] || code;
  }

  function setStatus(message) {
    const element = document.getElementById("globe-status");
    if (element) element.textContent = message;
  }

  function selectCountry(code) {
    if (!code) return;

    selectedCode = code;

    const select = document.getElementById("country-select");
    if (select) {
      const exists = Array.from(select.options).some(
        option => option.value === code
      );

      if (!exists) {
        const option = document.createElement("option");
        option.value = code;
        option.textContent = countryName(code);
        select.appendChild(option);
      }

      select.value = code;
    }

    window.dispatchEvent(new CustomEvent("archive:country-selected", {
      detail: {
        code,
        name: countryName(code)
      }
    }));

    globes.forEach(item => {
      item.globe.polygonCapColor(feature => {
        return countryCode(feature) === selectedCode
          ? GOLD_LIGHT
          : "rgba(151, 117, 59, 0.30)";
      });
    });
  }

  function makeGlobe(containerId, width, height) {
    const element = document.getElementById(containerId);

    if (!element || typeof window.Globe !== "function") return null;

    element.innerHTML = "";

    const globe = window.Globe()(element)
      .width(width || element.clientWidth || 500)
      .height(height || element.clientHeight || 400)
      .backgroundColor("rgba(0,0,0,0)")
      .showAtmosphere(true)
      .atmosphereColor("#9a773e")
      .atmosphereAltitude(0.13)
      .showGraticules(true)
      .globeImageUrl(
        "https://unpkg.com/three-globe/example/img/earth-night.jpg"
      )
      .polygonsData(worldFeatures)
      .polygonCapColor(feature =>
        countryCode(feature) === selectedCode
          ? GOLD_LIGHT
          : "rgba(151, 117, 59, 0.30)"
      )
      .polygonSideColor(() => "rgba(90, 65, 30, 0.20)")
      .polygonStrokeColor(() => "rgba(215, 177, 105, 0.55)")
      .polygonAltitude(feature =>
        countryCode(feature) === selectedCode ? 0.014 : 0.004
      )
      .polygonLabel(feature => {
        const code = countryCode(feature);
        return `
          <div style="
            background:#100e09;
            color:#e4c47f;
            border:1px solid #8e713f;
            padding:8px 12px;
            font-family:Arial,sans-serif;
            font-size:12px;
          ">
            <b>${countryName(code || "—")}</b>
            <div style="color:#aaa;margin-top:3px">
              Click to explore
            </div>
          </div>
        `;
      })
      .onPolygonClick(feature => {
        const code = countryCode(feature);
        if (code) selectCountry(code);
      });

    const controls = globe.controls();
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.35;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 130;
    controls.maxDistance = 500;

    globes.push({ id: containerId, globe, element });

    return globe;
  }

  async function loadWorld() {
    if (!window.topojson) {
      throw new Error("TopoJSON library is unavailable.");
    }

    const response = await fetch(WORLD_URL);
    if (!response.ok) throw new Error("World map download failed.");

    const topology = await response.json();
    const object = topology.objects.countries;

    worldFeatures = window.topojson.feature(
      topology,
      object
    ).features;

    worldFeatures.forEach(feature => {
      const code = countryCode(feature);
      if (code) countryMap.set(code, feature);
    });
  }

  function resizeGlobes() {
    globes.forEach(item => {
      const width = item.element.clientWidth;
      const height = item.element.clientHeight;

      if (width > 0 && height > 0) {
        item.globe.width(width).height(height);
      }
    });
  }

  function init(containerId) {
    if (!worldFeatures.length) return;

    const element = document.getElementById(containerId);
    if (!element) return;

    if (globes.some(item => item.id === containerId)) return;

    const isHero = containerId === "hero-globe";
    makeGlobe(
      containerId,
      element.clientWidth,
      isHero ? 390 : 480
    );

    resizeGlobes();
  }

  async function start() {
    try {
      setStatus("Loading world map…");

      await loadWorld();

      init("hero-globe");
      init("atlas-globe");

      setStatus("WORLD MAP ACTIVE");

      const selector = document.getElementById("country-select");
      if (selector) {
        selector.addEventListener("change", () => {
          selectCountry(selector.value);
        });
      }

      selectCountry(selectedCode);

      window.addEventListener("resize", resizeGlobes);

      if (window.ResizeObserver) {
        const observer = new ResizeObserver(resizeGlobes);
        ["hero-globe", "atlas-globe"].forEach(id => {
          const element = document.getElementById(id);
          if (element) observer.observe(element);
        });
      }

    } catch (error) {
      console.error("Globe error:", error);
      setStatus("World map unavailable");
    }
  }

  window.ArchiveGlobe = {
    init,
    start,
    selectCountry,
    resize: resizeGlobes
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
