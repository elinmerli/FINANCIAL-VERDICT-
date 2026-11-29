
(() => {
  const D = () => window.ArchiveData.state;
  const $ = selector => document.querySelector(selector);
  const content = $('#page-content');

  let page = 'overview';
  let currency = 'USD';
  let economyCode = 'USA';

  const titles = {
    overview: 'World overview',
    globe: 'Global atlas',
    currencies: 'Currency registry',
    markets: 'Markets & Bitcoin',
    economy: 'Economic indicators',
    calculators: 'Financial calculators',
    history: 'Historical records',
    exchanges: 'Exchange directory'
  };

  const fmt = (number, digits = 2) => {
    return Number.isFinite(Number(number))
      ? new Intl.NumberFormat('en-US', {
          maximumFractionDigits: digits
        }).format(number)
      : '—';
  };

  const money = (number, from = 'USD') => {
    const value = from === currency
      ? Number(number)
      : window.ArchiveData.convert(
          Number(number),
          from,
          currency
        );

    if (value === null || !Number.isFinite(value)) {
      return '—';
    }

    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'JPY' ? 0 : 2
    }).format(value);
  };

  const metric = (label, value, note = 'REFERENCE DATA') => `
    <div class="metric">
      <div class="metric-label">${label}</div>
      <div class="metric-value">${value}</div>
      <div class="metric-note">${note}</div>
    </div>
  `;

  const panel = (title, body, tag = 'ARCHIVE RECORD') => `
    <div class="panel">
      <div class="panel-title">
        <h3>${title}</h3>
        <span>${tag}</span>
      </div>
      ${body}
    </div>
  `;

  function chart(points, id = 'chart') {
    if (!points?.length) {
      return `
        <div class="empty">
          Historical observations are currently unavailable.
        </div>
      `;
    }

    const values = points
      .map(point => point.price ?? point.value)
      .filter(Number.isFinite);

    if (values.length < 2) {
      return `
        <div class="empty">
          Not enough observations to draw a chart.
        </div>
      `;
    }

    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const width = 700;
    const height = 200;
    const pad = 12;

    const path = values.map((value, index) => {
      const x = pad + index *
        (width - 2 * pad) / (values.length - 1);

      const y = height - pad -
        (value - min) / range * (height - 2 * pad);

      return `${index ? 'L' : 'M'}${x},${y}`;
    }).join(' ');

    return `
      <svg class="chart"
        viewBox="0 0 ${width} ${height}"
        preserveAspectRatio="none">

        <defs>
          <linearGradient id="fill-${id}"
            x1="0" x2="0" y1="0" y2="1">
            <stop offset="0"
              stop-color="#b39a69"
              stop-opacity=".22"/>
            <stop offset="1"
              stop-color="#b39a69"
              stop-opacity="0"/>
          </linearGradient>
        </defs>

        <path
          d="${path} L${width-pad},${height-pad} L${pad},${height-pad} Z"
          fill="url(#fill-${id})"/>

        <path
          d="${path}"
          fill="none"
          stroke="#bda578"
          stroke-width="2"
          vector-effect="non-scaling-stroke"/>
      </svg>
    `;
  }

  function table(headers, rows) {
    return `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              ${headers.map(item => `<th>${item}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${
              rows.length
                ? rows.join('')
                : `<tr>
                    <td colspan="${headers.length}" class="empty">
                      No observations available.
                    </td>
                  </tr>`
            }
          </tbody>
        </table>
      </div>
    `;
  }

  function setPage(next) {
    page = next;

    ArchiveGlobe.destroy();

    document.querySelectorAll('.nav-item').forEach(button => {
      button.classList.toggle(
        'active',
        button.dataset.page === page
      );
    });

    $('#page-title').textContent = titles[page];

    $('#breadcrumb').textContent =
      'THE MONETARY ARCHIVE / ' + page.toUpperCase();

    render();
  }

  function overview() {
    const state = D();
    const btc = state.btc;

    return `
      <div class="kicker">
        GLOBAL FINANCIAL INTELLIGENCE · DAILY EDITION
      </div>

      <div class="section-head">
        <div>
          <h2>Markets at a glance</h2>
          <p>
            Selected reference indicators from public data providers
          </p>
        </div>

        <button class="action" id="refresh">
          REFRESH DATA
        </button>
      </div>

      <div class="metrics">
        ${metric(
          'Bitcoin · USD',
          btc ? money(btc.price, 'USD') : '—',
          btc
            ? `24H ${btc.change >= 0 ? '+' : ''}${fmt(btc.change)}%`
            : 'CoinPaprika feed'
        )}

        ${metric(
          'Gold · PLN / gram',
          state.gold.length
            ? money(state.gold.at(-1).value, 'PLN')
            : '—',
          state.gold.at(-1)?.date || 'NBP reference'
        )}

        ${metric(
          'EUR / USD',
          state.rates ? fmt(state.rates.USD, 4) : '—',
          state.rates?.date || 'Frankfurter reference'
        )}

        ${metric(
          'Bitcoin market cap',
          btc ? money(btc.cap, 'USD') : '—',
          'USD reference value'
        )}
      </div>

      <div class="overview-grid">
        <div>
          ${panel(
            'The world, in motion',
            `
              <div class="globe-frame" id="overview-globe">
                <div class="globe-caption">
                  INTERACTIVE EARTH · DRAG TO ROTATE · SCROLL TO ZOOM
                </div>
              </div>
            `,
            'GLOBAL ATLAS'
          )}

          ${panel(
            'Bitcoin · 30 day record',
            chart(state.btcHistory, 'overview-btc') +
            `
              <div class="muted">
                Source: CoinPaprika · Historical data may be limited
                by provider availability
              </div>
            `,
            'BTC / USD'
          )}
        </div>

        <div>
          ${panel(
            'Economic indicators · United States',
            `
              <div id="overview-economy" class="loading">
                Retrieving World Bank observations…
              </div>
            `,
            'WORLD BANK'
          )}

          ${panel(
            'Gold · latest observations',
            table(
              ['DATE', 'PLN / GRAM', 'DISPLAY VALUE'],
              state.gold.slice(-6).reverse().map(item => `
                <tr>
                  <td>${item.date}</td>
                  <td class="num">${fmt(item.value, 2)} PLN</td>
                  <td class="num">${money(item.value, 'PLN')}</td>
                </tr>
              `)
            ),
            'NATIONAL BANK OF POLAND'
          )}

          ${
            Object.keys(state.errors).length
              ? `
                <div class="notice">
                  Some feeds did not respond:
                  ${Object.keys(state.errors).join(', ')}.
                  Unavailable feeds are shown as dashes.
                </div>
              `
              : ''
          }
        </div>
      </div>
    `;
  }

  async function afterOverview() {
    ArchiveGlobe.mount($('#overview-globe'));

    const data = await ArchiveData.loadEconomy('USA');
    const element = $('#overview-economy');

    if (!element) return;

    element.innerHTML = table(
      ['INDICATOR', 'LATEST', 'YEAR'],
      [
        ['Inflation', data.inflation],
        ['GDP growth', data.gdp],
        ['Unemployment', data.unemployment],
        ['GDP per capita', data.perCapita]
      ].map(([name, value]) => `
        <tr>
          <td>${name}</td>
          <td class="num">
            ${
              value
                ? fmt(value.value, 2) +
                  (name === 'GDP per capita' ? ' USD' : '%')
                : '—'
            }
          </td>
          <td class="num">${value?.year || '—'}</td>
        </tr>
      `)
    );
  }

  function globePage() {
    return `
      <div class="kicker">
        GEOGRAPHIC & ECONOMIC REFERENCE
      </div>

      <div class="section-head">
        <div>
          <h2>World atlas</h2>
          <p>
            Rotate the globe, zoom, and select a country
            for an economic snapshot
          </p>
        </div>

        <span class="pill">3D INTERACTIVE</span>
      </div>

      <div class="panel">
        <div
          class="globe-frame"
          id="atlas-globe"
          style="height:min(62vh,560px)">

          <div class="globe-caption">
            DRAG · ROTATE / SCROLL · ZOOM / CLICK · COUNTRY PROFILE
          </div>
        </div>

        <div id="country-profile" class="notice">
          Select a country on the globe. Country indicators are
          retrieved from the World Bank where available.
        </div>
      </div>
    `;
  }

  function currencies() {
    const rates = D().rates || {};

    const rows = Object.entries(rates)
      .filter(([code]) => code !== 'EUR')
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([code, rate]) => `
        <tr>
          <td>${code}</td>
          <td class="num">${fmt(rate, 5)}</td>
          <td class="num">${money(1 / rate, 'EUR')}</td>
        </tr>
      `);

    return `
      <div class="kicker">FOREIGN EXCHANGE REFERENCE</div>

      <div class="section-head">
        <div>
          <h2>Currency registry</h2>
          <p>
            Reference rates published by Frankfurter · base EUR
          </p>
        </div>

        <span class="pill">
          ${D().rates?.date || 'FEED UNAVAILABLE'}
        </span>
      </div>

      <div class="two-col">
        <div class="panel">
          <div class="panel-title">
            <h3>Currency converter</h3>
            <span>CALCULATOR</span>
          </div>

          <div class="form-grid">
            <div class="field">
              <label>AMOUNT</label>
              <input id="convert-amount" type="number" value="100" min="0">
            </div>

            <div class="field">
              <label>FROM</label>
              <select id="convert-from">
                ${
                  Object.keys(rates).sort().map(code => `
                    <option ${code === 'EUR' ? 'selected' : ''}>
                      ${code}
                    </option>
                  `).join('')
                }
              </select>
            </div>

            <div class="field">
              <label>TO</label>
              <select id="convert-to">
                ${
                  Object.keys(rates).sort().map(code => `
                    <option ${code === currency ? 'selected' : ''}>
                      ${code}
                    </option>
                  `).join('')
                }
              </select>
            </div>
          </div>

          <div class="result" id="convert-result">—</div>
        </div>

        <div class="panel">
          <div class="panel-title">
            <h3>Reference notes</h3>
            <span>DATA POLICY</span>
          </div>

          <p class="muted">
            Rates are informational reference rates, not executable
            trading prices. Currency availability depends on the
            provider's published list.
          </p>
        </div>
      </div>

      <div class="section-head">
        <div><h2>Available currencies</h2></div>
      </div>

      ${table(['CODE', 'UNITS PER EUR', ''], rows)}
    `;
  }

  function markets() {
    const bitcoin = D().btc;

    return `
      <div class="kicker">DIGITAL ASSET REFERENCE</div>

      <div class="section-head">
        <div>
          <h2>Markets & Bitcoin</h2>
          <p>
            Public market snapshot. Values are informational,
            not investment recommendations.
          </p>
        </div>
      </div>

      <div class="metrics">
        ${metric(
          'Bitcoin price',
          bitcoin ? money(bitcoin.price, 'USD') : '—',
          'BTC / USD'
        )}

        ${metric(
          '24 hour change',
          bitcoin
            ? `${bitcoin.change >= 0 ? '+' : ''}${fmt(bitcoin.change)}%`
            : '—',
          bitcoin ? 'CoinPaprika' : 'Feed unavailable'
        )}

        ${metric(
          'Market capitalisation',
          bitcoin ? money(bitcoin.cap, 'USD') : '—',
          'USD'
        )}

        ${metric(
          '24 hour volume',
          bitcoin ? money(bitcoin.volume, 'USD') : '—',
          'USD'
        )}
      </div>

      <div class="section-head">
        <div>
          <h2>Bitcoin price history</h2>
          <p>
            Daily closing observations, latest 30 days when supplied
          </p>
        </div>
      </div>

      ${panel(
        'BTC / USD',
        chart(D().btcHistory, 'market-btc') +
        `
          <div class="muted">
            Source: CoinPaprika historical endpoint.
            A missing chart means the provider did not return
            historical observations.
          </div>
        `,
        'HISTORICAL SERIES'
      )}
    `;
  }

  function economy() {
    const countries = [
      ['USA', 'United States'],
      ['POL', 'Poland'],
      ['GBR', 'United Kingdom'],
      ['DEU', 'Germany'],
      ['FRA', 'France'],
      ['JPN', 'Japan'],
      ['CHN', 'China'],
      ['IND', 'India'],
      ['CAN', 'Canada'],
      ['AUS', 'Australia'],
      ['BRA', 'Brazil'],
      ['ITA', 'Italy'],
      ['ESP', 'Spain'],
      ['CHE', 'Switzerland'],
      ['NOR', 'Norway']
    ];

    return `
      <div class="kicker">MACROECONOMIC DATABASE</div>

      <div class="section-head">
        <div>
          <h2>Economic indicators</h2>
          <p>
            World Bank annual indicators · latest available observation
          </p>
        </div>

        <select id="economy-country" class="country-select">
          ${
            countries.map(([code, name]) => `
              <option value="${code}"
                ${code === economyCode ? 'selected' : ''}>
                ${name}
              </option>
            `).join('')
          }
        </select>
      </div>

      <div id="economy-results" class="loading">
        Loading country observations…
      </div>
    `;
  }

  async function afterEconomy() {
    const data = await ArchiveData.loadEconomy(economyCode);
    const element = $('#economy-results');

    if (!element) return;

    element.innerHTML = `
      <div class="metrics">
        ${metric(
          'Inflation',
          data.inflation
            ? fmt(data.inflation.value) + '%'
            : '—',
          data.inflation?.year || 'No observation'
        )}

        ${metric(
          'GDP growth',
          data.gdp
            ? fmt(data.gdp.value) + '%'
            : '—',
          data.gdp?.year || 'No observation'
        )}

        ${metric(
          'Unemployment',
          data.unemployment
            ? fmt(data.unemployment.value) + '%'
            : '—',
          data.unemployment?.year || 'No observation'
        )}

        ${metric(
          'GDP per capita',
          data.perCapita
            ? money(data.perCapita.value, 'USD')
            : '—',
          data.perCapita?.year || 'No observation'
        )}
      </div>

      <div class="notice">
        Source: World Bank Open Data. Indicators are annual
        and may refer to different latest years.
      </div>
    `;
  }

  function calculators() {
    return `
      <div class="kicker">REFERENCE CALCULATIONS</div>

      <div class="section-head">
        <div>
          <h2>Financial calculators</h2>
          <p>
            Explore conversions, compound growth and inflation scenarios
          </p>
        </div>
      </div>

      <div class="two-col">
        <div class="panel">
          <div class="panel-title">
            <h3>Compound interest</h3>
            <span>GROWTH MODEL</span>
          </div>

          <div class="form-grid">
            <div class="field">
              <label>STARTING AMOUNT</label>
              <input id="principal" type="number" value="1000">
            </div>

            <div class="field">
              <label>ANNUAL RATE (%)</label>
              <input id="rate" type="number" value="5" step="0.1">
            </div>

            <div class="field">
              <label>YEARS</label>
              <input id="years" type="number" value="10">
            </div>

            <div class="field">
              <label>COMPOUNDING / YEAR</label>
              <select id="frequency">
                <option value="1">Annually</option>
                <option value="4">Quarterly</option>
                <option value="12" selected>Monthly</option>
              </select>
            </div>
          </div>

          <div class="result" id="compound-result">—</div>
        </div>

        <div class="panel">
          <div class="panel-title">
            <h3>Inflation impact</h3>
            <span>PURCHASING POWER</span>
          </div>

          <div class="form-grid">
            <div class="field">
              <label>CURRENT COST</label>
              <input id="cost" type="number" value="100">
            </div>

            <div class="field">
              <label>ANNUAL INFLATION (%)</label>
              <input id="inflation-rate" type="number" value="3">
            </div>

            <div class="field">
              <label>YEARS</label>
              <input id="inflation-years" type="number" value="5">
            </div>
          </div>

          <div class="result" id="inflation-result">—</div>
        </div>
      </div>

      <div class="notice">
        These are mathematical scenarios, not forecasts.
        Actual returns, inflation and fees can differ.
      </div>
    `;
  }

  function history() {
    const gold = D().gold;
    const bitcoin = D().btcHistory;

    return `
      <div class="kicker">PRESERVED OBSERVATIONS</div>

      <div class="section-head">
        <div>
          <h2>Historical records</h2>
          <p>
            Available historical series from connected public sources
          </p>
        </div>
      </div>

      <div class="two-col">
        ${panel(
          'Gold · Poland',
          chart(
            gold.map(item => ({ value: item.value })),
            'gold-hist'
          ) +
          table(
            ['DATE', 'PRICE'],
            gold.slice().reverse().map(item => `
              <tr>
                <td>${item.date}</td>
                <td class="num">${fmt(item.value, 2)} PLN / g</td>
              </tr>
            `)
          ),
          'NBP'
        )}

        ${panel(
          'Bitcoin · USD',
          chart(bitcoin, 'btc-hist') +
          table(
            ['DATE', 'CLOSE'],
            bitcoin.slice().reverse().slice(0, 12).map(item => `
              <tr>
                <td>${String(item.date).slice(0, 10)}</td>
                <td class="num">${money(item.price, 'USD')}</td>
              </tr>
            `)
          ),
          'COINPAPRIKA'
        )}
      </div>
    `;
  }

  function exchanges() {
    const records = [
      ['New York Stock Exchange', 'United States · Equities', 'https://www.nyse.com'],
      ['Nasdaq', 'United States · Equities & technology listings', 'https://www.nasdaq.com'],
      ['London Stock Exchange', 'United Kingdom · Equities', 'https://www.londonstockexchange.com'],
      ['Deutsche Börse', 'Germany · Equities & derivatives', 'https://www.deutsche-boerse.com'],
      ['Tokyo Stock Exchange', 'Japan · Equities', 'https://www.jpx.co.jp'],
      ['Warsaw Stock Exchange', 'Poland · Equities', 'https://www.gpw.pl'],
      ['Coinbase Exchange', 'Digital assets', 'https://www.coinbase.com/exchange'],
      ['Kraken', 'Digital assets', 'https://www.kraken.com']
    ];

    return `
      <div class="kicker">REFERENCE DIRECTORY</div>

      <div class="section-head">
        <div>
          <h2>Exchange directory</h2>
          <p>
            Selected public exchange websites. This is a directory,
            not a live trading connection.
          </p>
        </div>
      </div>

      <div class="record-grid">
        ${
          records.map(([name, description, url]) => `
            <article class="record">
              <h3>${name}</h3>
              <p>${description}</p>
              <a href="${url}" target="_blank" rel="noopener">
                VISIT OFFICIAL SITE ↗
              </a>
            </article>
          `).join('')
        }
      </div>
    `;
  }

  function render() {
    let html = '';

    switch (page) {
      case 'overview':
        html = overview();
        break;

      case 'globe':
        html = globePage();
        break;

      case 'currencies':
        html = currencies();
        break;

      case 'markets':
        html = markets();
        break;

      case 'economy':
        html = economy();
        break;

      case 'calculators':
        html = calculators();
        break;

      case 'history':
        html = history();
        break;

      case 'exchanges':
        html = exchanges();
        break;
    }

    content.innerHTML = html;

    bind();

    if (page === 'overview') {
      afterOverview();
    }

    if (page === 'globe') {
      ArchiveGlobe.mount(
        $('#atlas-globe'),
        async name => {
          const element = $('#country-profile');

          element.textContent =
            `${name} selected. Retrieving country indicators…`;

          const map = {
            'United States': 'USA',
            'Poland': 'POL',
            'United Kingdom': 'GBR',
            'Germany': 'DEU',
            'France': 'FRA',
            'Japan': 'JPN',
            'China': 'CHN',
            'India': 'IND',
            'Canada': 'CAN',
            'Australia': 'AUS',
            'Brazil': 'BRA',
            'Italy': 'ITA',
            'Spain': 'ESP',
            'Switzerland': 'CHE',
            'Norway': 'NOR'
          };

          const code = map[name];

          if (!code) {
            element.textContent =
              `${name}: country boundary selected. ` +
              'World Bank profile mapping is not configured for this country yet.';
            return;
          }

          const data = await ArchiveData.loadEconomy(code);

          element.innerHTML = `
            <b>${name}</b> ·
            Inflation:
            ${data.inflation
              ? fmt(data.inflation.value) + '% (' + data.inflation.year + ')'
              : '—'
            } ·
            GDP growth:
            ${data.gdp
              ? fmt(data.gdp.value) + '% (' + data.gdp.year + ')'
              : '—'
            } ·
            Unemployment:
            ${data.unemployment
              ? fmt(data.unemployment.value) + '%'
              : '—'
            }
          `;
        }
      );
    }

    if (page === 'economy') {
      afterEconomy();
    }
  }

  function bind() {
    const refreshButton = $('#refresh');

    if (refreshButton) {
      refreshButton.onclick = async () => {
        refreshButton.textContent = 'UPDATING…';
        await ArchiveData.refresh();
        render();
      };
    }

    const countrySelect = $('#economy-country');

    if (countrySelect) {
      countrySelect.onchange = () => {
        economyCode = countrySelect.value;
        afterEconomy();
      };
    }

    const amount = $('#convert-amount');
    const from = $('#convert-from');
    const to = $('#convert-to');

    if (amount && from && to) {
      const calculate = () => {
        const value = ArchiveData.convert(
          Number(amount.value),
          from.value,
          to.value
        );

        $('#convert-result').textContent =
          value === null
            ? 'Rate unavailable'
            : new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: to.value,
                maximumFractionDigits: 4
              }).format(value);
      };

      [amount, from, to].forEach(element => {
        element.oninput = calculate;
      });

      calculate();
    }

    const ids = [
      'principal',
      'rate',
      'years',
      'frequency',
      'cost',
      'inflation-rate',
      'inflation-years'
    ];

    if (ids.some(id => $('#' + id))) {
      const calculate = () => {
        const principal = Number($('#principal').value);
        const rate = Number($('#rate').value) / 100;
        const years = Number($('#years').value);
        const frequency = Number($('#frequency').value);

        const compound =
          principal *
          Math.pow(
            1 + rate / frequency,
            frequency * years
          );

        $('#compound-result').textContent =
          new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency
          }).format(compound);

        const cost = Number($('#cost').value);
        const inflationRate =
          Number($('#inflation-rate').value) / 100;
        const inflationYears =
          Number($('#inflation-years').value);

        const futureCost =
          cost * Math.pow(
            1 + inflationRate,
            inflationYears
          );

        $('#inflation-result').textContent =
          new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency
          }).format(futureCost);
      };

      ids.forEach(id => {
        $('#' + id)?.addEventListener('input', calculate);
      });

      calculate();
    }
  }

  document.querySelectorAll('.nav-item').forEach(button => {
    button.addEventListener('click', () => {
      setPage(button.dataset.page);
    });
  });

  $('#display-currency').addEventListener('change', event => {
    currency = event.target.value;
    render();
  });

  ArchiveData.refresh().then(() => {
    render();
  });
})();
