/* THE MONETARY ARCHIVE — INTERACTIVE GLOBE */
(() => {
  "use strict";

  let globe = null;
  let currentHost = null;
  let rotating = true;
  let resizeObserver = null;
  let countryFeatures = null;
  let initializing = false;

  const $ = id => document.getElementById(id);

  function loadExternalScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = url;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Could not load globe library."));
      document.head.appendChild(script);
    });
  }

  async function ensureLibraries() {
    if (!window.topojson?.feature) {
      await loadExternalScript(
        "https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js"
      );
    }

    if (typeof window.Globe !== "function") {
      await loadExternalScript(
        "https://unpkg.com/globe.gl@2.41.12/dist/globe.gl.min.js"
      );
    }
  }

  async function loadCountries() {
    if (countryFeatures) return countryFeatures;

    const response = await fetch(
      "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json"
    );

    if (!response.ok) {
      throw new Error(`World map request failed: ${response.status}`);
    }

    const topology = await response.json();

    if (!window.topojson?.feature || !topology.objects?.countries) {
      throw new Error("World map data is incomplete.");
    }

    countryFeatures = window.topojson.feature(
      topology,
      topology.objects.countries
    ).features;

    return countryFeatures;
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  async function init(hostId) {
    const host = $(hostId);
    if (!host) return;

    if (currentHost === host && globe) {
      resize();
      return;
    }

    if (initializing) return;
    initializing = true;

    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }

    if (globe?.pauseAnimation) globe.pauseAnimation();

    globe = null;
    currentHost = host;
    host.innerHTML = '<div class="globe-loading">Preparing the world atlas…</div>';

    try {
      await ensureLibraries();
      const features = await loadCountries();

      if (!host.isConnected || currentHost !== host) return;

      const countries = window.ArchiveData?.countries || {};
      const numericISO = window.ArchiveData?.numericISO || {};

      const byNumeric = Object.fromEntries(
        Object.entries(numericISO).map(([iso, numeric]) => [numeric, iso])
      );

      const prepared = features.map(feature => {
        const numeric = String(feature.id ?? "").padStart(3, "0");
        const iso = byNumeric[numeric] || null;
        const country = iso ? countries[iso] : null;

        feature.properties = feature.properties || {};
        feature.properties.archiveCode = country ? iso : null;
        feature.properties.archiveName =
          country?.name ||
          feature.properties.name ||
          `Country ${feature.id}`;

        return feature;
      });

      host.innerHTML = "";

      const width = Math.max(260, host.clientWidth);
      const height = Math.max(280, host.clientHeight);

      globe = window.Globe()(host)
        .width(width)
        .height(height)
        .backgroundColor("rgba(0,0,0,0)")
        .globeImageUrl(
          "https://unpkg.com/three-globe/example/img/earth-night.jpg"
        )
        .bumpImageUrl(
          "https://unpkg.com/three-globe/example/img/earth-topology.png"
        )
        .showAtmosphere(true)
        .atmosphereColor("#a98550")
        .atmosphereAltitude(0.13)
        .polygonsData(prepared)
        .polygonAltitude(feature =>
          feature.properties.archiveCode ? 0.012 : 0.002
        )
        .polygonCapColor(feature =>
          feature.properties.archiveCode
            ? "rgba(185,150,98,0.28)"
            : "rgba(70,65,56,0.10)"
        )
        .polygonSideColor(() => "rgba(130,100,60,0.12)")
        .polygonStrokeColor(feature =>
          feature.properties.archiveCode
            ? "#c5a16b"
            : "rgba(150,130,100,0.25)"
        )
        .polygonLabel(feature => `
          <div style="
            padding:9px 12px;
            background:#101214;
            border:1px solid #a98550;
            color:#e8e1d6;
            font:11px Arial;
          ">
            ${escapeHTML(feature.properties.archiveName)}
            ${feature.properties.archiveCode ? " · OPEN COUNTRY DOSSIER" : ""}
          </div>
        `)
        .onPolygonClick(feature => {
          const code = feature.properties.archiveCode;

          if (code) {
            window.dispatchEvent(new CustomEvent(
              "archive:country-selected",
              { detail: { code } }
            ));
          } else {
            window.dispatchEvent(new CustomEvent(
              "archive:country-unavailable",
              { detail: { name: feature.properties.archiveName } }
            ));
          }
        });

      const controls = globe.controls();
      controls.autoRotate = rotating;
      controls.autoRotateSpeed = 0.28;
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.minDistance = 130;
      controls.maxDistance = 420;

      bindRotationButton();

      if (window.ResizeObserver) {
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(host);
      }

      requestAnimationFrame(resize);
    } catch (error) {
      if (currentHost === host) {
        host.innerHTML = `
          <div class="globe-loading">
            The world atlas could not be loaded.
            <br><small>${escapeHTML(error.message)}</small>
          </div>
        `;
      }

      console.error("Archive globe error:", error);
    } finally {
      initializing = false;
    }
  }

  function bindRotationButton() {
    const button = $("globe-auto-rotate");
    if (!button || button.dataset.bound) return;

    button.dataset.bound = "1";
    button.addEventListener("click", () => {
      rotating = !rotating;

      if (globe) {
        globe.controls().autoRotate = rotating;
      }

      button.textContent = rotating
        ? "PAUSE ROTATION"
        : "RESUME ROTATION";
    });
  }

  function resize() {
    if (!globe || !currentHost?.isConnected) return;

    globe
      .width(Math.max(260, currentHost.clientWidth))
      .height(Math.max(260, currentHost.clientHeight));
  }

  window.ArchiveGlobe = Object.freeze({ init, resize });

  document.addEventListener("DOMContentLoaded", () => {
    init("overview-globe-container");
  }, { once: true });

  window.addEventListener("archive:globe-page-open", () => {
    init("globe-container");
  });

  window.addEventListener("archive:overview-open", () => {
    init("overview-globe-container");
  });
})();"use strict";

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
