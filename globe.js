"use strict";

(() => {
  let globe = null;
  let resizeObserver = null;

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  async function init(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (typeof window.Globe !== "function") {
      container.innerHTML =
        '<div class="module-error">Globe library did not load.</div>';
      return;
    }

    try {
      container.innerHTML = "";

      globe = window.Globe()(container)
        .backgroundColor("rgba(0,0,0,0)")
        .globeImageUrl(
          "https://unpkg.com/three-globe/example/img/earth-night.jpg"
        )
        .bumpImageUrl(
          "https://unpkg.com/three-globe/example/img/earth-topology.png"
        )
        .showAtmosphere(true)
        .atmosphereColor("#b9955c")
        .atmosphereAltitude(0.16)
        .showGraticules(true)
        .pointOfView({ lat: 18, lng: 0, altitude: 2.15 })
        .polygonsTransitionDuration(250)
        .onGlobeReady(() => {
          container.classList.add("globe-ready");
          resize();
        });

      globe.controls().autoRotate = true;
      globe.controls().autoRotateSpeed = 0.28;
      globe.controls().enableDamping = true;

      const response = await fetch(
        "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json"
      );

      if (!response.ok) throw new Error("World map download failed.");

      const topology = await response.json();

      if (!window.topojson) {
        throw new Error("TopoJSON library did not load.");
      }

      const countries = window.topojson.feature(
        topology,
        topology.objects.countries
      ).features;

      globe
        .polygonsData(countries)
        .polygonAltitude(0.006)
        .polygonCapColor(() => "rgba(181,145,82,0.15)")
        .polygonSideColor(() => "rgba(181,145,82,0.10)")
        .polygonStrokeColor(() => "rgba(205,174,112,0.5)")
        .polygonLabel(feature =>
          `<div class="globe-tooltip">${escapeHTML(
            feature.properties?.name || "Country"
          )}</div>`
        )
        .onPolygonClick(feature => {
          const name = feature.properties?.name;
          if (!name) return;

          window.dispatchEvent(new CustomEvent("archive:country", {
            detail: { name }
          }));
        });

      if ("ResizeObserver" in window) {
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(container);
      } else {
        window.addEventListener("resize", resize);
      }
    } catch (error) {
      console.error("Globe initialisation failed:", error);
      container.innerHTML =
        '<div class="module-error">The world map could not be loaded. Check your internet connection.</div>';
    }
  }

  function resize() {
    if (!globe) return;

    const container = document.getElementById("hero-globe");
    if (!container) return;

    globe.width(container.clientWidth);
    globe.height(container.clientHeight);
  }

  window.ArchiveGlobe = Object.freeze({ init, resize });
})();
