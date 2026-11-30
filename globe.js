
"use strict";

/* =========================================================
   THE MONETARY ARCHIVE — GOLDEN GLOBE
========================================================= */

(() => {
  const CONFIG = {
    library:
      "https://cdn.jsdelivr.net/npm/globe.gl@2.46.2/dist/globe.gl.min.js",

    topojson:
      "https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js",

    world:
      "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json",

    earth:
      "https://unpkg.com/three-globe/example/img/earth-dark.jpg",

    bump:
      "https://unpkg.com/three-globe/example/img/earth-topology.png"
  };

  const instances = new Map();
  let worldPromise = null;
  let countryCodesPromise = null;

  /* -------------------- LOADING -------------------- */

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = url;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Cannot load " + url));
      document.head.appendChild(script);
    });
  }

  async function ensureLibrary() {
    if (typeof window.Globe === "function") return;

    try {
      await loadScript(CONFIG.library);
    } catch {
      await loadScript(
        "https://unpkg.com/globe.gl@2.46.2/dist/globe.gl.min.js"
      );
    }

    if (typeof window.Globe !== "function") {
      throw new Error("Globe.gl constructor unavailable");
    }
  }

  async function ensureTopojson() {
    if (window.topojson) return;

    try {
      await loadScript(CONFIG.topojson);
    } catch {
      await loadScript(
        "https://unpkg.com/topojson-client@3/dist/topojson-client.min.js"
      );
    }

    if (!window.topojson) {
      throw new Error("TopoJSON unavailable");
    }
  }

  /* -------------------- STATUS -------------------- */

  function setStatus(container, message, error = false) {
    let element = container.querySelector(".globe-status");

    if (!element) {
      element = document.createElement("div");
      element.className = "globe-status";

      Object.assign(element.style, {
        position: "absolute",
        inset: "0",
        zIndex: "10",
        display: "none",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "20px",
        pointerEvents: "none",
        fontFamily: "monospace",
        fontSize: "11px",
        letterSpacing: "2px",
        background: "rgba(8,7,5,.65)"
      });

      container.appendChild(element);
    }

    element.textContent = message;
    element.style.display = message ? "flex" : "none";
    element.style.color = error ? "#d58b72" : "#c5a36a";
  }

  /* -------------------- WORLD DATA -------------------- */

  async function getWorld() {
    if (worldPromise) return worldPromise;

    worldPromise = (async () => {
      await ensureTopojson();

      const response = await fetch(CONFIG.world);

      if (!response.ok) {
        throw new Error("World map HTTP " + response.status);
      }

      const topology = await response.json();

      return window.topojson.feature(
        topology,
        topology.objects.countries
      ).features;
    })().catch(error => {
      worldPromise = null;
      throw error;
    });

    return worldPromise;
  }

  /* -------------------- WORLD BANK COUNTRY CODES -------------------- */

  function normalizeName(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  async function getCountryCodes() {
    if (countryCodesPromise) return countryCodesPromise;

    countryCodesPromise = (async () => {
      const response = await fetch(
        "https://api.worldbank.org/v2/country?format=json&per_page=400"
      );

      if (!response.ok) {
        throw new Error("World Bank country list unavailable");
      }

      const json = await response.json();
      const countries = json[1] || [];

      const map = new Map();

      countries.forEach(country => {
        if (!country.id || !country.name) return;

        map.set(normalizeName(country.name), {
          iso3: country.id,
          iso2: country.iso2Code
        });
      });

      // Common differences between map and World Bank names.
      const aliases = {
        "united states of america": "united states",
        "russian federation": "russia",
        "iran": "iran islamic rep",
        "south korea": "korea rep",
        "north korea": "korea dem peoples rep",
        "venezuela": "venezuela rb",
        "syria": "syrian arab republic",
        "bolivia": "bolivia plurinational state of",
        "tanzania": "tanzania united republic of",
        "moldova": "moldova",
        "brunei": "brunei darussalam",
        "laos": "lao pdr",
        "vietnam": "viet nam",
        "egypt": "egypt arab rep",
        "slovakia": "slovak republic",
        "turkey": "turkiye",
        "czechia": "czechia"
      };

      Object.entries(aliases).forEach(([mapName, bankName]) => {
        const code = map.get(normalizeName(bankName));
        if (code) map.set(normalizeName(mapName), code);
      });

      return map;
    })().catch(error => {
      countryCodesPromise = null;
      throw error;
    });

    return countryCodesPromise;
  }

  /* -------------------- COUNTRY SELECTION -------------------- */

  async function selectCountry(country) {
    const name = country.properties?.name || "Unknown";
    const numericId = country.id;

    // Always notify the rest of the website.
    window.dispatchEvent(
      new CustomEvent("archive:country-selected", {
        detail: {
          name,
          id: numericId
        }
      })
    );

    const selector = document.getElementById("indicator-country");

    if (!selector) {
      console.warn("[Archive Globe] #indicator-country not found");
      return;
    }

    try {
      const codes = await getCountryCodes();
      const code = codes.get(normalizeName(name));

      if (!code) {
        console.warn("[Archive Globe] Country code not found:", name);
        setStatusForSelection(
          "Country selected: " + name + ". Data code unavailable."
        );
        return;
      }

      let option = [...selector.options].find(item => {
        const value = item.value.toUpperCase();

        return value === code.iso3 ||
          value === code.iso2;
      });

      if (!option) {
        option = document.createElement("option");
        option.value = code.iso3;
        option.textContent = name;
        selector.appendChild(option);
      }

      selector.value = option.value;

      selector.dispatchEvent(
        new Event("change", { bubbles: true })
      );

      console.info(
        "[Archive Globe] Selected country:",
        name,
        code.iso3
      );

    } catch (error) {
      console.error("[Archive Globe] Country selection:", error);
      setStatusForSelection("Could not load country data.");
    }
  }

  function setStatusForSelection(message) {
    const note = document.getElementById("indicator-source");

    if (note) note.textContent = message;
  }

  /* -------------------- CREATE GLOBE -------------------- */

  async function createGlobe(container, isHero = false) {
    if (!container) return null;

    if (instances.has(container)) {
      return instances.get(container);
    }

    container.style.position = "relative";
    container.style.width = "100%";

    if (isHero) {
      container.style.height = "430px";
      container.style.minHeight = "430px";
    } else {
      container.style.minHeight = "380px";
    }

    setStatus(container, "PREPARING THE MONETARY ARCHIVE...");

    await ensureLibrary();

    const width = Math.max(container.clientWidth, 280);
    const height = Math.max(container.clientHeight, 320);

    const globe = new window.Globe(container, {
      animateIn: true,
      waitForGlobeReady: false,
      rendererConfig: {
        alpha: true,
        antialias: true
      }
    });

    globe
      .width(width)
      .height(height)
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl(CONFIG.earth)
      .bumpImageUrl(CONFIG.bump)
      .showGlobe(true)
      .showAtmosphere(true)
      .atmosphereColor("#b28a4c")
      .atmosphereAltitude(0.16)
      .showGraticules(true)
      .pointOfView({
        lat: 20,
        lng: 10,
        altitude: 2.25
      });

    // Gold grid and metallic country styling.
    globe
      .graticuleColor(() => "rgba(190,153,91,0.24)");

    const controls = globe.controls();

    if (controls) {
      controls.enableZoom = true;
      controls.enableRotate = true;
      controls.autoRotate = true;
      controls.autoRotateSpeed = 0.22;
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
    }

    instances.set(container, globe);

    const resize = () => {
      if (!container.isConnected) return;

      globe
        .width(Math.max(container.clientWidth, 280))
        .height(Math.max(container.clientHeight, 320));
    };

    if (window.ResizeObserver) {
      const observer = new ResizeObserver(resize);
      observer.observe(container);
      globe.__archiveResizeObserver = observer;
    }

    setStatus(container, "");

    return globe;
  }

  /* -------------------- GOLDEN COUNTRIES -------------------- */

  async function addCountries(globe) {
    const countries = await getWorld();

    globe
      .polygonsData(countries)
      .polygonAltitude(0.008)
      .polygonCapColor(() => "rgba(190,151,83,0.13)")
      .polygonSideColor(() => "rgba(130,94,43,0.10)")
      .polygonStrokeColor(() => "rgba(211,174,108,0.75)")
      .polygonLabel(country => {
        const name = country.properties?.name || "Unknown";

        return `
          <div style="
            background:#100e0a;
            border:1px solid #b3945c;
            padding:11px 15px;
            color:#e2c995;
            font-family:Georgia,serif;
            font-size:14px;
            letter-spacing:.5px;
          ">
            ${name}
            <div style="
              color:#a68b5c;
              font-family:monospace;
              font-size:9px;
              margin-top:5px;
              letter-spacing:1px;
            ">
              CLICK TO VIEW ECONOMIC DATA
            </div>
          </div>
        `;
      })
      .onPolygonClick(country => {
        selectCountry(country);
      });

    console.info("[Archive Globe] Gold country borders loaded");
  }

  /* -------------------- INITIALIZATION -------------------- */

  async function initialize(id, view, isHero = false) {
    const container = document.getElementById(id);
    if (!container) return;

    try {
      const globe = await createGlobe(container, isHero);

      globe.pointOfView(view, 1000);

      // Planet remains visible even if borders fail.
      addCountries(globe).catch(error => {
        console.error("[Archive Globe] Borders:", error);
        setStatus(container, "PLANET LOADED — MAP DETAILS UNAVAILABLE", true);

        setTimeout(() => setStatus(container, ""), 3500);
      });

      console.info("[Archive Globe] Ready:", id);

    } catch (error) {
      console.error("[Archive Globe]", id, error);
      setStatus(
        container,
        "GLOBE ERROR: " + error.message,
        true
      );
    }
  }

  function initHero() {
    return initialize(
      "hero-globe",
      { lat: 25, lng: 15, altitude: 2.15 },
      true
    );
  }

  function initAtlas() {
    return initialize(
      "atlas-globe",
      { lat: 20, lng: 0, altitude: 2.1 },
      false
    );
  }

  /* -------------------- REFRESH -------------------- */

  function refresh() {
    for (const [container, globe] of instances) {
      if (!container.isConnected) continue;

      const rect = container.getBoundingClientRect();

      if (rect.width <= 0 || rect.height <= 0) continue;

      globe
        .width(Math.max(container.clientWidth, 280))
        .height(Math.max(container.clientHeight, 320));
    }
  }

  /* -------------------- PUBLIC API -------------------- */

  window.ArchiveGlobe = {
    initHero,
    initAtlas,
    refresh,

    getInstance(id) {
      return instances.get(document.getElementById(id)) || null;
    }
  };

  /* -------------------- START -------------------- */

  function start() {
    initHero();
    initAtlas();

    window.addEventListener("resize", refresh);

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) refresh();
    });

    document.addEventListener("click", event => {
      if (event.target.closest("[data-page]")) {
        setTimeout(refresh, 250);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
