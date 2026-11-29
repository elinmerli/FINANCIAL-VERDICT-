
(() => {
  const API = {
    rates: 'https://api.frankfurter.dev/v1/latest?base=EUR',
    gold: 'https://api.nbp.pl/api/cenyzlota/last/30/?format=json',
    btc: 'https://api.coinpaprika.com/v1/tickers/btc-bitcoin?quotes=USD',
    btcHistory: 'https://api.coinpaprika.com/v1/coins/btc-bitcoin/ohlcv/historical?start=',
    world: 'https://api.worldbank.org/v2/country'
  };

  const state = {
    rates: null,
    gold: [],
    btc: null,
    btcHistory: [],
    errors: {},
    loadedAt: null
  };

  async function get(url, key) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);

    try {
      const response = await fetch(url, {
        signal: ctrl.signal,
        headers: { Accept: 'application/json' }
      });

      if (!response.ok) {
        throw new Error('HTTP ' + response.status);
      }

      return await response.json();
    } catch (error) {
      state.errors[key] = error.message;
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function loadRates() {
    const data = await get(API.rates, 'rates');

    if (data?.rates) {
      state.rates = {
        ...data.rates,
        EUR: 1,
        date: data.date
      };
    }

    return state.rates;
  }

  async function loadGold() {
    const data = await get(API.gold, 'gold');

    if (Array.isArray(data)) {
      state.gold = data.map(item => ({
        date: item.data,
        value: Number(item.cena)
      }));
    }

    return state.gold;
  }

  async function loadBitcoin() {
    const data = await get(API.btc, 'bitcoin');

    if (data?.quotes?.USD) {
      state.btc = {
        price: Number(data.quotes.USD.price),
        change: Number(data.quotes.USD.percent_change_24h),
        cap: Number(data.quotes.USD.market_cap),
        volume: Number(data.quotes.USD.volume_24h),
        name: data.name
      };
    }

    return state.btc;
  }

  async function loadBitcoinHistory() {
    const from = new Date(
      Date.now() - 30 * 86400000
    ).toISOString().slice(0, 10);

    const data = await get(
      API.btcHistory + from,
      'bitcoinHistory'
    );

    if (Array.isArray(data)) {
      state.btcHistory = data
        .map(item => ({
          date: item.time_open,
          price: Number(item.close)
        }))
        .filter(item => Number.isFinite(item.price));
    }

    return state.btcHistory;
  }

  async function loadEconomy(code = 'USA') {
    const indicators = {
      inflation: 'FP.CPI.TOTL.ZG',
      gdp: 'NY.GDP.MKTP.KD.ZG',
      unemployment: 'SL.UEM.TOTL.ZS',
      perCapita: 'NY.GDP.PCAP.CD'
    };

    const output = {};

    await Promise.all(
      Object.entries(indicators).map(async ([key, indicator]) => {
        const data = await get(
          `${API.world}/${code}/indicator/${indicator}?format=json&per_page=8`,
          `${code}_${key}`
        );

        const rows = Array.isArray(data?.[1])
          ? data[1].filter(item => item.value !== null)
          : [];

        output[key] = rows[0]
          ? {
              value: Number(rows[0].value),
              year: rows[0].date
            }
          : null;
      })
    );

    return output;
  }

  async function refresh() {
    state.errors = {};

    await Promise.all([
      loadRates(),
      loadGold(),
      loadBitcoin(),
      loadBitcoinHistory()
    ]);

    state.loadedAt = new Date();

    return state;
  }

  function convert(amount, from, to) {
    if (!state.rates || !Number.isFinite(Number(amount))) {
      return null;
    }

    const fromRate = from === 'EUR' ? 1 : state.rates[from];
    const toRate = to === 'EUR' ? 1 : state.rates[to];

    if (!fromRate || !toRate) {
      return null;
    }

    return Number(amount) / fromRate * toRate;
  }

  window.ArchiveData = {
    state,
    refresh,
    loadEconomy,
    convert
  };
})();
