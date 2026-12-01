"use strict";

(() => {
  const DATA = window.ArchiveData;
  let globeInstance = null;
  let countryFeatures = [];
  let selectedCode = null;
  let resizeObserver = null;

  const NUMERIC_TO_ISO = {
    "840": "USA", "156": "CHN", "276": "DEU", "392": "JPN",
    "356": "IND", "826": "GBR", "250": "FRA", "076": "BRA",
    "124": "CAN", "380": "ITA", "410": "KOR", "036": "AUS",
    "643": "RUS", "484": "MEX", "724": "ESP", "360": "IDN",
    "792": "TUR", "682": "SAU", "528": "NLD", "756": "CHE",
    "616": "POL", "578": "NOR", "752": "SWE", "246": "FIN",
    "056": "BEL", "040": "AUT", "208": "DNK", "620": "PRT",
    "300": "GRC", "710": "ZAF", "566": "NGA", "818": "EGY",
    "032": "ARG", "152": "CHL", "170": "COL", "604": "PER",
    "704": "VNM", "764": "THA", "458": "MYS", "702": "SGP",
    "586": "PAK", "050": "BGD", "360": "IDN", "414": "KWT",
    "784": "ARE", "634": "QAT", "400": "JOR", "376": "ISR"
  };

  function setStatus(message) {
    const node = document.getElementById("globe-status");
    if (node) node.textContent = message;
  }

  function setCountrySelector(code) {
    const select = document.getElementById("country-select");
    if (!select || !code) return;

    const option = Array.from(select.options).find(
      item => item.value.toUpperCase() === code.toUpperCase()
    );

    if (option) select.value = option.value;
  }

  function showCountry(code) {
    if (!code || !DATA) return;

    selectedCode = code;
    setCountrySelector(code);
    setStatus("Loading country data…");

    DATA.getCountry(code).then(data => {
      const nameNode = document.getElementById("country-name");
      const statsNode = document.getElementById("country-stats");
      const sourceNode = document.getElementById("country-source");

      if (nameNode) {
        nameNode.textContent = data.name || code;
      }

      if (statsNode) {
        const rows = [
          ["GDP", data.gdp, value => DATA.money(value, "USD", 0)],
          ["GDP growth", data.growth, value => DATA.signed(value)],
          ["Inflation", data.inflation, value => DATA.signed(value)],
          ["Population", data.population, value => DATA.number(value, 0)],
          ["Unemployment", data.unemployment, value => DATA.signed(value)],
          ["Trade (% of GDP)", data.trade, value => DATA.signed(value)]
        ];

        statsNode.innerHTML = rows.map(([label, value, format]) => `
          <div class="country-stat">
            <span>${label}</span>
            <strong>${value === null || !Number.isFinite(value) ? "—" : format(value)}</strong>
          </div>
        `).join("");
      }

      if (sourceNode) {
        sourceNode.textContent = data.year
          ? `Source: World Bank · Latest available observations, up to ${data.year}`
          : "Source: World Bank · Data currently unavailable";
      }

      setStatus(`Selected: ${data.name || code}`);
    }).catch(error => {
      console.error("Country data error:", error);
      setStatus("Country data temporarily unavailable");
    });
  }

  function featureCode(feature) {
    const raw = String(
      feature.id ??
      feature.properties?.ISO_N3 ??
      feature.properties?.iso_n3 ??
      ""
    ).padStart(3, "0");

    return NUMERIC_TO_ISO[raw] || null;
  }

  function initGlobe(containerId) {
    const container = document.getElementById(containerId);
    if (!container || typeof window.Globe !== "function") return null;

    const width = Math.max(container.clientWidth, 280);
    const height = Math.max(container.clientHeight, 280);

    const globe = window.Globe()(container)
      .width(width)
      .height(height)
      .backgroundColor("rgba(0,0,0,0)")
      .showAtmosphere(true)
      .atmosphereColor("#9c783c")
      .atmosphereAltitude(0.12)
      .showGraticules(false)
      .globeImageUrl("https://unpkg.com/three-globe/example/img/earth-night.jpg")
      .bumpImageUrl("https://unpkg.com/three-globe/example/img/earth-topology.png")
      .polygonsData(countryFeatures)
      .polygonCapColor(feature => {
        const code = featureCode(feature);
        return code && code === selectedCode
          ? "rgba(218, 174, 91, 0.75)"
          : "rgba(150, 112, 52, 0.18)";
      })
      .polygonSideColor(() => "rgba(173, 132, 67, 0.12)")
      .polygonStrokeColor(() => "rgba(204, 165, 94, 0.48)")
      .polygonAltitude(feature => {
        return featureCode(feature) === selectedCode ? 0.018 : 0.004;
      })
      .onPolygonClick(feature => {
        const code = featureCode(feature);
        if (code) showCountry(code);
      })
      .onPolygonHover(feature => {
        container.style.cursor = feature ? "pointer" : "grab";
      });

    globe.controls().autoRotate = true;
    globe.controls().autoRotateSpeed = 0.35;
    globe.controls().enableDamping = true;
    globe.controls().dampingFactor = 0.08;
    globe.pointOfView({ lat: 20, lng: 0, altitude: 2.25 }, 0);

    return globe;
  }

  async function loadWorld() {
    try {
      setStatus("Loading world map…");

      const response = await fetch(
        "https://unpkg.com/world-atlas@2/countries-110m.json"
      );

      if (!response.ok) throw new Error(`World map HTTP ${response.status}`);

      const topology = await response.json();

      if (!window.topojson?.feature) {
        throw new Error("topojson-client library is missing");
      }

      countryFeatures = window.topojson.feature(
        topology,
        topology.objects.countries
      ).features;

      const hero = document.getElementById("hero-globe");
      const atlas = document.getElementById("atlas-globe");

      if (hero) globeInstance = initGlobe("hero-globe");
      if (atlas) initGlobe("atlas-globe");

      if (!globeInstance && !atlas) {
        setStatus("Globe container not found");
      } else {
        setStatus("World atlas ready");
      }

      if (hero && globeInstance) {
        resizeObserver = new ResizeObserver(() => {
          if (!globeInstance) return;
          globeInstance
            .width(Math.max(hero.clientWidth, 280))
            .height(Math.max(hero.clientHeight, 280));
        });
        resizeObserver.observe(hero);
      }
    } catch (error) {
      console.error("Globe loading error:", error);
      setStatus("World map could not be loaded. Check your connection.");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    loadWorld();

    const select = document.getElementById("country-select");
    if (select) {
      select.addEventListener("change", () => {
        showCountry(select.value);
      });
    }
  });

  window.ArchiveGlobe = {
    showCountry,
    getSelectedCountry: () => selectedCode
  };
})();
