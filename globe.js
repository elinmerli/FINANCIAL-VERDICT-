
"use strict";

(() => {
  const GOLD = "#c9a45d";

  let heroGlobe = null;
  let atlasGlobe = null;
  let countries = null;
  let atlasLoading = false;

  const EARTH_TEXTURE =
    "https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-night.jpg";

  const EARTH_BUMP =
    "https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png";

  function message(container, text) {
    if (!container) return;

    let status = container.querySelector(".globe-error");

    if (!status) {
      status = document.createElement("div");
      status.className = "globe-error";
      container.appendChild(status);
    }

    status.textContent = text;

    Object.assign(status.style, {
      position: "absolute",
      bottom: "12px",
      left: "12px",
      right: "12px",
      zIndex: "20",
      padding: "9px",
      color: "#e5c98d",
      background: "#100e09",
      border: "1px solid rgba(201,164,93,.45)",
      fontSize: "11px",
      textAlign: "center",
      pointerEvents: "none"
    });
  }

  function clearMessage(container) {
    const status = container?.querySelector(".globe-error");
    if (status) status.remove();
  }

  async function getCountries() {
    if (countries) return countries;

    if (!window.topojson) {
      throw new Error("TopoJSON library did not load");
    }

    const response = await fetch(
      "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json"
    );

    if (!response.ok) {
      throw new Error("World map download failed");
    }

    const topology = await response.json();

    countries = window.topojson.feature(
      topology,
      topology.objects.countries
    ).features;

    return countries;
  }

  function createGlobe(container, interactive) {
    if (!container) throw new Error("Globe container not found");

    if (typeof window.Globe !== "function") {
      throw new Error("Globe.GL library is not available");
    }

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 300);

    container.style.position = "relative";
    container.style.minHeight = "300px";

    // Correct Globe.GL initialization:
    const globe = new window.Globe(container)
      .width(width)
      .height(height)
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl(EARTH_TEXTURE)
      .bumpImageUrl(EARTH_BUMP)
      .showGlobe(true)
      .showAtmosphere(true)
      .atmosphereColor("#a77a3b")
      .atmosphereAltitude(0.17)
      .showGraticules(true)
      .graticuleColor("rgba(201,164,93,.2)")
      .enablePointerInteraction(interactive)
      .pointOfView({
        lat: 20,
        lng: 10,
        altitude: 2.25
      });

    const controls = globe.controls();

    controls.enableZoom = true;
    controls.enablePan = false;
    controls.autoRotate = !interactive;
    controls.autoRotateSpeed = 0.35;

    const resize = () => {
      globe.width(Math.max(container.clientWidth, 1));
      globe.height(Math.max(container.clientHeight, 1));
    };

    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(resize);
      observer.observe(container);
      container._globeResizeObserver = observer;
    } else {
      window.addEventListener("resize", resize);
    }

    return globe;
  }

  async function initHero() {
    const container = document.getElementById("hero-globe");

    if (!container || heroGlobe) return;

    try {
      message(container, "Loading world globe…");

      heroGlobe = createGlobe(container, false);

      clearMessage(container);
    } catch (error) {
      console.error("Hero globe error:", error);
      message(container, "Globe unavailable: " + error.message);
    }
  }

  async function initAtlas() {
    const container = document.getElementById("atlas-globe");

    if (!container || atlasGlobe || atlasLoading) return;

    atlasLoading = true;

    try {
      message(container, "Loading countries…");

      const features = await getCountries();

      atlasGlobe = createGlobe(container, true);

      atlasGlobe
        .polygonsData(features)
        .polygonCapColor(() => "rgba(201,164,93,.13)")
        .polygonSideColor(() => "rgba(0,0,0,.15)")
        .polygonStrokeColor(() => "rgba(201,164,93,.65)")
        .polygonAltitude(0.008)
        .polygonLabel(feature => {
          const name =
            feature.properties?.name ||
            feature.properties?.NAME ||
            "Country";

          return `<div style="background:#100e09;color:#e5c98d;padding:9px 13px;border:1px solid #c9a45d;font-family:Georgia,serif">${escapeHTML(name)}</div>`;
        })
        .onPolygonClick(feature => {
          const name =
            feature.properties?.name ||
            feature.properties?.NAME ||
            "Unknown";

          window.dispatchEvent(
            new CustomEvent("archive:country-selected", {
              detail: { name, feature }
            })
          );
        });

      atlasGlobe.controls().autoRotate = false;

      clearMessage(container);

    } catch (error) {
      console.error("Atlas globe error:", error);
      message(container, "Atlas error: " + error.message);
    } finally {
      atlasLoading = false;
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
    [
      ["hero-globe", heroGlobe],
      ["atlas-globe", atlasGlobe]
    ].forEach(([id, globe]) => {
      const container = document.getElementById(id);

      if (container && globe) {
        globe.width(Math.max(container.clientWidth, 1));
        globe.height(Math.max(container.clientHeight, 1));
      }
    });
  }

  window.ArchiveGlobe = {
    initHero,
    initAtlas,
    resize
  };

  document.addEventListener("DOMContentLoaded", () => {
    initHero();

    window.addEventListener("archive:open-atlas", () => {
      requestAnimationFrame(initAtlas);
    });

    window.addEventListener("resize", resize);
  });
})();
