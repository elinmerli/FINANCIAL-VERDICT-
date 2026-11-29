
"use strict";

(() => {
  const WORLD_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
  const EARTH_IMAGE = "https://unpkg.com/three-globe/example/img/earth-night.jpg";
  const BUMP_IMAGE = "https://unpkg.com/three-globe/example/img/earth-topology.png";

  let countries = [];
  let worldLoaded = false;
  let heroGlobe = null;
  let atlasGlobe = null;
  let atlasInitialized = false;
  let selectedFeature = null;

  const countryCodes = {
    "United States of America": "USA",
    "United States": "USA",
    "Canada": "CAN",
    "Mexico": "MEX",
    "Brazil": "BRA",
    "Argentina": "ARG",
    "Chile": "CHL",
    "United Kingdom": "GBR",
    "France": "FRA",
    "Germany": "DEU",
    "Spain": "ESP",
    "Italy": "ITA",
    "Poland": "POL",
    "Netherlands": "NLD",
    "Belgium": "BEL",
    "Switzerland": "CHE",
    "Austria": "AUT",
    "Norway": "NOR",
    "Sweden": "SWE",
    "Finland": "FIN",
    "Denmark": "DNK",
    "Ukraine": "UKR",
    "Russia": "RUS",
    "Turkey": "TUR",
    "China": "CHN",
    "India": "IND",
    "Japan": "JPN",
    "South Korea": "KOR",
    "Indonesia": "IDN",
    "Thailand": "THA",
    "Vietnam": "VNM",
    "Australia": "AUS",
    "New Zealand": "NZL",
    "South Africa": "ZAF",
    "Egypt": "EGY",
    "Nigeria": "NGA",
    "Kenya": "KEN",
    "Saudi Arabia": "SAU",
    "United Arab Emirates": "ARE",
    "Iran": "IRN",
    "Iraq": "IRQ",
    "Pakistan": "PAK",
    "Bangladesh": "BGD",
    "Greece": "GRC",
    "Portugal": "PRT",
    "Ireland": "IRL",
    "Romania": "ROU",
    "Czechia": "CZE",
    "Czech Republic": "CZE",
    "Hungary": "HUN",
    "Iceland": "ISL",
    "Morocco": "MAR",
    "Algeria": "DZA",
    "Ethiopia": "ETH",
    "Ghana": "GHA",
    "Peru": "PER",
    "Colombia": "COL",
    "Venezuela": "VEN",
    "Cuba": "CUB",
    "Israel": "ISR",
    "Singapore": "SGP",
    "Malaysia": "MYS",
    "Philippines": "PHL"
  };

  function setCountryCallback(feature) {
    if (!feature) return;

    selectedFeature = feature;
    const name = feature.properties && feature.properties.name
      ? feature.properties.name
      : "Unknown country";
    const code = countryCodes[name] || "";

    if (typeof window.onArchiveCountrySelect === "function") {
      window.onArchiveCountrySelect({ name, code, feature });
    }
  }

  function showGlobeError(container, message) {
    if (!container) return;
    container.innerHTML = "";
    const note = document.createElement("div");
    note.className = "globe-error";
    note.textContent = message;
    container.appendChild(note);
  }

  async function loadCountries() {
    if (worldLoaded) return countries;

    if (!window.topojson || typeof window.topojson.feature !== "function") {
      throw new Error("Geographic library did not load.");
    }

    const response = await fetch(WORLD_URL);
    if (!response.ok) throw new Error(`Map data error: ${response.status}`);

    const topology = await response.json();
    const object = topology.objects && (
      topology.objects.countries ||
      topology.objects.land
    );

    if (!object) throw new Error("Country boundary data is missing.");

    const geo = window.topojson.feature(topology, object);
    countries = geo.features || [];

    if (!countries.length) throw new Error("No country boundaries were found.");

    worldLoaded = true;
    return countries;
  }

  function globeBase(container, interactive) {
    if (!container || !window.Globe) return null;

    const globe = window.Globe()(container)
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl(EARTH_IMAGE)
      .bumpImageUrl(BUMP_IMAGE)
      .showAtmosphere(true)
      .atmosphereColor("#9a8050")
      .atmosphereAltitude(0.13)
      .showGraticules(true)
      .graticuleColor(() => "rgba(183,155,99,0.12)")
      .width(Math.max(container.clientWidth, 260))
      .height(Math.max(container.clientHeight, 240));

    if (interactive) {
      globe.enablePointerInteraction(true);
      globe.enableZoom(true);
      globe.enableNavigationControls(true);
      globe.controls().autoRotate = true;
      globe.controls().autoRotateSpeed = 0.35;
    } else {
      globe.enablePointerInteraction(false);
      globe.enableZoom(false);
      globe.enableNavigationControls(false);
      globe.controls().autoRotate = true;
      globe.controls().autoRotateSpeed = 0.48;
    }

    return globe;
  }

  function applyCountryPolygons(globe, interactive) {
    globe
      .polygonsData(countries)
      .polygonGeoJsonGeometry(feature => feature.geometry)
      .polygonAltitude(feature => {
        if (selectedFeature && feature === selectedFeature) return 0.025;
        return interactive ? 0.006 : 0.003;
      })
      .polygonCapColor(feature => {
        if (selectedFeature && feature === selectedFeature) {
          return "rgba(194,164,103,0.68)";
        }
        return interactive
          ? "rgba(142,119,76,0.20)"
          : "rgba(142,119,76,0.13)";
      })
      .polygonSideColor(() => "rgba(60,49,31,0.18)")
      .polygonStrokeColor(() => "rgba(194,164,103,0.52)")
      .polygonLabel(feature => {
        const name = feature.properties && feature.properties.name
          ? feature.properties.name
          : "Country";
        return `<div style="background:#171611;color:#d4bd87;border:1px solid #806c45;padding:7px 10px;font:11px Georgia,serif">${name}</div>`;
      });

    if (interactive) {
      globe.onPolygonClick((feature) => {
        selectedFeature = feature;
        globe.polygonsData([...countries]);
        setCountryCallback(feature);
      });
      globe.onPolygonHover(feature => {
        if (globe.controls && globe.controls()) {
          globe.controls().autoRotate = !feature;
        }
      });
    }
  }

  function resizeGlobe(globe, container) {
    if (!globe || !container) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width > 0 && height > 0) {
      globe.width(width);
      globe.height(height);
    }
  }

  async function initHero() {
    const container = document.getElementById("hero-globe");
    if (!container || heroGlobe || !window.Globe) return;

    try {
      await loadCountries();
      heroGlobe = globeBase(container, false);
      if (!heroGlobe) return;
      applyCountryPolygons(heroGlobe, false);
      heroGlobe.pointOfView({ lat: 18, lng: 8, altitude: 2.2 }, 0);
      resizeGlobe(heroGlobe, container);
    } catch (error) {
      console.error("Hero globe:", error);
      showGlobeError(container, "The geographic model could not be loaded.");
    }
  }

  async function initAtlas() {
    const container = document.getElementById("atlas-globe");
    if (!container || atlasInitialized || !window.Globe) return;

    try {
      await loadCountries();

      if (container.clientWidth === 0 || container.clientHeight === 0) {
        return;
      }

      atlasGlobe = globeBase(container, true);
      if (!atlasGlobe) return;

      applyCountryPolygons(atlasGlobe, true);
      atlasGlobe.pointOfView({ lat: 22, lng: 12, altitude: 2.1 }, 0);
      resizeGlobe(atlasGlobe, container);
      atlasInitialized = true;
    } catch (error) {
      console.error("Atlas globe:", error);
      showGlobeError(container, "The atlas could not be loaded. Please refresh the page.");
    }
  }

  function resetAtlas() {
    if (!atlasGlobe) return;
    selectedFeature = null;
    atlasGlobe.pointOfView({ lat: 22, lng: 12, altitude: 2.1 }, 700);
    atlasGlobe.controls().autoRotate = true;
    atlasGlobe.polygonsData([...countries]);
    if (typeof window.onArchiveCountrySelect === "function") {
      window.onArchiveCountrySelect(null);
    }
  }

  function resizeAll() {
    resizeGlobe(heroGlobe, document.getElementById("hero-globe"));
    resizeGlobe(atlasGlobe, document.getElementById("atlas-globe"));
  }

  window.ArchiveGlobe = {
    initHero,
    initAtlas,
    resetAtlas,
    resizeAll
  };

  window.addEventListener("load", () => {
    initHero();
    const atlasButton = document.querySelector('[data-page="atlas"]');
    if (atlasButton) {
      atlasButton.addEventListener("click", () => {
        window.setTimeout(initAtlas, 100);
      });
    }
    window.addEventListener("resize", resizeAll);
  });
})();
