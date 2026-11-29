// js/globe.js

import { CONFIG, fetchJSON } from "./config.js";

let globeInstances = {};
let countryFeatures = null;
let resizeObservers = [];

async function getCountryFeatures() {
  if (countryFeatures) return countryFeatures;

  if (!window.topojson) {
    throw new Error("TopoJSON library is unavailable.");
  }

  const world = await fetchJSON(CONFIG.api.countries);
  const object = world.objects?.countries;

  if (!object) {
    throw new Error("World map data is unavailable.");
  }

  countryFeatures = window.topojson.feature(world, object).features;
  return countryFeatures;
}

function setCountryName(feature) {
  return feature?.properties?.name || "Selected country";
}

function setupGlobe(target, element) {
  const countries = countryFeatures;

  const globe = window.Globe()(element)
    .backgroundColor("rgba(0,0,0,0)")
    .globeImageUrl("https://unpkg.com/three-globe/example/img/earth-night.jpg")
    .bumpImageUrl("https://unpkg.com/three-globe/example/img/earth-topology.png")
    .showAtmosphere(true)
    .atmosphereColor("#bd9250")
    .atmosphereAltitude(.16)
    .polygonsData(countries)
    .polygonCapColor(() => "rgba(180,135,65,.13)")
    .polygonSideColor(() => "rgba(180,135,65,.10)")
    .polygonStrokeColor(() => "rgba(211,171,105,.48)")
    .polygonAltitude(.006)
    .onPolygonHover(feature => {
      element.style.cursor = feature ? "pointer" : "grab";
    })
    .onPolygonClick(feature => {
      if (!feature) return;

      const name = setCountryName(feature);
      const code = feature.id ? String(feature.id) : "";

      if (target === "atlas") {
        const info = document.getElementById("atlas-country-info");
        const details = document.getElementById("atlas-country-details");
        const codeLabel = document.getElementById("atlas-country-code");

        if (info) info.textContent = name;
        if (codeLabel) codeLabel.textContent = code || "—";
        if (details) {
          details.textContent =
            `${name} selected. Choose the country from the economic selector to load its official indicators.`;
        }

        window.dispatchEvent(new CustomEvent("archive-country-selected", {
          detail: { name, code, feature }
        }));
      }
    });

  const controls = globe.controls();
  controls.autoRotate = true;
  controls.autoRotateSpeed = target === "hero" ? .22 : .35;
  controls.enableZoom = true;
  controls.enablePan = false;

  if (target === "hero") {
    globe.pointOfView({ lat: 25, lng: 15, altitude: 2.0 }, 0);
  } else {
    globe.pointOfView({ lat: 25, lng: 15, altitude: 2.2 }, 0);
  }

  const resize = () => {
    const width = element.clientWidth;
    const height = element.clientHeight;

    if (width > 0 && height > 0) {
      globe.width(width);
      globe.height(height);
    }
  };

  resize();

  const observer = new ResizeObserver(resize);
  observer.observe(element);
  resizeObservers.push(observer);

  globeInstances[target] = globe;
  return globe;
}

export async function initGlobe(target = "hero") {
  if (globeInstances[target]) return globeInstances[target];

  const element = document.getElementById(
    target === "hero" ? "hero-globe" : "atlas-globe"
  );

  if (!element) {
    throw new Error(`Globe container "${target}" was not found.`);
  }

  if (typeof window.Globe !== "function") {
    throw new Error("Globe library did not load. Check your internet connection.");
  }

  await getCountryFeatures();
  return setupGlobe(target, element);
}

export async function initHeroGlobe() {
  try {
    return await initGlobe("hero");
  } catch (error) {
    console.error("Hero globe:", error);
    return null;
  }
}

export async function initAtlasGlobe() {
  try {
    return await initGlobe("atlas");
  } catch (error) {
    console.error("Atlas globe:", error);

    const info = document.getElementById("atlas-country-info");
    if (info) {
      info.textContent = "The globe could not load. Check your connection and reload.";
    }

    return null;
  }
}

export function pauseGlobe(target) {
  const globe = globeInstances[target];
  if (globe) globe.controls().autoRotate = false;
}

export function resumeGlobe(target) {
  const globe = globeInstances[target];
  if (globe) globe.controls().autoRotate = true;
}
