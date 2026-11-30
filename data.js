'use strict';

(() => {
  const API = {
    nbp: 'https://api.nbp.pl/api',
    coingecko: 'https://api.coingecko.com/api/v3',
    worldbank: 'https://api.worldbank.org/v2'
  };

  const CURRENCIES = [
    'PLN','USD','EUR','GBP','CHF','JPY','CAD',
    'AUD','CZK','SEK','NOK','DKK','HUF'
  ];

  const COUNTRIES = [
    {code:'PL',iso3:'POL',name:'Польша',flag:'🇵🇱'},
    {code:'US',iso3:'USA',name:'США',flag:'🇺🇸'},
    {code:'DE',iso3:'DEU',name:'Германия',flag:'🇩🇪'},
    {code:'FR',iso3:'FRA',name:'Франция',flag:'🇫🇷'},
    {code:'GB',iso3:'GBR',name:'Великобритания',flag:'🇬🇧'},
    {code:'CN',iso3:'CHN',name:'Китай',flag:'🇨🇳'},
    {code:'JP',iso3:'JPN',name:'Япония',flag:'🇯🇵'},
    {code:'IT',iso3:'ITA',name:'Италия',flag:'🇮🇹'},
    {code:'ES',iso3:'ESP',name:'Испания',flag:'🇪🇸'},
    {code:'CA',iso3:'CAN',name:'Канада',flag:'🇨🇦'},
    {code:'CH',iso3:'CHE',name:'Швейцария',flag:'🇨🇭'},
    {code:'IN',iso3:'IND',name:'Индия',flag:'🇮🇳'},
    {code:'BR',iso3:'BRA',name:'Бразилия',flag:'🇧🇷'},
    {code:'AU',iso3:'AUS',name:'Австралия',flag:'🇦🇺'}
  ];

  let cache = {
    fx: null,
    btc: null,
    history: new Map(),
    economy: new Map()
  };

  const timeoutFetch = async (url, ms = 12000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {'Accept': 'application/json'}
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  };

  async function getFx() {
    if (cache.fx && Date.now() - cache.fx.time < 15 * 60 * 1000) {
      return cache.fx.value;
    }

    const [tableA, tableB] = await Promise.all([
      timeoutFetch(`${API.nbp}/exchangerates/tables/A?format=json`),
      timeoutFetch(`${API.nbp}/exchangerates/tables/B?format=json`).catch(() => [])
    ]);

    const rates = {PLN: 1};

    [
      ...(tableA[0]?.rates || []),
      ...(tableB[0]?.rates || [])
    ].forEach(row => {
      rates[row.code] = Number(row.mid);
    });

    cache.fx = {
      time: Date.now(),
      value: {
        rates,
        date: tableA[0]?.effectiveDate || null
      }
    };

    return cache.fx.value;
  }

  async function getGold() {
    const rows = await timeoutFetch(
      `${API.nbp}/cenyzlota/last/1/?format=json`
    );

    return {
      plnPerGram: Number(rows[0]?.cena),
      date: rows[0]?.data
    };
  }

  async function getBitcoin() {
    if (cache.btc && Date.now() - cache.btc.time < 60000) {
      return cache.btc.value;
    }

    const data = await timeoutFetch(
      `${API.coingecko}/simple/price?ids=bitcoin&vs_currencies=usd,pln&include_24hr_change=true`
    );

    const value = data.bitcoin;

    if (!value) {
      throw new Error('Bitcoin price unavailable');
    }

    const result = {
      usd: value.usd,
      pln: value.pln,
      change24h: value.usd_24h_change
    };

    cache.btc = {
      time: Date.now(),
      value: result
    };

    return result;
  }

  async function getBitcoinHistory(days = 30) {
    const key = String(days);
    const old = cache.history.get(key);

    if (old && Date.now() - old.time < 5 * 60 * 1000) {
      return old.value;
    }

    const data = await timeoutFetch(
      `${API.coingecko}/coins/bitcoin/market_chart?vs_currency=usd&days=${encodeURIComponent(days)}&interval=${days === '1' ? 'hourly' : 'daily'}`
    );

    const value = (data.prices || [])
      .map(([time, price]) => ({
        time: Number(time),
        price: Number(price)
      }))
      .filter(point => Number.isFinite(point.price));

    if (!value.length) {
      throw new Error('No historical price points');
    }

    cache.history.set(key, {
      time: Date.now(),
      value
    });

    return value;
  }

  async function getEconomy(code = 'PL') {
    const old = cache.economy.get(code);

    if (old && Date.now() - old.time < 6 * 60 * 60 * 1000) {
      return old.value;
    }

    const indicators = {
      inflation: 'FP.CPI.TOTL.ZG',
      gdp: 'NY.GDP.MKTP.KD.ZG',
      unemployment: 'SL.UEM.TOTL.ZS'
    };

    const pairs = await Promise.all(
      Object.entries(indicators).map(async ([key, id]) => {
        const rows = await timeoutFetch(
          `${API.worldbank}/country/${code}/indicator/${id}?format=json&per_page=12`
        );

        const points = (rows[1] || [])
          .filter(row => row.value !== null)
          .sort((a, b) => Number(b.date) - Number(a.date));

        return [
          key,
          points[0]
            ? {
                value: Number(points[0].value),
                year: Number(points[0].date)
              }
            : null
        ];
      })
    );

    const result = Object.fromEntries(pairs);

    cache.economy.set(code, {
      time: Date.now(),
      value: result
    });

    return result;
  }

  function convert(amount, from, to, fx) {
    const value = Number(amount);

    if (!Number.isFinite(value)) {
      throw new Error('Введите корректную сумму');
    }

    const rates = fx?.rates;

    if (!rates || !rates[from] || !rates[to]) {
      throw new Error('Курс для выбранной валюты недоступен');
    }

    // Курсы НБП указаны в PLN за одну единицу иностранной валюты.
    return value * rates[from] / rates[to];
  }

  function format(value, currency = 'USD', digits = 2) {
    if (!Number.isFinite(Number(value))) {
      return '—';
    }

    try {
      return new Intl.NumberFormat('ru-RU', {
        style: 'currency',
        currency,
        maximumFractionDigits: digits
      }).format(Number(value));
    } catch {
      return `${Number(value).toFixed(digits)} ${currency}`;
    }
  }

  window.ArchiveData = {
    currencies: CURRENCIES,
    countries: COUNTRIES,
    getFx,
    getGold,
    getBitcoin,
    getBitcoinHistory,
    getEconomy,
    convert,
    format
  };
})();
