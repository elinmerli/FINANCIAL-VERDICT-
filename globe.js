
"use strict";

(() => {
  const GLOBE_URLS = [
    "https://cdn.jsdelivr.net/npm/globe.gl@2.41.12/dist/globe.gl.min.js",
    "https://unpkg.com/globe.gl@2.41.12/dist/globe.gl.min.js"
  ];

  const WORLD_URLS = [
    "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json",
    "https://unpkg.com/world-atlas@2/countries-110m.json"
  ];

  const GOLD = "#c9a45d";

  let heroInstance = null;
  let atlasInstance = null;
  let worldFeatures = null;
  let loadingLibrary = null;
  let loadingWorld = null;

  const resizeObservers = new WeakMap();

  function showMessage(container, message) {
    if (!container) return;

    let status = container.querySelector(".globe-status");

    if (!status) {
      status = document.createElement("div");
      status.className = "globe-status";
      Object.assign(status.style, {
        position: "absolute",
        inset: "auto 12px 12px 12px",
        zIndex: "5",
        padding: "8px 12px",
        color: "#d7bd86",
        background: "rgba(8,7,5,.82)",
        border: "1px solid rgba(201,164,93,.35)",
        font: "12px Inter, sans-serif",
        textAlign: "center",
        pointerEvents: "none"
      });
      container.appendChild(status);
    }

    status.textContent = message;
  }

  async function loadScript(url) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(
        `script[data-archive-globe="${url}"]`
      );

      if (existing) {
        if (typeof window.Globe === "function") {
          resolve();
          return;
        }

        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", reject, { once: true });
        return;
      }

      const script = document.createElement("script");
      script.src = url;
      script.async = true;
      script.dataset.archiveGlobe = url;

      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Globe library failed"));

      document.head.appendChild(script);
    });
  }

  async function ensureLibrary() {
    if (typeof window.Globe === "function") return;

    if (loadingLibrary) return loadingLibrary;

    loadingLibrary = (async () => {
      let lastError;

      for (const url of GLOBE_URLS) {
        try {
          await loadScript(url);

          if (typeof window.Globe === "function") return;
        } catch (error) {
          lastError = error;
        }
      }

      throw lastError || new Error("Globe library unavailable");
    })();

    try {
      await loadingLibrary;
    } finally {
      loadingLibrary = null;
    }
  }

  async function fetchJSON(url) {
    const response = await fetch(url, { cache: "force-cache" });

    if (!response.ok) {
      throw new Error(`World map request failed: ${response.status}`);
    }

    return response.json();
  }

  async function loadWorld() {
    if (worldFeatures) return worldFeatures;
    if (loadingWorld) return loadingWorld;

    loadingWorld = (async () => {
      let topology = null;
      let lastError = null;

      for (const url of WORLD_URLS) {
        try {
          topology = await fetchJSON(url);
          break;
        } catch (error) {
          lastError = error;
        }
      }

      if (!topology) throw lastError || new Error("World map unavailable");

      if (!window.topojson || typeof window.topojson.feature !== "function") {
        throw new Error("TopoJSON library unavailable");
      }

      const object =
        topology.objects && (
          topology.objects.countries ||
          topology.objects.land
        );

      if (!object) throw new Error("World map has no country data");

      const collection = window.topojson.feature(topology, object);

      worldFeatures = collection.features || [];
      return worldFeatures;
    })();

    try {
      return await loadingWorld;
    } finally {
      loadingWorld = null;
    }
  }

  function observeSize(container, instance) {
    if (!container || !instance) return;

    const resize = () => {
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);

      if (typeof instance.width === "function") instance.width(width);
      if (typeof instance.height === "function") instance.height(height);
    };

    if (resizeObservers.has(container)) {
      resizeObservers.get(container).disconnect();
    }

    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(resize);
      observer.observe(container);
      resizeObservers.set(container, observer);
    } else {
      window.addEventListener("resize", resize);
    }

    resize();
  }

  function createGlobe(container, interactive) {
    const width = Math.max(1, container.clientWidth || 600);
    const height = Math.max(1, container.clientHeight || 420);

    container.style.position = "relative";

    const instance = window.Globe()(container)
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
      .atmosphereColor("#a77a3b")
      .atmosphereAltitude(0.16)
      .showGraticules(true)
      .graticuleColor("rgba(190,150,80,0.22)")
      .showGlobe(true)
      .enablePointerInteraction(interactive)
      .pointOfView({ lat: 22, lng: 15, altitude: 2.35 });

    if (instance.controls) {
      const controls = instance.controls();
      controls.autoRotate = !interactive;
      controls.autoRotateSpeed = 0.32;
      controls.enableZoom = true;
      controls.enablePan = false;
    }

    observeSize(container, instance);

    return instance;
  }

  async function initHero() {
    const container = document.getElementById("hero-globe");
    if (!container || heroInstance) return;

    try {
      showMessage(container, "Loading global atlas…");
      await ensureLibrary();

      heroInstance = createGlobe(container, false);

      const status = container.querySelector(".globe-status");
      if (status) status.remove();

      if (heroInstance.controls) {
        heroInstance.controls().autoRotate = true;
      }
    } catch (error) {
      console.error("Hero globe:", error);
      showMessage(container, "The globe could not load. Check your connection.");
    }
  }

  async function initAtlas() {
    const container = document.getElementById("atlas-globe");
    if (!container) return;

    if (atlasInstance) {
      observeSize(container, atlasInstance);
      return;
    }

    try {
      showMessage(container, "Loading countries and borders…");

      await ensureLibrary();
      const countries = await loadWorld();

      atlasInstance = createGlobe(container, true);

      atlasInstance
        .polygonsData(countries)
        .polygonCapColor(() => "rgba(184,139,65,0.12)")
        .polygonSideColor(() => "rgba(0,0,0,0.12)")
        .polygonStrokeColor(() => "rgba(214,176,105,0.65)")
        .polygonAltitude(0.008)
        .polygonLabel(feature => {
          const name =
            feature.properties &&
            (feature.properties.name || feature.properties.NAME);

          return `<div style="background:#100e09;color:#e5c98d;padding:8px 12px;border:1px solid #a9874e;font-family:serif">${escapeHTML(name || "Country")}</div>`;
        })
        .onPolygonClick(feature => {
          const name =
            feature.properties &&
            (feature.properties.name || feature.properties.NAME);

          window.dispatchEvent(new CustomEvent("archive:country-selected", {
            detail: {
              name: name || "Unknown",
              feature
            }
          }));
        });

      if (atlasInstance.controls) {
        const controls = atlasInstance.controls();
        controls.autoRotate = false;
        controls.enableZoom = true;
      }

      const status = container.querySelector(".globe-status");
      if (status) status.remove();

    } catch (error) {
      console.error("Atlas globe:", error);
      showMessage(
        container,
        "Atlas unavailable. Check your internet connection and reload the page."
      );
    }
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function resize() {
    if (heroInstance) {
      const hero = document.getElementById("hero-globe");
      if (hero) observeSize(hero, heroInstance);
    }

    if (atlasInstance) {
      const atlas = document.getElementById("atlas-globe");
      if (atlas) observeSize(atlas, atlasInstance);
    }
  }

  window.ArchiveGlobe = Object.freeze({
    initHero,
    initAtlas,
    resize
  });

  document.addEventListener("DOMContentLoaded", () => {
    initHero();

    window.addEventListener("archive:open-atlas", () => {
      requestAnimationFrame(initAtlas);
    });

    window.addEventListener("resize", resize);
  });
})();
