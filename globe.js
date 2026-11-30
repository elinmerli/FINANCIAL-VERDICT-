'use strict';

(() => {
  let heroInstance = null;
  let atlasInstance = null;
  let worldFeatures = null;

  const GOLD = '#d9a64f';

  async function loadWorld() {
    if (worldFeatures) {
      return worldFeatures;
    }

    const response = await fetch(
      'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json'
    );

    if (!response.ok) {
      throw new Error('Не удалось загрузить географические данные');
    }

    const topology = await response.json();

    if (!window.topojson) {
      throw new Error('TopoJSON library unavailable');
    }

    worldFeatures = topojson.feature(
      topology,
      topology.objects.countries
    ).features;

    return worldFeatures;
  }

  function makeGlobe(container, {interactive = false} = {}) {
    if (typeof window.Globe !== 'function') {
      throw new Error('Globe library unavailable');
    }

    const width = container.clientWidth || 600;
    const height = container.clientHeight || 420;

    const instance = window.Globe()(container)
      .width(width)
      .height(height)
      .backgroundColor('rgba(0,0,0,0)')
      .showAtmosphere(true)
      .atmosphereColor('#b67a2b')
      .atmosphereAltitude(0.18)
      .globeImageUrl(
        'https://unpkg.com/three-globe/example/img/earth-night.jpg'
      )
      .bumpImageUrl(
        'https://unpkg.com/three-globe/example/img/earth-topology.png'
      )
      .showGraticules(true)
      .graticuleColor(() => 'rgba(220,166,79,.23)')
      .pointOfView({
        lat: 25,
        lng: 12,
        altitude: 2.1
      }, 0);

    if (interactive) {
      instance
        .enablePointerInteraction(true)
        .onGlobeClick(({lat, lng}) => {
          const code = nearestCountry(lat, lng);

          if (code) {
            window.dispatchEvent(
              new CustomEvent('archive:country-selected', {
                detail: {code}
              })
            );
          }
        });
    } else {
      instance
        .enablePointerInteraction(false)
        .controls()
        .autoRotate = true;
    }

    const resize = () => {
      if (container.isConnected) {
        instance
          .width(container.clientWidth || width)
          .height(container.clientHeight || height);
      }
    };

    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(resize);
      observer.observe(container);
      instance.__observer = observer;
    }

    return instance;
  }

  // Приблизительное определение страны по координатам.
  function nearestCountry(lat, lng) {
    const spots = [
      ['US',39,-98],
      ['CA',57,-105],
      ['BR',-10,-52],
      ['GB',54,-2],
      ['FR',46,2],
      ['DE',51,10],
      ['PL',52,19],
      ['ES',40,-4],
      ['IT',42,12],
      ['CN',35,103],
      ['JP',36,138],
      ['IN',22,79],
      ['AU',-25,134],
      ['CH',47,8]
    ];

    let best = null;
    let dist = Infinity;

    for (const [code, a, b] of spots) {
      const d =
        (lat - a) ** 2 +
        Math.cos(lat * Math.PI / 180) ** 2 *
        (lng - b) ** 2;

      if (d < dist) {
        dist = d;
        best = code;
      }
    }

    return dist < 850 ? best : null;
  }

  async function initHero() {
    const el = document.getElementById('hero-globe');

    if (!el || heroInstance) {
      return;
    }

    try {
      heroInstance = makeGlobe(el);
    } catch (error) {
      el.innerHTML = '<div class="globe-fallback">◎</div>';
      console.warn(error);
    }
  }

  async function initAtlas() {
    const el = document.getElementById('atlas-globe');

    if (!el || atlasInstance) {
      return;
    }

    try {
      await loadWorld();

      atlasInstance = makeGlobe(el, {
        interactive: true
      });

      atlasInstance
        .polygonsData(worldFeatures)
        .polygonAltitude(0.008)
        .polygonCapColor(() => 'rgba(174,119,42,.18)')
        .polygonSideColor(() => 'rgba(193,145,67,.18)')
        .polygonStrokeColor(() => 'rgba(221,177,96,.5)')
        .onPolygonClick(feature => {
          const code = codeFromFeature(feature);

          if (code) {
            window.dispatchEvent(
              new CustomEvent('archive:country-selected', {
                detail: {code}
              })
            );
          }
        });

    } catch (error) {
      el.innerHTML = `
        <div class="globe-fallback">
          Глобус временно недоступен
          <br>
          <small>Проверьте подключение к интернету</small>
        </div>
      `;

      console.error(error);
    }
  }

  function codeFromFeature(feature) {
    const id = String(feature?.id || '').padStart(3, '0');

    const map = {
      '616':'PL',
      '840':'US',
      '276':'DE',
      '250':'FR',
      '826':'GB',
      '156':'CN',
      '392':'JP',
      '380':'IT',
      '724':'ES',
      '124':'CA',
      '756':'CH',
      '356':'IN',
      '076':'BR',
      '036':'AU'
    };

    return map[id] || null;
  }

  window.ArchiveGlobe = {
    initHero,
    initAtlas,

    resize() {
      [heroInstance, atlasInstance].forEach(globe => {
        if (globe) {
          globe.width(globe.width()).height(globe.height());
        }
      });
    }
  };

  window.addEventListener('archive:open-atlas', initAtlas);

  window.addEventListener('resize', () => {
    window.ArchiveGlobe.resize();
  });

  document.addEventListener('DOMContentLoaded', initHero);
})();
