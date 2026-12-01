"use strict";

(() => {
  const WORLD_URL =
    "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

  const NAME_TO_CODE = {
    "United States of America": "USA",
    "United States": "USA",
    "China": "CHN",
    "Japan": "JPN",
    "Germany": "DEU",
    "India": "IND",
    "United Kingdom": "GBR",
    "France": "FRA",
    "Poland": "POL",
    "Brazil": "BRA",
    "Canada": "CAN",
    "Italy": "ITA",
    "South Korea": "KOR",
    "Republic of Korea": "KOR",
    "Australia": "AUS",
    "Russia": "RUS",
    "Russian Federation": "RUS",
    "Mexico": "MEX",
    "Spain": "ESP",
    "Netherlands": "NLD",
    "Switzerland": "CHE",
    "Sweden": "SWE",
    "Norway": "NOR",
    "Turkey": "TUR",
    "Türkiye": "TUR",
    "Indonesia": "IDN",
    "Saudi Arabia": "SAU",
    "South Africa": "ZAF",
    "Argentina": "ARG",
    "Belgium": "BEL",
    "Austria": "AUT",
    "Denmark": "DNK",
    "Finland": "FIN",
    "Ireland": "IRL",
    "Israel": "ISR",
    "Singapore": "SGP",
    "Thailand": "THA",
    "Vietnam": "VNM",
    "Egypt": "EGY",
    "Pakistan": "PAK",
    "Portugal": "PRT",
    "Greece": "GRC",
    "Czechia": "CZE",
    "Czech Republic": "CZE",
    "Hungary": "HUN",
    "New Zealand": "NZL",
    "Chile": "CHL",
    "Colombia": "COL",
    "Peru": "PER"
  };

  let worldFeatures = null;
  const instances = new Map();

  function emitCountry(code, name) {
    if (!code) return;

    window.dispatchEvent(new CustomEvent("archive:country-selected", {
      detail: { code, name }
    }));
  }

  function createGlobe(element, id) {
    if (!element || typeof window.Globe !== "function") return null;

    if (instances.has(id)) {
      return instances.get(id);
    }

    const globe = window.Globe()(element)
      .width(element.clientWidth || 500)
      .height(element.clientHeight || 300)
      .backgroundColor("rgba(0,0,0,0)")
      .showAtmosphere(true)
      .atmosphereColor("#9a773d")
      .atmosphereAltitude(0.13)
      .showGraticules(true)
      .graticulesColor(() => "rgba(183,145,78,0.12)")
      .polygonsData(worldFeatures || [])
      .polygonCapColor(() => "rgba(174,130,59,0.23)")
      .polygonSideColor(() => "rgba(92,67,31,0.25)")
      .polygonStrokeColor(() => "rgba(206,168,103,0.52)")
      .polygonAltitude(() => 0.008)
      .polygonLabel(feature => {
        const name = feature.properties?.name || "Unknown";
        return `<div style="padding:6px 9px;background:#111;border:1px solid #80683d;color:#e2c17b;font:11px Arial">${name}</div>`;
      })
      .onPolygonClick(feature => {
        const name = feature.properties?.name || "";
        emitCountry(NAME_TO_CODE[name], name);
      })
      .onPolygonHover(feature => {
        element.style.cursor = feature ? "pointer" : "grab";
      });

    globe.globeMaterial({
      color: "#17140e",
      emissive: "#30220e",
      emissiveIntensity: 0.28,
      shininess: 0.55
    });

    globe.controls().autoRotate = true;
    globe.controls().autoRotateSpeed = 0.38;
    globe.controls().enableDamping = true;
    globe.controls().dampingFactor = 0.08;
    globe.controls().minDistance = 130;
    globe.controls().maxDistance = 450;

    globe.pointOfView({ lat: 20, lng: 8, altitude: 2.25 }, 0);

    instances.set(id, globe);
    return globe;
  }

  function resizeGlobe(id) {
    const globe = instances.get(id);
    if (!globe) return;

    const element = globe._destructor
      ? null
      : document.getElementById(id);

    if (!element) return;

    globe.width(element.clientWidth || 500);
    globe.height(element.clientHeight || 300);
  }

  async function loadWorld() {
    if (worldFeatures) return worldFeatures;

    const response = await fetch(WORLD_URL);

    if (!response.ok) {
      throw new Error("Не удалось загрузить карту мира");
    }

    const topology = await response.json();

    if (!window.topojson) {
      throw new Error("Библиотека TopoJSON не загружена");
    }

    const object =
      topology.objects.countries ||
      Object.values(topology.objects)[0];

    worldFeatures = window.topojson.feature(
      topology,
      object
    ).features;

    return worldFeatures;
  }

  async function init() {
    try {
      await loadWorld();

      createGlobe(
        document.getElementById("hero-globe"),
        "hero-globe"
      );

      createGlobe(
        document.getElementById("atlas-globe"),
        "atlas-globe"
      );

      const status = document.getElementById("globe-status");
      if (status) status.textContent = "КАРТА АКТИВНА";

      requestAnimationFrame(() => {
        resizeGlobe("hero-globe");
        resizeGlobe("atlas-globe");
      });
    } catch (error) {
      console.error("Globe error:", error);

      const status = document.getElementById("globe-status");
      if (status) status.textContent = "Карта недоступна";
    }
  }

  window.addEventListener("resize", () => {
    resizeGlobe("hero-globe");
    resizeGlobe("atlas-globe");
  });

  window.ArchiveGlobe = {
    init,
    emitCountry
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
