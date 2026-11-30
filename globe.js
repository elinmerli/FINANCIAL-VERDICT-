
"use strict";

/* =========================================================
   THE MONETARY ARCHIVE
   GLOBE ENGINE — FIXED VERSION
   Globe.gl 2.46.2
========================================================= */

(() => {
  const CONFIG = {
    library: [
      "https://cdn.jsdelivr.net/npm/globe.gl@2.46.2/dist/globe.gl.min.js",
      "https://unpkg.com/globe.gl@2.46.2/dist/globe.gl.min.js"
    ],

    topojson: [
      "https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js",
      "https://unpkg.com/topojson-client@3/dist/topojson-client.min.js"
    ],

    world:
      "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json",

    earth:
      "https://unpkg.com/three-globe/example/img/earth-night.jpg",

    bump:
      "https://unpkg.com/three-globe/example/img/earth-topology.png"
  };

  const instances = new Map();
  const initialization = new Map();

  let libraryLoading = null;
  let topojsonLoading = null;
  let worldLoading = null;

  /* =========================================================
     STATUS MESSAGE
  ========================================================= */

  function status(container, message, isError = false) {
    if (!container) return;

    let element = container.querySelector(".globe-status");

    if (!element) {
      element = document.createElement("div");
      element.className = "globe-status";

      Object.assign(element.style, {
        position: "absolute",
        inset: "0",
        zIndex: "20",
        display: "none",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
        textAlign: "center",
        pointerEvents: "none",
        background: "rgba(8,7,5,.55)",
        color: "#b99a61",
        fontFamily: "monospace",
        fontSize: "11px",
        letterSpacing: "2px",
        textTransform: "uppercase"
      });

      container.appendChild(element);
    }

    element.textContent = message;
    element.style.display = message ? "flex" : "none";
    element.style.color = isError ? "#d58b72" : "#b99a61";
  }

  /* =========================================================
     SCRIPT LOADER
  ========================================================= */

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const existing = [...document.scripts].find(
        script => script.src === url
      );

      if (existing) {
        if (existing.dataset.archiveLoaded === "true") {
          resolve();
          return;
        }

        if (existing.dataset.archiveLoading === "true") {
          existing.addEventListener("load", resolve, { once: true });
          existing.addEventListener(
            "error",
            () => reject(new Error("Cannot load " + url)),
            { once: true }
          );
          return;
        }
      }

      const script = existing || document.createElement("script");

      script.src = url;
      script.async = true;
      script.dataset.archiveLoading = "true";

      script.onload = () => {
        script.dataset.archiveLoaded = "true";
        script.dataset.archiveLoading = "false";
        resolve();
      };

      script.onerror = () => {
        script.remove();
        reject(new Error("Cannot load script: " + url));
      };

      if (!existing) {
        document.head.appendChild(script);
      }
    });
  }

  async function loadAny(urls, check, name) {
    if (check()) return;

    let lastError;

    for (const url of urls) {
      try {
        await loadScript(url);

        if (check()) return;

        throw new Error(name + " did not initialize");
      } catch (error) {
        lastError = error;
        console.warn("[Archive Globe]", error.message);
      }
    }

    throw lastError || new Error(name + " unavailable");
  }

  function ensureLibrary() {
    if (typeof window.Globe === "function") {
      return Promise.resolve();
    }

    if (!libraryLoading) {
      libraryLoading = loadAny(
        CONFIG.library,
        () => typeof window.Globe === "function",
        "Globe.gl"
      ).catch(error => {
        libraryLoading = null;
        throw error;
      });
    }

    return libraryLoading;
  }

  function ensureTopojson() {
    if (window.topojson) {
      return Promise.resolve();
    }

    if (!topojsonLoading) {
      topojsonLoading = loadAny(
        CONFIG.topojson,
        () => !!window.topojson,
        "TopoJSON"
      ).catch(error => {
        topojsonLoading = null;
        throw error;
      });
    }

    return topojsonLoading;
  }

  /* =========================================================
     COUNTRY DATA
  ========================================================= */

  async function getCountries() {
    if (worldLoading) return worldLoading;

    worldLoading = (async () => {
      await ensureTopojson();

      const response = await fetch(CONFIG.world, {
        cache: "force-cache"
      });

      if (!response.ok) {
        throw new Error(
          "Country data request failed: HTTP " + response.status
        );
      }

      const topology = await response.json();

      if (!topology.objects || !topology.objects.countries) {
        throw new Error("Countries object missing in world data");
      }

      const result = window.topojson.feature(
        topology,
        topology.objects.countries
      );

      if (!result.features || !result.features.length) {
        throw new Error("Country list is empty");
      }

      return result.features;
    })().catch(error => {
      worldLoading = null;
      throw error;
    });

    return worldLoading;
  }

  /* =========================================================
     CONTAINER
  ========================================================= */

  function prepare(container) {
    if (!container) return;

    const computed = window.getComputedStyle(container);

    if (computed.position === "static") {
      container.style.position = "relative";
    }

    if (container.clientHeight < 250) {
      container.style.minHeight = "320px";
    }

    container.style.width = "100%";
    container.style.overflow = "hidden";
  }

  function dimensions(container) {
    return {
      width: Math.max(container.clientWidth, 280),
      height: Math.max(container.clientHeight, 320)
    };
  }

  /* =========================================================
     CREATE PLANET
  ========================================================= */

  async function create(container) {
    if (!container) {
      throw new Error("Globe container not found");
    }

    if (instances.has(container)) {
      return instances.get(container);
    }

    prepare(container);
    status(container, "LOADING PLANET...");

    await ensureLibrary();

    if (typeof window.Globe !== "function") {
      throw new Error("Globe constructor is unavailable");
    }

    const size = dimensions(container);

    // Official Globe.gl initialization API:
    // new Globe(DOMElement, configOptions)

    const globe = new window.Globe(container, {
      animateIn: true,
      waitForGlobeReady: false,
      rendererConfig: {
        alpha: true,
        antialias: true
      }
    });

    globe
      .width(size.width)
      .height(size.height)
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl(CONFIG.earth)
      .bumpImageUrl(CONFIG.bump)
      .showGlobe(true)
      .showAtmosphere(true)
      .atmosphereColor("#a88b55")
      .atmosphereAltitude(0.13)
      .showGraticules(true)
      .pointOfView({
        lat: 20,
        lng: 10,
        altitude: 2.35
      });

    // Mouse controls and rotation

    const controls = globe.controls();

    if (controls) {
      controls.enableZoom = true;
      controls.enableRotate = true;
      controls.autoRotate = true;
      controls.autoRotateSpeed = 0.25;
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
    }

    instances.set(container, globe);

    // Resize support

    function resize() {
      if (!container.isConnected) return;

      const newSize = dimensions(container);

      globe
        .width(newSize.width)
        .height(newSize.height);
    }

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(resize);
      observer.observe(container);
      globe.__archiveResizeObserver = observer;
    } else {
      window.addEventListener("resize", resize);
    }

    // Planet is created independently of country data.

    status(container, "");

    console.info("[Archive Globe] Planet created:", container.id);

    return globe;
  }

  /* =========================================================
     ADD COUNTRY BORDERS
  ========================================================= */

  async function addCountries(globe) {
    const countries = await getCountries();

    globe
      .polygonsData(countries)
      .polygonAltitude(0.006)
      .polygonCapColor(() => "rgba(175,145,91,0.12)")
      .polygonSideColor(() => "rgba(175,145,91,0.04)")
      .polygonStrokeColor(() => "rgba(190,158,103,0.45)")
      .polygonLabel(country => {
        const name =
          country.properties?.name || "Unknown country";

        return `
          <div style="
            background:#100e0a;
            border:1px solid #9d8152;
            padding:10px 14px;
            color:#e4d1aa;
            font-family:Georgia,serif;
          ">
            ${name}
          </div>
        `;
      })
      .onPolygonClick(country => {
        window.dispatchEvent(
          new CustomEvent("archive:country-selected", {
            detail: {
              name: country.properties?.name || "Unknown",
              id: country.id
            }
          })
        );
      });

    console.info(
      "[Archive Globe] Country borders loaded:",
      countries.length
    );
  }

  /* =========================================================
     INITIALIZE ONE GLOBE
  ========================================================= */

  async function initialize(id, view) {
    if (initialization.has(id)) {
      return initialization.get(id);
    }

    const task = (async () => {
      const container = document.getElementById(id);

      if (!container) {
        console.warn("[Archive Globe] Missing container:", id);
        return null;
      }

      try {
        const globe = await create(container);

        globe.pointOfView(view, 1000);

        // Country borders are optional.
        // Their failure must not destroy the planet.

        addCountries(globe).catch(error => {
          console.error(
            "[Archive Globe] Country borders failed:",
            error
          );

          status(
            container,
            "PLANET LOADED — COUNTRY BORDERS UNAVAILABLE",
            true
          );

          window.setTimeout(() => {
            status(container, "");
          }, 3500);
        });

        return globe;

      } catch (error) {
        console.error(
          "[Archive Globe] Initialization failed:",
          id,
          error
        );

        status(
          container,
          "GLOBE ERROR: " + (error.message || "UNKNOWN ERROR"),
          true
        );

        return null;
      }
    })();

    initialization.set(id, task);

    return task;
  }

  /* =========================================================
     HERO GLOBE
  ========================================================= */

  function initHero() {
    return initialize("hero-globe", {
      lat: 25,
      lng: 15,
      altitude: 2.3
    });
  }

  /* =========================================================
     ATLAS GLOBE
  ========================================================= */

  function initAtlas() {
    return initialize("atlas-globe", {
      lat: 20,
      lng: 0,
      altitude: 2.1
    });
  }

  /* =========================================================
     RESIZE
  ========================================================= */

  function refresh() {
    for (const [container, globe] of instances.entries()) {
      if (!container.isConnected) continue;

      const rect = container.getBoundingClientRect();

      if (rect.width <= 0 || rect.height <= 0) continue;

      const size = dimensions(container);

      globe
        .width(size.width)
        .height(size.height);
    }
  }

  /* =========================================================
     PUBLIC API
  ========================================================= */

  window.ArchiveGlobe = {
    initHero,
    initAtlas,
    refresh,

    getInstance(id) {
      const container = document.getElementById(id);
      return instances.get(container) || null;
    }
  };

  /* =========================================================
     START
  ========================================================= */

  function start() {
    initHero();
    initAtlas();

    window.addEventListener("resize", refresh);

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        refresh();
      }
    });

    document.addEventListener("click", event => {
      if (event.target.closest("[data-page]")) {
        window.setTimeout(refresh, 250);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, {
      once: true
    });
  } else {
    start();
  }

})();
