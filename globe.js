
"use strict";

(() => {
  const WORLD_URL =
    "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

  let featuresPromise = null;
  let heroInstance = null;
  let atlasInstance = null;
  let selectedFeature = null;
  let resizeObserver = null;

  const nameToCode = {
    "United States of America": "USA",
    "United States": "USA",
    Poland: "POL",
    Germany: "DEU",
    France: "FRA",
    "United Kingdom": "GBR",
    Japan: "JPN",
    China: "CHN",
    India: "IND",
    Brazil: "BRA",
    Canada: "CAN",
    Italy: "ITA",
    Spain: "ESP",
    Australia: "AUS",
    Switzerland: "CHE",
    Netherlands: "NLD",
    Sweden: "SWE",
    Norway: "NOR",
    Ukraine: "UKR",
    Mexico: "MEX",
    "South Africa": "ZAF",
    "Russian Federation": "RUS",
    Russia: "RUS",
    Turkey: "TUR",
    Türkiye: "TUR",
    Argentina: "ARG",
    "New Zealand": "NZL",
    "South Korea": "KOR",
    "Republic of Korea": "KOR",
    Indonesia: "IDN",
    "Saudi Arabia": "SAU",
    Egypt: "EGY",
    Nigeria: "NGA",
    Ireland: "IRL",
    Portugal: "PRT",
    Belgium: "BEL",
    Austria: "AUT",
    Denmark: "DNK",
    Finland: "FIN",
    Greece: "GRC",
    Romania: "ROU",
    Czechia: "CZE",
    "Czech Republic": "CZE",
    Hungary: "HUN",
    Chile: "CHL",
    Colombia: "COL",
    Peru: "PER",
    Pakistan: "PAK",
    Thailand: "THA",
    Vietnam: "VNM",
    Malaysia: "MYS",
    Singapore: "SGP"
  };

  function getName(feature) {
    return feature?.properties?.name || "Unknown country";
  }

  function getCode(feature) {
    const name = getName(feature);
    return nameToCode[name] ||
      window.ArchiveData?.getCountryCodeByName(name) ||
      null;
  }

  async function loadFeatures() {
    if (featuresPromise) return featuresPromise;

    featuresPromise = (async () => {
      if (!window.topojson || typeof window.topojson.feature !== "function") {
        throw new Error("TopoJSON library did not load.");
      }

      const response = await fetch(WORLD_URL, { cache: "force-cache" });

      if (!response.ok) {
        throw new Error(`World map request failed: HTTP ${response.status}`);
      }

      const topology = await response.json();

      if (!topology.objects?.countries) {
        throw new Error("World map data has an unexpected format.");
      }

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

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }

  function selectCountry(feature) {
    if (!feature) return;

    selectedFeature = feature;

    const name = getName(feature);
    const code = getCode(feature);

    setText("atlas-selected-country", name.toUpperCase());
    setText("atlas-country-code", code || "CODE UNAVAILABLE");

    const profile = document.getElementById("atlas-country-profile");

    if (profile) {
      profile.textContent = code
        ? "Loading available World Bank indicators…"
        : "No matching country code is available for this territory.";
    }

    if (code && window.ArchiveApp?.loadAtlasCountry) {
      window.ArchiveApp.loadAtlasCountry(code, name);
    }
  }

  function createGlobe(element, features, isHero) {
    if (typeof window.Globe !== "function") {
      throw new Error("Globe.gl library did not load.");
    }

    const width = Math.max(250, element.clientWidth || 500);
    const height = Math.max(250, element.clientHeight || 400);

    const globe = window.Globe()(element)
      .width(width)
      .height(height)
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl(
        "https://unpkg.com/three-globe/example/img/earth-night.jpg"
      )
      .bumpImageUrl(
        "https://unpkg.com/three-globe/example/img/earth-topology.png"
      )
      .showAtmosphere(true)
      .atmosphereColor("#a98751")
      .atmosphereAltitude(0.13)
      .polygonsData(features)
      .polygonCapColor(feature =>
        selectedFeature === feature
          ? "rgba(204,163,91,0.46)"
          : "rgba(169,132,72,0.045)"
      )
      .polygonSideColor(() => "rgba(169,132,72,0.04)")
      .polygonStrokeColor(() => "rgba(194,157,94,0.40)")
      .polygonAltitude(feature =>
        selectedFeature === feature ? 0.012 : 0.002
      )
      .polygonLabel(feature => {
        const name = getName(feature);
        return `<div style="background:#100d08;color:#d1b078;padding:7px 10px;border:1px solid #78613d;font:11px Georgia,serif">${escapeHTML(name)}</div>`;
      })
      .onPolygonHover(feature => {
        element.style.cursor = feature ? "pointer" : "grab";
      })
      .onPolygonClick(feature => {
        if (feature && !isHero) {
          selectCountry(feature);
          if (atlasInstance) {
            atlasInstance.globe.polygonsData(features);
          }
        }
      });

    const controls = globe.controls();

    controls.autoRotate = true;
    controls.autoRotateSpeed = isHero ? 0.18 : 0.28;
    controls.enableZoom = !isHero;
    controls.enablePan = false;
    controls.minDistance = 120;
    controls.maxDistance = 450;

    globe.pointOfView(
      isHero
        ? { lat: 20, lng: 15, altitude: 2.2 }
        : { lat: 20, lng: 10, altitude: 2.0 },
      0
    );

    return { globe, element, features };
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function observeResize() {
    if (resizeObserver || typeof ResizeObserver !== "function") return;

    resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const element = entry.target;
        const instance = element.id === "hero-globe"
          ? heroInstance
          : atlasInstance;

        if (!instance) continue;

        const width = Math.floor(entry.contentRect.width);
        const height = Math.floor(entry.contentRect.height);

        if (width > 0 && height > 0) {
          instance.globe.width(width);
          instance.globe.height(height);
        }
      }
    });

    ["hero-globe", "atlas-globe"].forEach(id => {
      const element = document.getElementById(id);
      if (element) resizeObserver.observe(element);
    });
  }

  async function initHero() {
    const element = document.getElementById("hero-globe");
    if (!element || heroInstance) return;

    try {
      const features = await loadFeatures();
      if (!element.isConnected) return;

      heroInstance = createGlobe(element, features, true);
      observeResize();
    } catch (error) {
      console.error("Hero globe:", error);
      element.replaceChildren();

      const message = document.createElement("div");
      message.className = "globe-error";
      message.textContent =
        "The globe could not load. Check the internet connection and reload.";
      element.appendChild(message);
    }
  }

  async function initAtlas() {
    const element = document.getElementById("atlas-globe");
    if (!element || atlasInstance) {
      resizeAtlas();
      return;
    }

    try {
      const features = await loadFeatures();

      if (!element.isConnected) return;

      atlasInstance = createGlobe(element, features, false);
      observeResize();

      setText("atlas-globe-status", "World atlas loaded. Select a country.");
    } catch (error) {
      console.error("Atlas globe:", error);
      element.replaceChildren();

      const message = document.createElement("div");
      message.className = "globe-error";
      message.textContent =
        "The world atlas could not load. Check the connection and reload.";
      element.appendChild(message);

      setText("atlas-globe-status", "World atlas unavailable.");
    }
  }

  function resizeAtlas() {
    if (!atlasInstance) return;

    const element = atlasInstance.element;
    const width = element.clientWidth;
    const height = element.clientHeight;

    if (width > 0 && height > 0) {
      atlasInstance.globe.width(width);
      atlasInstance.globe.height(height);
    }
  }

  function resetAtlas() {
    if (!atlasInstance) return;

    atlasInstance.globe.pointOfView(
      { lat: 20, lng: 10, altitude: 2.0 },
      800
    );

    const controls = atlasInstance.globe.controls();
    controls.autoRotate = true;

    selectedFeature = null;
    setText("atlas-selected-country", "SELECT A COUNTRY");
    setText("atlas-country-code", "—");
    setText(
      "atlas-country-profile",
      "Choose a country on the globe to load its available World Bank indicators."
    );
  }

  window.ArchiveGlobe = Object.freeze({
    initHero,
    initAtlas,
    resizeAtlas,
    resetAtlas,
    selectCountry
  });
})();
