
"use strict";

/* =========================================================
   THE MONETARY ARCHIVE — GLOBE ENGINE
   Version: 2.0
   Globe.gl: 2.46.2
========================================================= */

(() => {
  const CONFIG = {
    libraryUrls: [
      "https://cdn.jsdelivr.net/npm/globe.gl@2.46.2/dist/globe.gl.min.js",
      "https://unpkg.com/globe.gl@2.46.2/dist/globe.gl.min.js"
    ],

    topojsonUrls: [
      "https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js",
      "https://unpkg.com/topojson-client@3/dist/topojson-client.min.js"
    ],

    worldUrl:
      "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json",

    earthTexture:
      "https://unpkg.com/three-globe/example/img/earth-night.jpg",

    backgroundTexture:
      "https://unpkg.com/three-globe/example/img/night-sky.png",

    bumpTexture:
      "https://unpkg.com/three-globe/example/img/earth-topology.png"
  };

  const instances = new Map();

  let libraryPromise = null;
  let topojsonPromise = null;
  let worldPromise = null;

  /* ---------------------------------------------------------
     STATUS
  --------------------------------------------------------- */

  function setStatus(container, message, error = false) {
    if (!container) return;

    let status = container.querySelector(".globe-status");

    if (!status) {
      status = document.createElement("div");
      status.className = "globe-status";

      Object.assign(status.style, {
        position: "absolute",
        inset: "0",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "20px",
        fontFamily: "monospace",
        fontSize: "11px",
        letterSpacing: "2px",
        textTransform: "uppercase",
        color: "#b99a61",
        background: "rgba(8,7,5,.35)",
        zIndex: "2",
        pointerEvents: "none"
      });

      container.appendChild(status);
    }

    status.textContent = message;
    status.style.color = error ? "#d58b72" : "#b99a61";
    status.hidden = !message;
  }

  /* ---------------------------------------------------------
     SCRIPT LOADER
  --------------------------------------------------------- */

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const existing = [...document.scripts].find(
        script => script.src === url
      );

      if (existing && existing.dataset.loaded === "true") {
        resolve();
        return;
      }

      if (existing) {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener(
          "error",
          () => reject(new Error("Script failed: " + url)),
          { once: true }
        );
        return;
      }

      const script = document.createElement("script");

      script.src = url;
      script.async = true;

      script.onload = () => {
        script.dataset.loaded = "true";
        resolve();
      };

      script.onerror = () => {
        script.remove();
        reject(new Error("Script failed: " + url));
      };

      document.head.appendChild(script);
    });
  }

  async function loadFromSources(urls, check, label) {
    if (check()) return;

    let lastError;

    for (const url of urls) {
      try {
        await loadScript(url);

        if (check()) return;

        throw new Error(label + " loaded but unavailable");
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError || new Error(label + " unavailable");
  }

  function ensureGlobeLibrary() {
    if (window.Globe) return Promise.resolve();

    if (!libraryPromise) {
      libraryPromise = loadFromSources(
        CONFIG.libraryUrls,
        () => typeof window.Globe === "function",
        "Globe.gl"
      ).catch(error => {
        libraryPromise = null;
        throw error;
      });
    }

    return libraryPromise;
  }

  function ensureTopojson() {
    if (window.topojson) return Promise.resolve();

    if (!topojsonPromise) {
      topojsonPromise = loadFromSources(
        CONFIG.topojsonUrls,
        () => !!window.topojson,
        "TopoJSON"
      ).catch(error => {
        topojsonPromise = null;
        throw error;
      });
    }

    return topojsonPromise;
  }

  /* ---------------------------------------------------------
     WORLD DATA
  --------------------------------------------------------- */

  async function getWorld() {
    if (worldPromise) return worldPromise;

    worldPromise = (async () => {
      await ensureTopojson();

      const response = await fetch(CONFIG.worldUrl, {
        cache: "force-cache"
      });

      if (!response.ok) {
        throw new Error("World map data unavailable");
      }

      const topology = await response.json();

      const object =
        topology.objects.countries ||
        topology.objects.land;

      if (!object) {
        throw new Error("World map topology is invalid");
      }

      const collection = window.topojson.feature(
        topology,
        object
      );

      return collection.features || [];
    })().catch(error => {
      worldPromise = null;
      throw error;
    });

    return worldPromise;
  }

  /* ---------------------------------------------------------
     CONTAINER
  --------------------------------------------------------- */

  function prepareContainer(container) {
    if (!container) return false;

    if (!container.style.position) {
      container.style.position = "relative";
    }

    container.style.width = "100%";
    container.style.minHeight =
      Math.max(container.clientHeight || 0, 320) + "px";

    container.style.overflow = "hidden";

    return true;
  }

  function getDimensions(container) {
    return {
      width: Math.max(container.clientWidth, 280),
      height: Math.max(container.clientHeight, 320)
    };
  }

  /* ---------------------------------------------------------
     GLOBE CREATION
  --------------------------------------------------------- */

  async function createGlobe(container, options = {}) {
    if (!container) return null;

    if (instances.has(container)) {
      return instances.get(container);
    }

    prepareContainer(container);

    setStatus(container, "LOADING WORLD MAP...");

    await ensureGlobeLibrary();

    const dimensions = getDimensions(container);

    const globe = new window.Globe(container, {
      animateIn: true,
      waitForGlobeReady: true
    });

    globe
      .width(dimensions.width)
      .height(dimensions.height)

      .backgroundColor("rgba(0,0,0,0)")

      .globeImageUrl(CONFIG.earthTexture)
      .bumpImageUrl(CONFIG.bumpTexture)

      .showAtmosphere(true)
      .atmosphereColor("#a88b55")
      .atmosphereAltitude(0.13)

      .showGraticules(true)

      .pointOfView({
        lat: 20,
        lng: 10,
        altitude: 2.4
      });

    if (options.interactive === false) {
      globe
        .enablePointerInteraction(false)
        .showGraticules(false);
    }

    globe.controls().autoRotate = true;
    globe.controls().autoRotateSpeed = 0.25;
    globe.controls().enableZoom = true;

    instances.set(container, globe);

    const resizeObserver = new ResizeObserver(() => {
      const size = getDimensions(container);

      globe
        .width(size.width)
        .height(size.height);
    });

    resizeObserver.observe(container);

    globe.__archiveResizeObserver = resizeObserver;

    return globe;
  }

  /* ---------------------------------------------------------
     COUNTRY POLYGONS
  --------------------------------------------------------- */

  async function addCountries(globe) {
    const countries = await getWorld();

    globe
      .polygonsData(countries)
      .polygonCapColor(() => "rgba(175,145,91,0.12)")
      .polygonSideColor(() => "rgba(175,145,91,0.04)")
      .polygonStrokeColor(() => "rgba(190,158,103,0.42)")
      .polygonAltitude(0.006)
      .polygonLabel(feature => {
        return `
          <div style="
            background:#100e0a;
            border:1px solid #9d8152;
            padding:10px 14px;
            color:#e4d1aa;
            font-family:Georgia,serif;
          ">
            ${feature.properties?.name || "Unknown country"}
          </div>
        `;
      })
      .onPolygonClick(feature => {
        window.dispatchEvent(
          new CustomEvent("archive:country-selected", {
            detail: {
              name: feature.properties?.name || "Unknown",
              id: feature.id
            }
          })
        );
      });

    return countries;
  }

  /* ---------------------------------------------------------
     INITIALIZE HERO GLOBE
  --------------------------------------------------------- */

  async function initHero() {
    const container = document.getElementById("hero-globe");

    if (!container) return;

    try {
      const globe = await createGlobe(container, {
        interactive: true
      });

      await addCountries(globe);

      globe.pointOfView({
        lat: 25,
        lng: 15,
        altitude: 2.3
      }, 1000);

      setStatus(container, "");

      console.info("[Archive Globe] Hero globe ready");
    } catch (error) {
      console.error("[Archive Globe] Hero:", error);

      setStatus(
        container,
        "GLOBE COULD NOT LOAD — CHECK CONNECTION",
        true
      );
    }
  }

  /* ---------------------------------------------------------
     INITIALIZE ATLAS GLOBE
  --------------------------------------------------------- */

  async function initAtlas() {
    const container = document.getElementById("atlas-globe");

    if (!container) return;

    try {
      const globe = await createGlobe(container, {
        interactive: true
      });

      await addCountries(globe);

      globe.pointOfView({
        lat: 20,
        lng: 0,
        altitude: 2.1
      }, 1000);

      setStatus(container, "");

      console.info("[Archive Globe] Atlas globe ready");
    } catch (error) {
      console.error("[Archive Globe] Atlas:", error);

      setStatus(
        container,
        "GLOBE COULD NOT LOAD — CHECK CONNECTION",
        true
      );
    }
  }

  /* ---------------------------------------------------------
     PAGE VISIBILITY
  --------------------------------------------------------- */

  function refreshVisibleGlobes() {
    for (const [container, globe] of instances.entries()) {
      if (!container.isConnected) continue;

      const rect = container.getBoundingClientRect();

      if (rect.width > 0 && rect.height > 0) {
        const size = getDimensions(container);

        globe
          .width(size.width)
          .height(size.height);
      }
    }
  }

  /* ---------------------------------------------------------
     PUBLIC API
  --------------------------------------------------------- */

  window.ArchiveGlobe = {
    initHero,
    initAtlas,
    refresh: refreshVisibleGlobes,

    getInstance(id) {
      const container = document.getElementById(id);
      return instances.get(container) || null;
    }
  };

  /* ---------------------------------------------------------
     START
  --------------------------------------------------------- */

  function start() {
    initHero();
    initAtlas();

    window.addEventListener(
      "resize",
      refreshVisibleGlobes
    );

    document.addEventListener(
      "visibilitychange",
      () => {
        if (!document.hidden) {
          refreshVisibleGlobes();
        }
      }
    );

    document.addEventListener("click", event => {
      const nav = event.target.closest("[data-page]");

      if (nav) {
        setTimeout(refreshVisibleGlobes, 150);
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
