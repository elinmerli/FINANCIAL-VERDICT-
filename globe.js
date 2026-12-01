"use strict";

(() => {
  const WORLD_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
  const GOLD = "#c6a15b";
  const GLOW = "#e7c984";

  let worldFeatures = [];
  let countries = [];
  let instances = [];
  let started = false;

  function countryByNumeric(id) {
    const code = String(id || "").padStart(3, "0");
    return countries.find(c => String(c.code).padStart(3, "0") === code);
  }

  function showSelected(feature) {
    const country = countryByNumeric(feature.id);
    if (!country) return;

    window.dispatchEvent(new CustomEvent("archive:country-selected", {
      detail: country
    }));
  }

  function createGlobe(elementId) {
    const element = document.getElementById(elementId);
    if (!element || typeof window.Globe !== "function" || !worldFeatures.length) return null;

    element.innerHTML = "";

    const globe = window.Globe()(element)
      .width(element.clientWidth || 500)
      .height(element.clientHeight || 300)
      .backgroundColor("rgba(0,0,0,0)")
      .showAtmosphere(true)
      .atmosphereColor("#9a773d")
      .atmosphereAltitude(0.13)
      .polygonsData(worldFeatures)
      .polygonCapColor(feature => {
        const c = countryByNumeric(feature.id);
        return c ? "rgba(190,148,72,0.65)" : "rgba(80,68,45,0.45)";
      })
      .polygonSideColor(() => "rgba(90,65,28,0.35)")
      .polygonStrokeColor(() => "rgba(222,183,112,0.38)")
      .polygonAltitude(feature => countryByNumeric(feature.id) ? 0.008 : 0.002)
      .polygonLabel(feature => {
        const c = countryByNumeric(feature.id);
        return c ? `<b style="color:#e7c984">${c.name}</b><br><small>${c.region}</small>` : "";
      })
      .onPolygonClick(showSelected)
      .onPolygonHover(feature => {
        element.style.cursor = feature ? "pointer" : "grab";
      });

    globe.controls().autoRotate = true;
    globe.controls().autoRotateSpeed = 0.35;
    globe.controls().enableDamping = true;
    globe.pointOfView({ lat: 20, lng: 5, altitude: 2.25 }, 0);

    const resize = () => {
      if (!element.isConnected) return;
      globe.width(element.clientWidth || 500);
      globe.height(element.clientHeight || 300);
    };

    window.addEventListener("resize", resize);
    instances.push({ globe, element, resize });
    return globe;
  }

  async function init() {
    if (started) return;
    started = true;

    const status = document.getElementById("globe-status");

    try {
      const [topology, directory] = await Promise.all([
        fetch(WORLD_URL).then(response => {
          if (!response.ok) throw new Error("World map download failed");
          return response.json();
        }),
        window.ArchiveData.getCountries()
      ]);

      countries = directory;
      worldFeatures = window.topojson.feature(
        topology,
        topology.objects.countries
      ).features;

      createGlobe("hero-globe");
      createGlobe("atlas-globe");

      if (status) status.textContent = `${countries.length} COUNTRIES AVAILABLE`;
      window.dispatchEvent(new CustomEvent("archive:globe-ready", {
        detail: { countries }
      }));
    } catch (error) {
      console.error("Globe error:", error);
      if (status) status.textContent = "MAP DATA UNAVAILABLE";
      ["hero-globe", "atlas-globe"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = '<div class="empty-row">World map could not be loaded. Check your internet connection and reload the page.</div>';
      });
    }
  }

  window.ArchiveGlobe = { init };
  document.addEventListener("DOMContentLoaded", init);
})();
