"use strict";

(() => {
  const nameToCode = {
    "United States of America": "USA",
    "United States": "USA",
    "China": "CHN",
    "Germany": "DEU",
    "Poland": "POL",
    "United Kingdom": "GBR",
    "France": "FRA",
    "Japan": "JPN",
    "India": "IND",
    "Brazil": "BRA",
    "Canada": "CAN",
    "Italy": "ITA",
    "Spain": "ESP",
    "Russia": "RUS",
    "Russian Federation": "RUS",
    "Australia": "AUS",
    "South Korea": "KOR",
    "Republic of Korea": "KOR",
    "Netherlands": "NLD",
    "Switzerland": "CHE",
    "Mexico": "MEX",
    "Indonesia": "IDN",
    "Turkey": "TUR",
    "Türkiye": "TUR",
    "Saudi Arabia": "SAU",
    "South Africa": "ZAF",
    "Sweden": "SWE",
    "Norway": "NOR",
    "Belgium": "BEL",
    "Austria": "AUT",
    "Portugal": "PRT",
    "Greece": "GRC",
    "Ireland": "IRL",
    "Ukraine": "UKR",
    "Argentina": "ARG",
    "Chile": "CHL",
    "New Zealand": "NZL",
    "Singapore": "SGP",
    "Thailand": "THA",
    "Malaysia": "MYS",
    "Vietnam": "VNM",
    "Pakistan": "PAK",
    "Egypt": "EGY",
    "Nigeria": "NGA",
    "Kenya": "KEN",
    "United Arab Emirates": "ARE",
    "Israel": "ISR"
  };

  let heroGlobe = null;
  let atlasGlobe = null;
  let countryFeatures = [];
  let resizeObserver = null;

  function findCode(feature) {
    const name = feature && feature.properties && feature.properties.name;
    return nameToCode[name] || null;
  }

  function selectCountry(feature) {
    if (!feature) return;
    const name = feature.properties?.name || "Selected country";
    const code = findCode(feature);

    const selector = document.getElementById("country-select");
    if (selector && code) {
      const option = Array.from(selector.options).find(item => item.value === code);
      if (option) {
        selector.value = code;
        selector.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        window.dispatchEvent(new CustomEvent("archive:country-selected", {
          detail: { name, code }
        }));
      }
    } else {
      window.dispatchEvent(new CustomEvent("archive:country-selected", {
        detail: { name, code }
      }));
    }

    const status = document.getElementById("globe-status");
    if (status) status.textContent = name.toUpperCase();
  }

  async function loadCountries() {
    const response = await fetch("https://unpkg.com/world-atlas@2/countries-110m.json");
    if (!response.ok) throw new Error("World map data could not be loaded.");
    const topology = await response.json();
    const features = topojson.feature(topology, topology.objects.countries).features;
    countryFeatures = features;
    return features;
  }

  function buildGlobe(element, features, height) {
    if (!element || !window.Globe) return null;

    const globe = new window.Globe(element, {
      animateIn: true,
      waitForGlobeReady: true
    });

    globe
      .width(element.clientWidth || 500)
      .height(height)
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl("https://unpkg.com/three-globe/example/img/earth-night.jpg")
      .showAtmosphere(true)
      .atmosphereColor("#b8792b")
      .atmosphereAltitude(0.13)
      .showGraticules(true)
      .graticuleColor(() => "rgba(204,157,83,0.12)")
      .polygonsData(features)
      .polygonAltitude(feature => findCode(feature) ? 0.012 : 0.003)
      .polygonCapColor(feature => findCode(feature)
        ? "rgba(195,139,54,0.13)"
        : "rgba(74,54,28,0.08)")
      .polygonSideColor(() => "rgba(176,117,39,0.08)")
      .polygonStrokeColor(() => "rgba(222,171,91,0.58)")
      .polygonLabel(feature => {
        const name = feature.properties?.name || "Country";
        return `<div style="padding:7px 10px;background:#100c06;border:1px solid #b78a42;color:#f1d49b;font:12px Arial">${name}<br><small>Click to view country data</small></div>`;
      })
      .onPolygonClick(feature => selectCountry(feature))
      .onGlobeReady(() => {
        globe.pointOfView({ lat: 20, lng: 10, altitude: 2.1 }, 900);
      });

    globe.controls().autoRotate = true;
    globe.controls().autoRotateSpeed = 0.32;
    globe.controls().enableZoom = true;
    globe.controls().minDistance = 150;
    globe.controls().maxDistance = 500;

    return globe;
  }

  function resizeGlobe(globe, element, height) {
    if (!globe || !element) return;
    globe.width(element.clientWidth || 500);
    globe.height(height);
  }

  async function init() {
    const heroElement = document.getElementById("hero-globe");
    const atlasElement = document.getElementById("atlas-globe");

    try {
      const features = await loadCountries();
      if (heroElement) heroGlobe = buildGlobe(heroElement, features, 355);
      if (atlasElement) atlasGlobe = buildGlobe(atlasElement, features, 440);

      const status = document.getElementById("globe-status");
      if (status) status.textContent = "WORLD MAP READY";

      if ("ResizeObserver" in window) {
        resizeObserver = new ResizeObserver(() => {
          resizeGlobe(heroGlobe, heroElement, 355);
          resizeGlobe(atlasGlobe, atlasElement, 440);
        });
        if (heroElement) resizeObserver.observe(heroElement);
        if (atlasElement) resizeObserver.observe(atlasElement);
      } else {
        window.addEventListener("resize", () => {
          resizeGlobe(heroGlobe, heroElement, 355);
          resizeGlobe(atlasGlobe, atlasElement, 440);
        });
      }
    } catch (error) {
      console.error("Globe error:", error);
      const status = document.getElementById("globe-status");
      if (status) status.textContent = "MAP COULD NOT LOAD";
      if (heroElement) heroElement.innerHTML = '<div class="chart-empty">World map unavailable. Check your internet connection.</div>';
      if (atlasElement) atlasElement.innerHTML = '<div class="chart-empty">World map unavailable. Check your internet connection.</div>';
    }
  }

  window.ArchiveGlobe = { init, selectCountry };
  document.addEventListener("DOMContentLoaded", init);
})();
