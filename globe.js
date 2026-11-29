
(() => {
  let instance = null;
  let resizeObserver = null;
  let loading = false;

  const WORLD =
    'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';

  function showMessage(element, title, body) {
    element.innerHTML = `
      <div class="globe-error">
        <div>
          <strong>${title}</strong>
          ${body}
        </div>
      </div>
    `;
  }

  async function mount(container, onCountry) {
    if (!container || loading) return;

    destroy();
    loading = true;

    container.innerHTML = `
      <div class="globe-error">
        Loading world atlas…
      </div>
    `;

    try {
      if (typeof window.Globe !== 'function') {
        throw new Error(
          '3D globe library did not load. Check internet or CDN access.'
        );
      }

      if (!window.topojson) {
        throw new Error(
          'Map geometry library did not load.'
        );
      }

      const response = await fetch(WORLD);

      if (!response.ok) {
        throw new Error(
          'World map data unavailable: HTTP ' + response.status
        );
      }

      const topology = await response.json();

      const countries = window.topojson.feature(
        topology,
        topology.objects.countries
      ).features;

      container.innerHTML = '';

      instance = window.Globe()(container)
        .width(container.clientWidth)
        .height(container.clientHeight)
        .backgroundColor('rgba(0,0,0,0)')
        .showAtmosphere(true)
        .atmosphereColor('#8e805e')
        .atmosphereAltitude(0.13)
        .globeImageUrl(
          'https://unpkg.com/three-globe/example/img/earth-night.jpg'
        )
        .polygonsData(countries)
        .polygonCapColor(
          () => 'rgba(177,151,99,0.12)'
        )
        .polygonSideColor(
          () => 'rgba(0,0,0,0.12)'
        )
        .polygonStrokeColor(
          () => 'rgba(190,171,127,0.42)'
        )
        .polygonAltitude(0.008)
        .onPolygonClick(country => {
          if (typeof onCountry === 'function') {
            onCountry(
              country.properties?.name || 'Unknown'
            );
          }
        })
        .onPolygonHover(country => {
          container.style.cursor = country
            ? 'pointer'
            : 'grab';
        });

      instance.controls().autoRotate = true;
      instance.controls().autoRotateSpeed = 0.35;
      instance.controls().enableDamping = true;

      instance.pointOfView(
        {
          lat: 18,
          lng: 8,
          altitude: 2.35
        },
        0
      );

      resizeObserver = new ResizeObserver(() => {
        if (instance) {
          instance
            .width(container.clientWidth)
            .height(container.clientHeight);
        }
      });

      resizeObserver.observe(container);

    } catch (error) {
      showMessage(
        container,
        'Atlas unavailable',
        error.message +
        ' The rest of the archive remains available.'
      );
    } finally {
      loading = false;
    }
  }

  function destroy() {
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }

    if (instance) {
      try {
        instance._destructor?.();
      } catch (error) {
        console.warn('Globe cleanup:', error);
      }

      instance = null;
    }
  }

  window.ArchiveGlobe = {
    mount,
    destroy
  };
})();
