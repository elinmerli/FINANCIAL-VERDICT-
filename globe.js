
"use strict";

(() => {
  const WORLD_URL =
    "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

  const EARTH_TEXTURE =
    "https://unpkg.com/three-globe/example/img/earth-night.jpg";

  const BACKGROUND_COLOR = "#080907";
  const GOLD = "#c5a15b";

  const instances = [];

  function showStatus(message) {
    document.querySelectorAll("#globe-status").forEach(element => {
      element.textContent = message;
    });
  }

  function emitCountry(name) {
    const event = new CustomEvent("archive:country-selected", {
      detail: { name }
    });

    window.dispatchEvent(event);
  }

  function createGlobe(element) {
    if (!element || typeof window.Globe !== "function") {
      return false;
    }

    if (element.dataset.globeReady === "true") {
      return true;
    }

    element.dataset.globeReady = "true";

    const globe = window.Globe()(element)
      .backgroundColor(BACKGROUND_COLOR)
      .showAtmosphere(true)
      .atmosphereColor("#9a793e")
      .atmosphereAltitude(0.13)
      .showGraticules(false)
      .globeImageUrl(EARTH_TEXTURE)
      .width(Math.max(element.clientWidth, 300))
      .height(Math.max(element.clientHeight, 300))
      .enablePointerInteraction(true)
      .polygonAltitude(feature =>
        feature.properties && feature.properties.__selected ? 0.025 : 0.008
      )
      .polygonCapColor(feature =>
        feature.properties && feature.properties.__selected
          ? "rgba(224, 183, 104, 0.75)"
          : "rgba(166, 126, 57, 0.20)"
      )
      .polygonSideColor(() => "rgba(80, 57, 27, 0.25)")
      .polygonStrokeColor(() => "rgba(205, 166, 91, 0.65)")
      .polygonsTransitionDuration(250)
      .onPolygonClick(feature => {
        const name = feature && feature.properties
          ? feature.properties.name : "";

        if (name) emitCountry(name);
      })
      .onPolygonHover(feature => {
        element.style.cursor = feature ? "pointer" : "grab";
      });

    globe.controls().autoRotate = true;
    globe.controls().autoRotateSpeed = 0.35;
    globe.controls().enableZoom = true;
    globe.controls().minDistance = 130;
    globe.controls().maxDistance = 450;
    globe.pointOfView({ lat: 18, lng: 5, altitude: 2.25 }, 0);

    instances.push({ element, globe });

    return true;
  }

  async function loadWorld() {
    if (!window.topojson) {
      throw new Error("TopoJSON library did not load.");
    }

    const response = await fetch(WORLD_URL, { cache: "force-cache" });

    if (!response.ok) {
      throw new Error("World map HTTP " + response.status);
    }

    const topology = await response.json();
    const object = topology.objects && topology.objects.countries;

    if (!object) {
      throw new Error("World map data has no countries object.");
    }

    const collection = window.topojson.feature(topology, object);
    const features = collection.features || [];

    if (!features.length) {
      throw new Error("World map contains no country shapes.");
    }

    instances.forEach(({ globe }) => {
      globe.polygonsData(features);
    });

    showStatus("WORLD ATLAS · SELECT A COUNTRY");
    return features;
  }

  function resizeGlobes() {
    instances.forEach(({ element, globe }) => {
      const width = Math.max(element.clientWidth, 280);
      const height = Math.max(element.clientHeight, 280);

      globe.width(width);
      globe.height(height);
    });
  }

  async function init() {
    const containers = [
      document.getElementById("hero-globe"),
      document.getElementById("atlas-globe")
    ].filter(Boolean);

    if (!containers.length) return;

    if (typeof window.Globe !== "function") {
      showStatus("GLOBE LIBRARY NOT LOADED");
      console.error("Globe.gl is missing. Check the Globe.gl script in index.html.");
      return;
    }

    containers.forEach(createGlobe);

    try {
      await loadWorld();
      resizeGlobes();
    } catch (error) {
      showStatus("WORLD MAP COULD NOT LOAD");
      console.error("Globe loading error:", error);
    }

    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(resizeGlobes);
      containers.forEach(element => observer.observe(element));
    } else {
      window.addEventListener("resize", resizeGlobes);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.ArchiveGlobe = {
    resize: resizeGlobes,
    selectCountry: emitCountry
  };
})();
