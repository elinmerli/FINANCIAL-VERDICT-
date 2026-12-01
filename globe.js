
"use strict";

(() => {
  const WORLD_URL =
    "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";

  const TEXTURE =
    "https://unpkg.com/three-globe/example/img/earth-night.jpg";

  const instances = [];

  function status(message) {
    document.querySelectorAll("#globe-status").forEach(el => {
      el.textContent = message;
    });
  }

  function emitCountry(name) {
    window.dispatchEvent(new CustomEvent("archive:country-selected", {
      detail: { name }
    }));
  }

  function prepareContainer(element) {
    element.style.position = "relative";
    element.style.overflow = "hidden";
    element.style.maxWidth = "100%";
    element.style.isolation = "isolate";
    element.style.minWidth = "0";
    element.style.zIndex = "0";

    if (!element.style.height || element.clientHeight < 150) {
      element.style.height = "min(520px, 65vw)";
      element.style.minHeight = "300px";
    }
  }

  function createGlobe(element) {
    if (!element || element.dataset.archiveGlobe === "yes") return;

    if (typeof window.Globe !== "function") {
      throw new Error("Globe.gl library is missing.");
    }

    prepareContainer(element);
    element.dataset.archiveGlobe = "yes";

    const width = Math.max(280, element.clientWidth);
    const height = Math.max(280, element.clientHeight);

    const globe = window.Globe()(element)
      .width(width)
      .height(height)
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl(TEXTURE)
      .showAtmosphere(true)
      .atmosphereColor("#9a793e")
      .atmosphereAltitude(0.12)
      .showGraticules(false)
      .polygonAltitude(() => 0.008)
      .polygonCapColor(() => "rgba(181, 139, 65, 0.20)")
      .polygonSideColor(() => "rgba(75, 53, 25, 0.22)")
      .polygonStrokeColor(() => "rgba(210, 174, 103, 0.68)")
      .polygonsTransitionDuration(180)
      .onPolygonClick(feature => {
        const name = feature?.properties?.name;
        if (name) emitCountry(name);
      })
      .onPolygonHover(feature => {
        element.style.cursor = feature ? "pointer" : "grab";
      });

    const controls = globe.controls();
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.32;
    controls.enableZoom = true;
    controls.minDistance = 130;
    controls.maxDistance = 420;
    controls.enablePan = false;

    globe.pointOfView({ lat: 18, lng: 8, altitude: 2.15 }, 0);

    instances.push({ element, globe });
  }

  function resize() {
    instances.forEach(({ element, globe }) => {
      const width = Math.max(280, element.clientWidth);
      const height = Math.max(280, element.clientHeight);
      globe.width(width);
      globe.height(height);
    });
  }

  async function loadCountries() {
    if (!window.topojson) {
      throw new Error("TopoJSON library is missing.");
    }

    const response = await fetch(WORLD_URL, { cache: "force-cache" });
    if (!response.ok) throw new Error("World map HTTP " + response.status);

    const topology = await response.json();
    const countries = window.topojson.feature(
      topology,
      topology.objects.countries
    ).features;

    if (!countries.length) throw new Error("Country geometry is empty.");

    instances.forEach(({ globe }) => globe.polygonsData(countries));
    status("WORLD ATLAS · CLICK A COUNTRY");
  }

  async function init() {
    const elements = [
      document.getElementById("hero-globe"),
      document.getElementById("atlas-globe")
    ].filter(Boolean);

    if (!elements.length) return;

    try {
      elements.forEach(createGlobe);
      await loadCountries();
      resize();

      if ("ResizeObserver" in window) {
        const observer = new ResizeObserver(resize);
        elements.forEach(element => observer.observe(element));
      } else {
        window.addEventListener("resize", resize);
      }
    } catch (error) {
      status("WORLD MAP UNAVAILABLE");
      console.error("Globe initialization error:", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.ArchiveGlobe = { resize, selectCountry: emitCountry };
})();
