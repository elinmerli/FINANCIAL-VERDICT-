
"use strict";

(() => {
  const WORLD_URL =
    "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

  const countryNames = {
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
    "Sweden": "SWE",
    "Norway": "NOR",
    "Ukraine": "UKR",
    "Mexico": "MEX",
    "South Africa": "ZAF",
    "Russian Federation": "RUS",
    "Russia": "RUS",
    "Turkey": "TUR",
    "Argentina": "ARG",
    "New Zealand": "NZL",
    "South Korea": "KOR",
    "Republic of Korea": "KOR",
    "Indonesia": "IDN",
    "Saudi Arabia": "SAU",
    "Egypt": "EGY",
    "Nigeria": "NGA",
    "Ireland": "IRL",
    "Portugal": "PRT",
    "Belgium": "BEL",
    "Austria": "AUT",
    "Denmark": "DNK",
    "Finland": "FIN",
    "Greece": "GRC",
    "Romania": "ROU",
    "Czechia": "CZE",
    "Hungary": "HUN",
    "Chile": "CHL",
    "Colombia": "COL",
    "Peru": "PER",
    "Pakistan": "PAK",
    "Thailand": "THA",
    "Vietnam": "VNM",
    "Malaysia": "MYS",
    "Singapore": "SGP"
  };

  let featuresPromise = null;
  let heroInstance = null;
  let atlasInstance = null;
  let selectedFeature = null;

  async function loadFeatures() {
    if (featuresPromise) return featuresPromise;

    featuresPromise = (async () => {
      if (!window.topojson) {
        throw new Error("TopoJSON library failed to load.");
      }

      const response = await fetch(WORLD_URL);
      if (!response.ok) {
        throw new Error(`World map request failed: ${response.status}`);
      }

      const topology = await response.json();
      return window.topojson.feature(
        topology,
        topology.objects.countries
      ).features;
    })();

    try {
      return await featuresPromise;
    } catch (error) {
      featuresPromise = null;
      throw error;
    }
  }

  function getName(feature) {
    return feature?.properties?.name || "Unknown country";
  }

  function getCode(feature) {
    return countryNames[getName(feature)] || null;
  }

  function selectCountry(feature) {
    if (!feature) return;

    selectedFeature = feature;
    const name = getName(feature);
    const code = getCode(feature);

    const title = document.getElementById("atlas-selected-country");
    const codeLabel = document.getElementById("atlas-country-code");
    const profile = document.getElementById("atlas-country-profile");

    if (title) title.textContent = name.toUpperCase();
    if (codeLabel) codeLabel.textContent = code || "COUNTRY CODE UNAVAILABLE";

    if (profile) {
      profile.textContent = code
        ? "Loading available World Bank indicators…"
        : "This territory has no country code in the current country-code register.";
    }

    if (code && window.ArchiveApp?.loadAtlasCountry) {
      window.ArchiveApp.loadAtlasCountry(code, name);
    }
  }

  function buildGlobe(element, features, isHero) {
    if (typeof window.Globe !== "function") {
      throw new Error("Globe.gl library is unavailable.");
    }

    const globe = window.Globe()(element)
      .width(Math.max(200, element.clientWidth))
      .height(Math.max(200, element.clientHeight))
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl(
        "https://unpkg.com/three-globe/example/img/earth-night.jpg"
      )
      .bumpImageUrl(
        "https://unpkg.com/three-globe/example/img/earth-topology.png"
      )
      .showAtmosphere(true)
      .atmosphereColor("#b28a50")
      .atmosphereAltitude(0.16)
      .polygonsData(features)
      .polygonCapColor(feature =>
        selectedFeature === feature
          ? "rgba(214,169,96,0.42)"
          : "rgba(178,138,80,0.08)"
      )
      .polygonSideColor(() => "rgba(178,138,80,0.06)")
      .polygonStrokeColor(() => "rgba(205,166,103,0.48)")
      .polygonAltitude(feature =>
        selectedFeature === feature ? 0.025 : 0.006
      )
      .onPolygonHover(feature => {
        element.style.cursor = feature ? "pointer" : "grab";
      })
      .onPolygonClick(feature => selectCountry(feature));

    const controls = globe.controls();
    controls.autoRotate = true;
    controls.autoRotateSpeed = isHero ? 0.22 : 0.38;
    controls.enableZoom = !isHero;
    controls.enablePan = false;
    controls.minDistance = 130;
    controls.maxDistance = 500;

    globe.pointOfView(
      isHero
        ? { lat: 20, lng: 15, altitude: 2.15 }
        : { lat: 20, lng: 10, altitude: 2.0 },
      0
    );

    const observer = new ResizeObserver(() => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (width > 0 && height > 0) {
        globe.width(width);
        globe.height(height);
      }
    });

    observer.observe(element);

    return { globe, observer };
  }

  async function initHero() {
    const element = document.getElementById("hero-globe");
    if (!element || heroInstance) return;

    try {
      const features = await loadFeatures();
      heroInstance = buildGlobe(element, features, true);
    } catch (error) {
      console.error("Hero globe:", error);
      element.innerHTML =
        '<div class="globe-error">The globe could not load. Check the internet connection and reload.</div>';
    }
  }

  async function initAtlas() {
    const element = document.getElementById("atlas-globe");
    if (!element || atlasInstance) return;

    try {
      const features = await loadFeatures();
      atlasInstance = buildGlobe(element, features, false);
    } catch (error) {
      console.error("Atlas globe:", error);
      element.innerHTML =
        '<div class="globe-error">The world atlas could not load. Check the internet connection and reload.</div>';
    }
  }

  window.ArchiveGlobe = Object.freeze({
    initHero,
    initAtlas,
    selectCountry: selectCountry
  });
})();
