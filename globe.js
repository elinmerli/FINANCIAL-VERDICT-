
"use strict";

/*
  THE MONETARY ARCHIVE
  globe.js — interactive 3D globe

  Uses:
  - globe.gl
  - TopoJSON client
  - world-atlas public geography data
*/

(() => {
  const WORLD_URL =
    "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

  const countryCodes = {
    "United States of America": "USA",
    "United States": "USA",
    "Poland": "POL",
    "Germany": "DEU",
    "France": "FRA",
    "United Kingdom": "GBR",
    "Japan": "JPN",
    "China": "CHN",
    "India": "IND",
    "Brazil": "BRA",
    "Canada": "CAN",
    "Italy": "ITA",
    "Spain": "ESP",
    "Australia": "AUS",
    "Switzerland": "CHE",
    "Netherlands": "NLD",
    "Belgium": "BEL",
    "Austria": "AUT",
    "Portugal": "PRT",
    "Sweden": "SWE",
    "Norway": "NOR",
    "Finland": "FIN",
    "Denmark": "DNK",
    "Ireland": "IRL",
    "Greece": "GRC",
    "Turkey": "TUR",
    "Ukraine": "UKR",
    "Mexico": "MEX",
    "Argentina": "ARG",
    "Chile": "CHL",
    "South Africa": "ZAF",
    "Egypt": "EGY",
    "Nigeria": "NGA",
    "Kenya": "KEN",
    "Saudi Arabia": "SAU",
    "United Arab Emirates": "ARE",
    "Israel": "ISR",
    "South Korea": "KOR",
    "Republic of Korea": "KOR",
    "Indonesia": "IDN",
    "Thailand": "THA",
    "Vietnam": "VNM",
    "New Zealand": "NZL",
    "Russia": "RUS",
    "Russian Federation": "RUS",
    "Czechia": "CZE",
    "Czech Republic": "CZE",
    "Romania": "ROU",
    "Hungary": "HUN",
    "Bulgaria": "BGR",
    "Slovakia": "SVK",
    "Croatia": "HRV",
    "Serbia": "SRB",
    "Iceland": "ISL",
    "Luxembourg": "LUX",
    "Singapore": "SGP",
    "Pakistan": "PAK",
    "Bangladesh": "BGD",
    "Philippines": "PHL",
    "Malaysia": "MYS",
    "Peru": "PER",
    "Colombia": "COL",
    "Morocco": "MAR",
    "Algeria": "DZA",
    "Tunisia": "TUN",
    "Ethiopia": "ETH",
    "Ghana": "GHA"
  };

  const instances = new Map();
  let worldFeatures = null;
  let worldPromise = null;
  let selectedCountry = null;

  function getElement(id) {
    return document.getElementById(id);
  }

  async function loadWorld() {
    if (worldFeatures) return worldFeatures;
    if (worldPromise) return worldPromise;

    worldPromise = (async () => {
      if (typeof window.topojson === "undefined") {
        throw new Error("TopoJSON library has not loaded.");
      }

      const response = await fetch(WORLD_URL, { cache: "force-cache" });

      if (!response.ok) {
        throw new Error(`World map request failed (${response.status}).`);
      }

      const topology = await response.json();
      const object = topology.objects.countries;

      worldFeatures = window.topojson.feature(topology, object).features;

      return worldFeatures;
    })();

    try {
      return await worldPromise;
    } catch (error) {
      worldPromise = null;
      throw error;
    }
  }

  function countryName(feature) {
    return feature?.properties?.name || "Unknown country";
  }

  function countryCode(feature) {
    const name = countryName(feature);
    return countryCodes[name] || null;
  }

  function notifyCountry(feature) {
    const name = countryName(feature);
    const code = countryCode(feature);

    selectedCountry = { name, code };

    const nameElement = getElement("atlas-selected-country");
    const codeElement = getElement("atlas-country-code");
    const profileElement = getElement("atlas-country-profile");

    if (nameElement) nameElement.textContent = name.toUpperCase();
    if (codeElement) codeElement.textContent = code || "CODE UNAVAILABLE";

    if (profileElement) {
      if (!code) {
        profileElement.textContent =
          "The selected territory is not currently mapped to a World Bank country code.";
      } else {
        profileElement.textContent = "Loading official economic indicators…";
      }
    }

    if (typeof window.ArchiveApp?.loadAtlasCountry === "function" && code) {
      window.ArchiveApp.loadAtlasCountry(code, name);
    }
  }

  function makeGlobe(container, features, options = {}) {
    if (typeof window.Globe !== "function") {
      throw new Error("Globe.gl library has not loaded.");
    }

    const isHero = options.hero === true;

    const globe = window.Globe()(container)
      .width(container.clientWidth)
      .height(container.clientHeight)
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl(
        "https://unpkg.com/three-globe/example/img/earth-night.jpg"
      )
      .bumpImageUrl(
        "https://unpkg.com/three-globe/example/img/earth-topology.png"
      )
      .showAtmosphere(true)
      .atmosphereColor("#b68a4c")
      .atmosphereAltitude(0.17)
      .polygonsData(features)
      .polygonCapColor(() => "rgba(181,132,65,0.12)")
      .polygonSideColor(() => "rgba(181,132,65,0.08)")
      .polygonStrokeColor(() => "rgba(221,184,119,0.45)")
      .polygonAltitude(feature =>
        selectedCountry &&
        selectedCountry.name === countryName(feature)
          ? 0.025
          : 0.006
      )
      .onPolygonHover(feature => {
        container.style.cursor = feature ? "pointer" : "grab";
      })
      .onPolygonClick(feature => {
        if (feature) notifyCountry(feature);
      });

    const controls = globe.controls();
    controls.enableZoom = !isHero;
    controls.enablePan = false;
    controls.autoRotate = true;
    controls.autoRotateSpeed = isHero ? 0.24 : 0.38;
    controls.minDistance = 130;
    controls.maxDistance = 550;

    if (isHero) {
      globe.pointOfView({ lat: 24, lng: 12, altitude: 2.1 }, 0);
    } else {
      globe.pointOfView({ lat: 20, lng: 10, altitude: 2.0 }, 0);
    }

    let resizeFrame = null;

    const resize = () => {
      if (resizeFrame) cancelAnimationFrame(resizeFrame);

      resizeFrame = requestAnimationFrame(() => {
        const width = container.clientWidth;
        const height = container.clientHeight;

        if (width > 0 && height > 0) {
          globe.width(width);
          globe.height(height);
        }
      });
    };

    const observer = new ResizeObserver(resize);
    observer.observe(container);

    resize();

    return {
      globe,
      observer,
      destroy() {
        observer.disconnect();
        if (typeof globe._destructor === "function") {
          globe._destructor();
        }
      }
    };
  }

  async function create(id, options = {}) {
    if (instances.has(id)) return instances.get(id);

    const container = getElement(id);
    if (!container) return null;

    try {
      const features = await loadWorld();
      const instance = makeGlobe(container, features, options);
      instances.set(id, instance);
      return instance;
    } catch (error) {
      console.error("Globe initialization:", error);
      container.innerHTML =
        '<div class="globe-error">The interactive globe could not be loaded. Check your internet connection and reload the page.</div>';
      return null;
    }
  }

  async function initHero() {
    return create("hero-globe", { hero: true });
  }

  async function initAtlas() {
    return create("atlas-globe", { hero: false });
  }

  function getSelectedCountry() {
    return selectedCountry ? { ...selectedCountry } : null;
  }

  window.ArchiveGlobe = Object.freeze({
    initHero,
    initAtlas,
    getSelectedCountry,
    countryCodes
  });
})();
