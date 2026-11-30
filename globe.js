"use strict";

(() => {
  const WORLD_URL =
    "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

  const EARTH_TEXTURE =
    "https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-night.jpg";

  const EARTH_BUMP =
    "https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png";

  let heroGlobe = null;
  let atlasGlobe = null;
  let worldDataPromise = null;
  let libraryPromise = null;
  let resizeObserver = null;

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const existing = [...document.scripts].find(
        script => script.src === url
      );

      if (existing?.dataset.loaded === "true") {
        resolve();
        return;
      }

      const script = existing || document.createElement("script");

      if (!existing) {
        script.src = url;
        script.async = true;
        document.head.appendChild(script);
      }

      script.addEventListener("load", () => {
        script.dataset.loaded = "true";
        resolve();
      }, { once: true });

      script.addEventListener("error", () => {
        reject(new Error(`Не удалось загрузить библиотеку: ${url}`));
      }, { once: true });

      if (existing && window.Globe) resolve();
    });
  }

  async function ensureGlobeLibrary() {
    if (typeof window.Globe === "function") return;

    if (!libraryPromise) {
      libraryPromise = (async () => {
        const urls = [
          "https://cdn.jsdelivr.net/npm/globe.gl@2.41.12/dist/globe.gl.min.js",
          "https://unpkg.com/globe.gl@2.41.12/dist/globe.gl.min.js"
        ];

        let lastError;

        for (const url of urls) {
          try {
            await loadScript(url);
            if (typeof window.Globe === "function") return;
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

    await loadScript(
      "https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js"
    );

    if (!window.topojson?.feature) {
      throw new Error("TopoJSON не загрузился.");
    }
  }

  async function getWorldData() {
    if (!worldDataPromise) {
      worldDataPromise = (async () => {
        await ensureTopoJson();

        const response = await fetch(WORLD_URL);

        if (!response.ok) {
          throw new Error(`Ошибка загрузки карты: ${response.status}`);
        }

        const topology = await response.json();
        const object = topology.objects.countries;

        return window.topojson.feature(topology, object).features;
      })();
    }

    return worldDataPromise;
  }

  function setContainerMessage(container, message) {
    if (!container) return;

    let status = container.querySelector(".globe-status");

    if (!status) {
      status = document.createElement("div");
      status.className = "globe-status";
      status.style.cssText = [
        "position:absolute",
        "left:12px",
        "bottom:12px",
        "z-index:5",
        "padding:7px 10px",
        "color:#c6a76a",
        "background:rgba(8,10,12,.78)",
        "border:1px solid rgba(198,167,106,.25)",
        "font:11px/1.4 sans-serif",
        "pointer-events:none"
      ].join(";");
      container.appendChild(status);
    }

    status.textContent = message;
  }

  function makeGlobe(container, options = {}) {
    const width = Math.max(container.clientWidth, 280);
    const height = Math.max(container.clientHeight, options.height || 300);

    const globe = new window.Globe(container, {
      animateIn: true,
      waitForGlobeReady: true
    });

    globe
      .width(width)
      .height(height)
      .backgroundColor("rgba(0,0,0,0)")
      .showAtmosphere(true)
      .atmosphereColor("#b9975b")
      .atmosphereAltitude(0.13)
      .showGraticules(true)
      .globeImageUrl(EARTH_TEXTURE)
      .bumpImageUrl(EARTH_BUMP)
      .showPoints(true)
      .pointsData([
        { lat: 52.2297, lng: 21.0122, name: "Warsaw" },
        { lat: 40.7128, lng: -74.0060, name: "New York" },
        { lat: 51.5072, lng: -0.1276, name: "London" },
        { lat: 35.6762, lng: 139.6503, name: "Tokyo" },
        { lat: 48.8566, lng: 2.3522, name: "Paris" },
        { lat: 25.2048, lng: 55.2708, name: "Dubai" },
        { lat: -23.5505, lng: -46.6333, name: "São Paulo" }
      ])
      .pointLat(point => point.lat)
      .pointLng(point => point.lng)
      .pointColor(() => "#d5b477")
      .pointRadius(0.35)
      .pointAltitude(0.015)
      .pointLabel(point => point.name);

    const controls = globe.controls();

    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 130;
    controls.maxDistance = 450;
    controls.autoRotate = options.autoRotate !== false;
    controls.autoRotateSpeed = 0.35;

    globe.pointOfView({
      lat: 25,
      lng: 10,
      altitude: 2.15
    }, 0);

    return globe;
  }

  function watchResize(container, globe) {
    if (!container || !globe) return;

    const resize = () => {
      const width = Math.max(container.clientWidth, 280);
      const height = Math.max(container.clientHeight, 260);

      globe.width(width);
      globe.height(height);
    };

    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(resize);
      observer.observe(container);

      if (!resizeObserver) resizeObserver = [];
      resizeObserver.push(observer);
    } else {
      window.addEventListener("resize", resize);
    }

    requestAnimationFrame(resize);
  }

  async function initHero() {
    const container = document.getElementById("hero-globe");

    if (!container || heroGlobe) return heroGlobe;

    try {
      await ensureGlobeLibrary();

      if (!container.clientHeight) {
        container.style.minHeight = "300px";
      }

      heroGlobe = makeGlobe(container, {
        autoRotate: true,
        height: 360
      });

      watchResize(container, heroGlobe);
      setContainerMessage(container, "GLOBAL MARKETS • LIVE VIEW");

      return heroGlobe;
    } catch (error) {
      console.error("Hero globe:", error);
      setContainerMessage(container, "GLOBE ERROR — check connection");
      return null;
    }
  }

  async function initAtlas() {
    const container = document.getElementById("atlas-globe");

    if (!container || atlasGlobe) return atlasGlobe;

    try {
      await Promise.all([
        ensureGlobeLibrary(),
        ensureTopoJson()
      ]);

      if (!container.clientHeight) {
        container.style.minHeight = "520px";
      }

      const countries = await getWorldData();

      atlasGlobe = makeGlobe(container, {
        autoRotate: false,
        height: 520
      });

      atlasGlobe
        .polygonsData(countries)
        .polygonCapColor(() => "rgba(172,137,76,0.22)")
        .polygonSideColor(() => "rgba(172,137,76,0.08)")
        .polygonStrokeColor(() => "rgba(206,177,119,0.48)")
        .polygonAltitude(0.008)
        .polygonLabel(feature => {
          const name =
            feature.properties?.name ||
            feature.properties?.NAME ||
            "Unknown country";

          return `<div style="padding:7px 10px;background:#111;color:#d6bd8b;border:1px solid #806b45;font:12px Georgia,serif">${name}</div>`;
        })
        .onPolygonClick(feature => {
          const country = {
            name:
              feature.properties?.name ||
              feature.properties?.NAME ||
              "Unknown country",
            properties: feature.properties || {}
          };

          document.dispatchEvent(
            new CustomEvent("archive:country-selected", {
              detail: country
            })
          );
        })
        .onPolygonHover(feature => {
          container.style.cursor = feature ? "pointer" : "grab";
        });

      watchResize(container, atlasGlobe);
      setContainerMessage(container, "SELECT A COUNTRY");

      return atlasGlobe;
    } catch (error) {
      console.error("Atlas globe:", error);
      setContainerMessage(container, "MAP ERROR — check connection");
      return null;
    }
  }

  function resize() {
    if (heroGlobe) {
      const container = document.getElementById("hero-globe");
      if (container) {
        heroGlobe
          .width(Math.max(container.clientWidth, 280))
          .height(Math.max(container.clientHeight, 260));
      }
    }

    if (atlasGlobe) {
      const container = document.getElementById("atlas-globe");
      if (container) {
        atlasGlobe
          .width(Math.max(container.clientWidth, 280))
          .height(Math.max(container.clientHeight, 260));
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

    document.addEventListener("archive:open-atlas", () => {
      initAtlas();
      setTimeout(resize, 150);
    });

    window.addEventListener("resize", resize);
  });
})();
