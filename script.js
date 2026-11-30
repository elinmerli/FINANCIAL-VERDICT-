'use strict';

(() => {
  const $ = id => document.getElementById(id);

  const fmt = (n, d = 2) =>
    Number.isFinite(Number(n))
      ? new Intl.NumberFormat('ru-RU', {
          minimumFractionDigits: d,
          maximumFractionDigits: d
        }).format(Number(n))
      : '—';

  let fx = null;
  let btc = null;
  let currentDays = 30;

  const names = {
    overview: 'Главная',
    globe: 'Глобус',
    inflation: 'Инфляция',
    calculator: 'Калькулятор',
    archive: 'Архив'
  };

  function toast(message) {
    const el = $('toast');
    if (!el) return;

    el.textContent = message;
    el.classList.add('show');

    clearTimeout(toast.timer);

    toast.timer = setTimeout(
      () => el.classList.remove('show'),
      3200
    );
  }

  function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
  }

  function navigate(page) {
    if (!names[page]) return;

    document.querySelectorAll('.page-view').forEach(el => {
      el.classList.toggle(
        'active',
        el.id === `page-${page}`
      );
    });

    document.querySelectorAll('[data-page]').forEach(el => {
      el.classList.toggle(
        'active',
        el.dataset.page === page
      );
    });

    document.title =
      `${names[page]} — The Monetary Archive`;

    if (page === 'globe') {
      window.dispatchEvent(
        new Event('archive:open-atlas')
      );
    }

    if (page === 'archive') {
      renderArchive();
    }

    $('sidebar')?.classList.remove('open');

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  }

  function updateClock() {
    const now = new Date();

    setText(
      'clock',
      now.toLocaleTimeString('ru-RU')
    );

    const small = $('clock')?.querySelector('small');

    if (small) {
      small.textContent =
        now.toLocaleDateString('ru-RU');
    }
  }

  function fillCurrencySelects() {
    const opts = ArchiveData.currencies
      .map(c => `<option value="${c}">${c}</option>`)
      .join('');

    [
      'convert-from',
      'convert-to',
      'calc-from',
      'calc-to'
    ].forEach(id => {
      const el = $(id);

      if (el) {
        el.innerHTML = opts;
      }
    });

    $('convert-from').value = 'USD';
    $('convert-to').value = 'PLN';

    $('calc-from').value = 'USD';
    $('calc-to').value = 'PLN';
  }

  function doConvert(
    amountId,
    fromId,
    toId,
    resultId
  ) {
    try {
      if (!fx) {
        throw new Error('Курсы ещё загружаются');
      }

      const value = ArchiveData.convert(
        $(amountId).value,
        $(fromId).value,
        $(toId).value,
        fx
      );

      setText(resultId, fmt(value, 2));

      return value;

    } catch (error) {
      setText(resultId, '—');

      if (error.message) {
        toast(error.message);
      }

      return null;
    }
  }

  async function loadMarket() {
    const results = await Promise.allSettled([
      ArchiveData.getFx(),
      ArchiveData.getGold(),
      ArchiveData.getBitcoin()
    ]);

    // Валюты
    if (results[0].status === 'fulfilled') {
      fx = results[0].value;

      const r = fx.rates;

      ['USD', 'EUR', 'GBP'].forEach(c => {
        const id = {
          USD: 'hero-usd',
          EUR: 'hero-eur',
          GBP: 'hero-gbp'
        }[c];

        setText(
          id,
          r[c] ? fmt(r[c]) : '—'
        );
      });

      setText(
        'top-eur',
        r.EUR ? fmt(r.EUR) + ' PLN' : '—'
      );

      setText(
        'convert-note',
        `Курсы НБП · ${fx.date || 'дата не указана'}`
      );

      doConvert(
        'convert-amount',
        'convert-from',
        'convert-to',
        'convert-result'
      );

    } else {
      setText('top-eur', 'Нет данных');
      setText(
        'convert-note',
        'Не удалось получить курсы НБП'
      );
    }

    // Золото
    if (results[1].status === 'fulfilled') {
      const g = results[1].value;

      setText(
        'top-gold',
        fmt(g.plnPerGram) + ' PLN/г'
      );

    } else {
      setText('top-gold', 'Нет данных');
    }

    // Bitcoin
    if (results[2].status === 'fulfilled') {
      btc = results[2].value;

      setText(
        'top-btc',
        fmt(btc.usd) + ' USD'
      );

      setText(
        'hero-btc',
        fmt(btc.usd)
      );

      setText(
        'btc-current',
        fmt(btc.usd) + ' USD'
      );

      setText(
        'btc-change',
        `${btc.change24h >= 0 ? '+' : ''}${fmt(btc.change24h)}% за 24ч`
      );

      $('btc-change').className =
        btc.change24h >= 0
          ? 'positive'
          : 'negative';

      setText(
        'hero-btc-change',
        `${btc.change24h >= 0 ? '▲' : '▼'} ${fmt(Math.abs(btc.change24h))}%`
      );

      $('hero-btc-change').className =
        btc.change24h >= 0
          ? 'positive'
          : 'negative';

    } else {
      setText('top-btc', 'Нет данных');
      setText('hero-btc', '—');
      setText('btc-current', 'Нет данных');
      setText(
        'btc-note',
        'CoinGecko временно не отвечает'
      );
    }
  }

  function drawChart(points) {
    const canvas = $('btc-chart');

    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();

    const ratio = window.devicePixelRatio || 1;

    canvas.width = Math.max(
      300,
      Math.round(rect.width * ratio)
    );

    canvas.height = Math.max(
      140,
      Math.round(rect.height * ratio)
    );

    ctx.scale(ratio, ratio);

    const w = rect.width;
    const h = rect.height;

    ctx.clearRect(0, 0, w, h);

    if (!points?.length) {
      ctx.fillStyle = '#a58e67';
      ctx.font = '12px Inter';
      ctx.fillText(
        'История временно недоступна',
        12,
        25
      );
      return;
    }

    const values = points.map(p => p.price);

    const min = Math.min(...values);
    const max = Math.max(...values);

    const pad = {
      l: 38,
      r: 8,
      t: 12,
      b: 25
    };

    const x = i =>
      pad.l +
      i / (points.length - 1 || 1) *
      (w - pad.l - pad.r);

    const y = v =>
      pad.t +
      (max === min
        ? 0.5
        : (max - v) / (max - min)) *
      (h - pad.t - pad.b);

    // Горизонтальные линии
    ctx.strokeStyle = 'rgba(190,143,69,.2)';
    ctx.lineWidth = 1;
    ctx.font = '10px Inter';
    ctx.fillStyle = '#b49b71';

    for (let i = 0; i < 4; i++) {
      const yy =
        pad.t +
        i * (h - pad.t - pad.b) / 3;

      ctx.beginPath();
      ctx.moveTo(pad.l, yy);
      ctx.lineTo(w - pad.r, yy);
      ctx.stroke();

      const val =
        max - (max - min) * i / 3;

      ctx.fillText(
        (val / 1000).toFixed(1) + 'k',
        2,
        yy + 3
      );
    }

    // Заливка графика
    const gradient = ctx.createLinearGradient(
      0,
      pad.t,
      0,
      h
    );

    gradient.addColorStop(
      0,
      'rgba(219,166,80,.34)'
    );

    gradient.addColorStop(
      1,
      'rgba(219,166,80,0)'
    );

    ctx.beginPath();

    points.forEach((p, i) => {
      if (i) {
        ctx.lineTo(x(i), y(p.price));
      } else {
        ctx.moveTo(x(i), y(p.price));
      }
    });

    ctx.lineTo(
      x(points.length - 1),
      h - pad.b
    );

    ctx.lineTo(
      x(0),
      h - pad.b
    );

    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // Линия графика
    ctx.beginPath();

    points.forEach((p, i) => {
      if (i) {
        ctx.lineTo(x(i), y(p.price));
      } else {
        ctx.moveTo(x(i), y(p.price));
      }
    });

    ctx.strokeStyle = '#e7b65f';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#d99c3e';
    ctx.shadowBlur = 7;

    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#b49b71';
    ctx.font = '10px Inter';

    const labels = 3;

    for (let i = 0; i < labels; i++) {
      const index = Math.round(
        i * (points.length - 1) / (labels - 1)
      );

      ctx.fillText(
        new Date(points[index].time)
          .toLocaleDateString('ru-RU', {
            day: '2-digit',
            month: '2-digit'
          }),
        x(index) - 14,
        h - 6
      );
    }
  }

  async function loadChart(days = currentDays) {
    currentDays = days;

    document
      .querySelectorAll('#btc-periods button')
      .forEach(b => {
        b.classList.toggle(
          'selected',
          b.dataset.days === String(days)
        );
      });

    setText(
      'btc-note',
      'Загрузка исторических данных CoinGecko…'
    );

    try {
      const points =
        await ArchiveData.getBitcoinHistory(days);

      drawChart(points);

      setText(
        'btc-note',
        `CoinGecko · ${points.length} точек · ${new Date(points[0].time).toLocaleDateString('ru-RU')} — ${new Date(points.at(-1).time).toLocaleDateString('ru-RU')}`
      );

    } catch (error) {
      drawChart([]);

      setText(
        'btc-note',
        `История недоступна: ${error.message}`
      );
    }
  }

  async function loadEconomy(code = 'PL') {
    try {
      const data = await ArchiveData.getEconomy(code);

      const set = (key, id) => {
        const item = data[key];

        setText(
          id,
          item ? `${fmt(item.value)}%` : 'Нет данных'
        );
      };

      set('inflation', 'economy-inflation');
      set('gdp', 'economy-gdp');
      set('unemployment', 'economy-unemployment');

      const country = ArchiveData.countries.find(
        c => c.code === code
      );

      setText(
        'economy-note',
        `${country?.name || code} · последние опубликованные данные World Bank`
      );

      if ($('large-indicators')) {
        const labels = [
          ['Инфляция', data.inflation],
          ['Рост ВВП', data.gdp],
          ['Безработица', data.unemployment]
        ];

        $('large-indicators').innerHTML =
          labels.map(([name, item]) => `
            <div>
              <span>
                ${name}${item?.year ? ` · ${item.year}` : ''}
              </span>
              <b>
                ${item ? fmt(item.value) + '%' : 'Нет данных'}
              </b>
            </div>
          `).join('');

        setText(
          'indicator-source',
          'Источник: World Bank API · годы указаны отдельно для каждого показателя'
        );
      }

      return data;

    } catch (error) {
      [
        'economy-inflation',
        'economy-gdp',
        'economy-unemployment'
      ].forEach(id => setText(id, 'Нет данных'));

      setText(
        'economy-note',
        'World Bank временно недоступен'
      );

      if ($('large-indicators')) {
        $('large-indicators').innerHTML = `
          <div>
            <span>Данные</span>
            <b>Временно недоступны</b>
          </div>
        `;
      }
    }
  }

  function renderArchive(filter = '') {
    const target = $('archive-directory');

    if (!target) return;

    const rows = ArchiveData.countries.filter(c =>
      c.name.toLowerCase().includes(filter.toLowerCase()) ||
      c.code.toLowerCase().includes(filter.toLowerCase())
    );

    target.innerHTML =
      rows.map(c => `
        <button
          class="archive-country"
          data-country="${c.code}"
        >
          <span>${c.flag} ${c.name}</span>
          <small>${c.code}</small>
        </button>
      `).join('') || '<p>Страна не найдена.</p>';

    target
      .querySelectorAll('[data-country]')
      .forEach(b => {
        b.addEventListener('click', () =>
          selectCountry(b.dataset.country)
        );
      });
  }

  async function selectCountry(code) {
    const country = ArchiveData.countries.find(
      c => c.code === code
    );

    if (!country) return;

    setText(
      'country-title',
      `${country.flag} ${country.name}`
    );

    setText(
      'country-description',
      'Загрузка последних доступных макроэкономических показателей…'
    );

    setText('country-stats', '');

    navigate('globe');

    try {
      const d = await ArchiveData.getEconomy(code);

      $('country-stats').innerHTML = [
        ['ВВП (годовой рост)', d.gdp],
        ['Инфляция', d.inflation],
        ['Безработица', d.unemployment]
      ].map(([label, item]) => `
        <div>
          ${label}
          <b>
            ${item
              ? fmt(item.value) + '% · ' + item.year
              : 'Нет данных'}
          </b>
        </div>
      `).join('');

      setText(
        'country-description',
        'Последние опубликованные показатели World Bank. Для разных индикаторов годы публикации могут отличаться.'
      );

    } catch {
      setText(
        'country-description',
        'Не удалось загрузить данные этой страны.'
      );
    }
  }

  function bind() {
    document
      .querySelectorAll('[data-page]')
      .forEach(button => {
        button.addEventListener('click', () =>
          navigate(button.dataset.page)
        );
      });

    $('menu-toggle')?.addEventListener(
      'click',
      () => $('sidebar')?.classList.toggle('open')
    );

    $('search-toggle')?.addEventListener('click', () => {
      navigate('archive');
      $('archive-search')?.focus();
    });

    [
      'convert-amount',
      'convert-from',
      'convert-to'
    ].forEach(id => {
      const el = $(id);

      el?.addEventListener('input', () =>
        doConvert(
          'convert-amount',
          'convert-from',
          'convert-to',
          'convert-result'
        )
      );

      el?.addEventListener('change', () =>
        doConvert(
          'convert-amount',
          'convert-from',
          'convert-to',
          'convert-result'
        )
      );
    });

    $('convert-button')?.addEventListener('click', () =>
      doConvert(
        'convert-amount',
        'convert-from',
        'convert-to',
        'convert-result'
      )
    );

    $('swap-currencies')?.addEventListener('click', () => {
      const a = $('convert-from').value;

      $('convert-from').value =
        $('convert-to').value;

      $('convert-to').value = a;

      doConvert(
        'convert-amount',
        'convert-from',
        'convert-to',
        'convert-result'
      );
    });

    $('btc-periods')?.addEventListener('click', e => {
      const b = e.target.closest('button[data-days]');

      if (b) {
        loadChart(
          b.dataset.days === 'max'
            ? 'max'
            : Number(b.dataset.days)
        );
      }
    });

    $('indicator-country')?.addEventListener(
      'change',
      e => loadEconomy(e.target.value)
    );

    $('country-search')?.addEventListener('input', e => {
      const q = e.target.value.toLowerCase();

      document
        .querySelectorAll('#country-list button')
        .forEach(b => {
          b.hidden = !b.textContent
            .toLowerCase()
            .includes(q);
        });
    });

    $('archive-search')?.addEventListener(
      'input',
      e => renderArchive(e.target.value)
    );

    $('calc-convert')?.addEventListener('click', () => {
      const val = doConvert(
        'calc-amount',
        'calc-from',
        'calc-to',
        'calc-result'
      );

      if (val !== null) {
        setText(
          'calc-result',
          `${fmt(val)} ${$('calc-to').value}`
        );
      }
    });

    $('inflation-calculate')?.addEventListener(
      'click',
      () => {
        const p = Number($('inflation-amount').value);
        const r = Number($('inflation-rate').value) / 100;
        const n = Number($('inflation-years').value);

        if (
          p < 0 ||
          n < 0 ||
          !Number.isFinite(p + r + n)
        ) {
          toast('Проверьте введённые значения');
          return;
        }

        setText(
          'inflation-result',
          fmt(p * Math.pow(1 + r, n)) +
          ' — будущая сумма'
        );
      }
    );

    $('compound-calculate')?.addEventListener(
      'click',
      () => {
        const p = Number($('compound-principal').value);
        const r = Number($('compound-rate').value) / 100;
        const n = Number($('compound-years').value);

        if (
          p < 0 ||
          n < 0 ||
          !Number.isFinite(p + r + n)
        ) {
          toast('Проверьте введённые значения');
          return;
        }

        setText(
          'compound-result',
          fmt(p * Math.pow(1 + r, n)) +
          ' — итоговый капитал'
        );
      }
    );

    document.addEventListener('click', e => {
      const button = e.target.closest('[data-country]');

      if (
        button &&
        button.closest('#country-list')
      ) {
        selectCountry(button.dataset.country);
      }
    });

    window.addEventListener(
      'archive:country-selected',
      e => selectCountry(e.detail.code)
    );

    window.addEventListener('resize', () => {
      if ($('btc-chart')?.isConnected) {
        loadChart(currentDays);
      }
    });
  }

  async function init() {
    fillCurrencySelects();
    bind();
    updateClock();

    setInterval(updateClock, 1000);

    renderArchive();

    await Promise.all([
      loadMarket(),
      loadEconomy('PL'),
      loadChart(30)
    ]);

    setInterval(
      loadMarket,
      5 * 60 * 1000
    );
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (window.ArchiveData) {
      init();
    } else {
      window.addEventListener('load', init, {
        once: true
      });
    }
  });
})();
