"use strict";

(() => {
  const GLOBE_URLS = [
    "https://cdn.jsdelivr.net/npm/globe.gl@2.41.12/dist/globe.gl.min.js",
    "https://unpkg.com/globe.gl@2.41.12/dist/globe.gl.min.js"
  ];

  const TOPOJSON_URLS = [
    "https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js",
    "https://unpkg.com/topojson-client@3/dist/topojson-client.min.js"
  ];

  const WORLD_URL =
    "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

  const EARTH_IMAGE =
    "https://unpkg.com/three-globe/example/img/earth-night.jpg";

  const BUMP_IMAGE =
    "https://unpkg.com/three-globe/example/img/earth-topology.png";

  let heroInstance = null;
  let atlasInstance = null;
  let worldPromise = null;
  let libraryPromise = null;
  let topoPromise = null;

  function status(container, message) {
    if (!container) return;

    let element = container.querySelector(".archive-globe-status");

    if (!element) {
      element = document.createElement("div");
      element.className = "archive-globe-status";
      element.style.cssText = [
        "position:absolute",
        "z-index:20",
        "left:12px",
        "bottom:12px",
        "padding:7px 10px",
        "background:rgba(8,7,5,.82)",
        "border:1px solid rgba(190,157,94,.35)",
        "color:#c6a76a",
        "font:10px/1.5 Inter,Arial,sans-serif",
        "letter-spacing:1px",
        "pointer-events:none"
      ].join(";");

      container.appendChild(element);
    }

    element.textContent = message;
  }

  function loadExternalScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");

      script.src = url;
      script.async = true;

      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        reject(new Error(`Не загрузился скрипт: ${url}`));
      };

      document.head.appendChild(script);
    });
  }

  async function ensureLibrary() {
    if (typeof window.Globe === "function") return;

    if (!libraryPromise) {
      libraryPromise = (async () => {
        let lastError;

        for (const url of GLOBE_URLS) {
          try {
            await loadExternalScript(url);

            if (typeof window.Globe === "function") {
              return;
            }
          } catch (error) {
            lastError = error;
          }
        }

        throw lastError || new Error("Globe.gl недоступен.");
      })();
    }

    await libraryPromise;
  }

  async function ensureTopoJson() {
    if (window.topojson?.feature) return;

    if (!topoPromise) {
      topoPromise = (async () => {
        let lastError;

        for (const url of TOPOJSON_URLS) {
          try {
            await loadExternalScript(url);

            if (window.topojson?.feature) return;
          } catch (error) {
            lastError = error;
          }
        }

        throw lastError || new Error("TopoJSON недоступен.");
      })();
    }

    await topoPromise;
  }

  async function getCountries() {
    if (!worldPromise) {
      worldPromise = (async () => {
        await ensureTopoJson();

        const response = await fetch(WORLD_URL);

        if (!response.ok) {
          throw new Error(`Ошибка карты: ${response.status}`);
        }

        const topology = await response.json();

        return window.topojson.feature(
          topology,
          topology.objects.countries
        ).features;
      })();
    }

    return worldPromise;
  }

  function setContainerSize(container, minimumHeight) {
    container.style.position = "relative";
    container.style.width = "100%";

    if (container.clientHeight < 100) {
      container.style.height = `${minimumHeight}px`;
      container.style.minHeight = `${minimumHeight}px`;
    }

    return {
      width: Math.max(container.clientWidth, 280),
      height: Math.max(container.clientHeight, minimumHeight)
    };
  }

  function createGlobe(container, autoRotate, minimumHeight) {
    const size = setContainerSize(container, minimumHeight);

    const globe = new window.Globe(container, {
      animateIn: true,
      waitForGlobeReady: true
    });

    globe
      .width(size.width)
      .height(size.height)
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl(EARTH_IMAGE)
      .bumpImageUrl(BUMP_IMAGE)
      .showAtmosphere(true)
      .atmosphereColor("#b89a62")
      .atmosphereAltitude(0.16)
      .showGraticules(true)
      .showPoints(true)
      .pointsData([
        { lat: 40.7128, lng: -74.0060, name: "NEW YORK" },
        { lat: 51.5072, lng: -0.1276, name: "LONDON" },
        { lat: 48.8566, lng: 2.3522, name: "PARIS" },
        { lat: 52.2297, lng: 21.0122, name: "WARSAW" },
        { lat: 25.2048, lng: 55.2708, name: "DUBAI" },
        { lat: 35.6762, lng: 139.6503, name: "TOKYO" },
        { lat: -23.5505, lng: -46.6333, name: "SAO PAULO" },
        { lat: 1.3521, lng: 103.8198, name: "SINGAPORE" }
      ])
      .pointLat(point => point.lat)
      .pointLng(point => point.lng)
      .pointColor(() => "#e0bd7d")
      .pointAltitude(0.018)
      .pointRadius(0.32)
      .pointLabel(point => point.name);

    const controls = globe.controls();

    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.35;
    controls.minDistance = 130;
    controls.maxDistance = 450;

    globe.pointOfView(
      { lat: 22, lng: 15, altitude: 2.1 },
      0
    );

    return globe;
  }

  function observeSize(container, globe, minimumHeight) {
    const resize = () => {
      if (!container.isConnected) return;

      const width = Math.max(container.clientWidth, 280);
      const height = Math.max(
        container.clientHeight,
        minimumHeight
      );

      globe.width(width);
      globe.height(height);
    };

    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(resize);
      observer.observe(container);
    } else {
      window.addEventListener("resize", resize);
    }

    setTimeout(resize, 100);
    setTimeout(resize, 500);
  }

  async function initHero() {
    const container = document.getElementById("hero-globe");

    if (!container) {
      console.error("В HTML не найден #hero-globe.");
      return null;
    }

    if (heroInstance) return heroInstance;

    status(container, "LOADING GLOBAL ATLAS");

    try {
      await ensureLibrary();

      heroInstance = createGlobe(container, true, 320);

      observeSize(container, heroInstance, 320);

      status(container, "GLOBAL FINANCIAL NETWORK");

      return heroInstance;
    } catch (error) {
      console.error("Hero globe initialization failed:", error);
      status(container, "GLOBE COULD NOT LOAD — CHECK CONNECTION");
      return null;
    }
  }

  async function initAtlas() {
    const container = document.getElementById("atlas-globe");

    if (!container) {
      console.error("В HTML не найден #atlas-globe.");
      return null;
    }

    if (atlasInstance) {
      setTimeout(() => {
        atlasInstance.width(Math.max(container.clientWidth, 280));
        atlasInstance.height(Math.max(container.clientHeight, 520));
      }, 100);

      return atlasInstance;
    }

    status(container, "LOADING WORLD MAP");

    try {
      const [ignored, countries] = await Promise.all([
        ensureLibrary(),
        getCountries()
      ]);

      setContainerSize(container, 520);

      atlasInstance = createGlobe(container, false, 520);

      atlasInstance
        .polygonsData(countries)
        .polygonCapColor(() => "rgba(172,137,76,0.24)")
        .polygonSideColor(() => "rgba(172,137,76,0.08)")
        .polygonStrokeColor(() => "rgba(204,177,124,0.55)")
        .polygonAltitude(0.008)
        .polygonLabel(feature => {
          const name =
            feature.properties?.name || "Unknown country";

          return `<div style="background:#111;padding:8px 11px;color:#d4b77e;border:1px solid #806b45;font-family:Georgia,serif">${name}</div>`;
        })
        .onPolygonHover(feature => {
          container.style.cursor = feature ? "pointer" : "grab";
        })
        .onPolygonClick(feature => {
          const name =
            feature.properties?.name || "Unknown country";

          document.dispatchEvent(
            new CustomEvent("archive:country-selected", {
              detail: { name }
            })
          );
        });

      observeSize(container, atlasInstance, 520);

      status(container, "SELECT A COUNTRY");

      return atlasInstance;
    } catch (error) {
      console.error("Atlas initialization failed:", error);
      status(container, "WORLD MAP COULD NOT LOAD");
      return null;
    }
  }

  function resize() {
    if (heroInstance) {
      const container = document.getElementById("hero-globe");

      if (container) {
        heroInstance
          .width(Math.max(container.clientWidth, 280))
          .height(Math.max(container.clientHeight, 320));
      }
    }

    if (atlasInstance) {
      const container = document.getElementById("atlas-globe");

      if (container) {
        atlasInstance
          .width(Math.max(container.clientWidth, 280))
          .height(Math.max(container.clientHeight, 520));
      }
    }
  }

  window.ArchiveGlobe = Object.freeze({
    initHero,
    initAtlas,
    resize
  });

  document.addEventListener("DOMContentLoaded", () => {
    initHero();

    window.addEventListener("resize", resize);
  });
})();
