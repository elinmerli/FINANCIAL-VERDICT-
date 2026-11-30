"use strict";

(() => {
  const WORLD_URL = "https://unpkg.com/world-atlas@2/countries-110m.json";
  const COUNTRIES_URL =
    "https://restcountries.com/v3.1/all?fields=name,cca3,ccn3";

  const countryCodes = {};

  function setStatus(message) {
    const element = document.getElementById("globe-status");
    if (element) element.textContent = message;
  }

  async function loadWorld() {
    const [topology, countries] = await Promise.all([
      fetch(WORLD_URL).then(response => {
        if (!response.ok) throw new Error("World map download failed");
        return response.json();
      }),
      fetch(COUNTRIES_URL).then(response => {
        if (!response.ok) throw new Error("Country list download failed");
        return response.json();
      })
    ]);

    if (!window.topojson) {
      throw new Error("TopoJSON library is missing");
    }

    countries.forEach(country => {
      if (country.ccn3 && country.cca3) {
        countryCodes[String(country.ccn3).padStart(3, "0")] = country.cca3;
      }
    });

    return window.topojson.feature(
      topology,
      topology.objects.countries
    ).features;
  }

  function chooseCountry(feature) {
    const numericCode = String(feature.id || "").padStart(3, "0");
    const code = countryCodes[numericCode];
    const name = feature.properties?.name || "Selected country";

    if (!code) {
      setStatus(`${name.toUpperCase()} · COUNTRY DATA UNAVAILABLE`);
      return;
    }

    const selector = document.getElementById("country-select");

    if (selector) {
      let option = Array.from(selector.options).find(
        item => item.value === code
      );

      if (!option) {
        option = document.createElement("option");
        option.value = code;
        option.textContent = name;
        selector.appendChild(option);
      }

      selector.value = code;
      selector.dispatchEvent(new Event("change", { bubbles: true }));
    }

    window.dispatchEvent(new CustomEvent("archive:country-selected", {
      detail: { code, name }
    }));

    setStatus(`SELECTED · ${name.toUpperCase()}`);
  }

  function buildGlobe(element, height, features) {
    if (!element || typeof window.Globe !== "function") return null;

    element.innerHTML = "";

    const globe = window.Globe()(element)
      .width(Math.max(element.clientWidth, 320))
      .height(height)
      .backgroundColor("rgba(0,0,0,0)")
      .globeImageUrl(
        "https://unpkg.com/three-globe/example/img/earth-night.jpg"
      )
      .showAtmosphere(true)
      .atmosphereColor("#c79a51")
      .atmosphereAltitude(0.12)
      .showGraticules(true)
      .graticuleColor(() => "rgba(201,157,86,0.17)")
      .polygonsData(features)
      .polygonAltitude(feature => {
        const id = String(feature.id || "").padStart(3, "0");
        return countryCodes[id] ? 0.012 : 0.002;
      })
      .polygonCapColor(feature => {
        const id = String(feature.id || "").padStart(3, "0");
        return countryCodes[id]
          ? "rgba(189,139,62,0.25)"
          : "rgba(110,83,42,0.08)";
      })
      .polygonSideColor(() => "rgba(155,111,46,0.12)")
      .polygonStrokeColor(() => "rgba(224,183,113,0.58)")
      .polygonLabel(feature => {
        const name = feature.properties?.name || "Country";
        return `
          <div style="
            background:#100d08;
            color:#ead3a4;
            border:1px solid #ad8546;
            padding:8px 11px;
            font:12px Arial;
          ">
            <b>${name}</b><br>
            <small>Click to view economy</small>
          </div>`;
      })
      .onPolygonClick(chooseCountry);

    const controls = globe.controls();
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.28;
    controls.enableZoom = true;
    controls.minDistance = 150;
    controls.maxDistance = 500;

    globe.pointOfView({ lat: 22, lng: 8, altitude: 2.05 }, 900);

    return globe;
  }

  async function init() {
    const hero = document.getElementById("hero-globe");
    const atlas = document.getElementById("atlas-globe");

    try {
      setStatus("LOADING WORLD MAP…");

      const features = await loadWorld();

      const heroGlobe = buildGlobe(hero, 450, features);
      const atlasGlobe = buildGlobe(atlas, 540, features);

      if (!heroGlobe && !atlasGlobe) {
        throw new Error("Globe containers not found");
      }

      setStatus("WORLD MAP READY · SELECT A COUNTRY");

      if ("ResizeObserver" in window) {
        const observer = new ResizeObserver(() => {
          if (hero && heroGlobe) {
            heroGlobe.width(Math.max(hero.clientWidth, 320));
          }
          if (atlas && atlasGlobe) {
            atlasGlobe.width(Math.max(atlas.clientWidth, 320));
          }
        });

        if (hero) observer.observe(hero);
        if (atlas) observer.observe(atlas);
      }
    } catch (error) {
      console.error("Globe error:", error);
      setStatus("WORLD MAP UNAVAILABLE · CHECK CONNECTION");

      [hero, atlas].forEach(element => {
        if (element) {
          element.innerHTML =
            '<div class="chart-empty">The interactive world map could not load. Check your internet connection and reload the page.</div>';
        }
      });
    }
  }

  window.ArchiveGlobe = { init, chooseCountry };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
