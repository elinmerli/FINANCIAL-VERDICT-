"use strict";

(() => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];

  const pageTitles = {
    overview: "GLOBAL OVERVIEW",
    exchanges: "STOCK EXCHANGES",
    equities: "EQUITIES",
    forex: "FOREX MARKETS",
    crypto: "CRYPTO MARKETS",
    commodities: "COMMODITIES",
    bonds: "BONDS & YIELDS",
    economy: "GLOBAL ECONOMY",
    analytics: "ANALYTICS",
    calendar: "ECONOMIC CALENDAR"
  };

  const state = {
    page: "overview",
    asset: "BTC",
    days: 30
  };

  function setPage(name) {
    if (!pageTitles[name]) return;

    state.page = name;

    $$(".page").forEach(page => {
      const active = page.dataset.page === name;
      page.hidden = !active;
      page.classList.toggle("active", active);
    });

    $$(".nav-link").forEach(button => {
      const active = button.dataset.page === name;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });

    const heading = $("#page-heading");
    if (heading) heading.textContent = pageTitles[name];

    $("#sidebar")?.classList.remove("open");

    if (name === "overview") {
      window.ArchiveCharts?.render(state.asset, state.days);
      window.ArchiveGlobe?.resize();
    }

    if (name === "forex") {
      const base = $("#forex-base")?.value || "EUR";
      window.ArchiveAnalytics?.loadForex(base);
    }
  }

  function initNavigation() {
    $$(".nav-link[data-page]").forEach(button => {
      button.addEventListener("click", () => setPage(button.dataset.page));
    });

    $$("[data-open-page]").forEach(button => {
      button.addEventListener("click", () => setPage(button.dataset.openPage));
    });

    $(".brand")?.addEventListener("click", event => {
      event.preventDefault();
      setPage("overview");
    });

    $("#menu-button")?.addEventListener("click", () => {
      $("#sidebar")?.classList.toggle("open");
    });

    document.addEventListener("click", event => {
      const sidebar = $("#sidebar");
      const menu = $("#menu-button");

      if (
        window.innerWidth <= 760 &&
        sidebar?.classList.contains("open") &&
        !sidebar.contains(event.target) &&
        !menu?.contains(event.target)
      ) {
        sidebar.classList.remove("open");
      }
    });
  }

  function initClock() {
    const clock = $("#live-clock");
    const date = $("#today-date");

    function update() {
      const now = new Date();

      if (clock) {
        clock.textContent = new Intl.DateTimeFormat("en-GB", {
          timeZone: "UTC",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false
        }).format(now) + " UTC";
      }

      if (date) {
        date.textContent = new Intl.DateTimeFormat("en-GB", {
          dateStyle: "long",
          timeZone: "UTC"
        }).format(now).toUpperCase();
      }
    }

    update();
    setInterval(update, 1000);
  }

  function initChartControls() {
    $$("[data-asset]").forEach(button => {
      button.addEventListener("click", () => {
        state.asset = button.dataset.asset;

        $$("[data-asset]").forEach(item => {
          item.classList.toggle("active", item === button);
        });

        window.ArchiveCharts?.render(state.asset, state.days);
      });
    });

    $$("[data-days]").forEach(button => {
      button.addEventListener("click", () => {
        state.days = Number(button.dataset.days);

        $$("[data-days]").forEach(item => {
          item.classList.toggle("active", item === button);
        });

        window.ArchiveCharts?.render(state.asset, state.days);
      });
    });
  }

  function initCountryEvents() {
    window.addEventListener("archive:country", event => {
      const name = event.detail?.name;
      if (!name) return;

      const selected = $("#selected-country");
      if (selected) selected.textContent = name.toUpperCase();

      const toast = $("#toast");
      if (toast) {
        toast.textContent = `Selected country: ${name}`;
        toast.classList.add("visible");

        clearTimeout(initCountryEvents.timer);
        initCountryEvents.timer = setTimeout(() => {
          toast.classList.remove("visible");
        }, 2500);
      }
    });
  }

  function initRefresh() {
    $("#refresh-button")?.addEventListener("click", async () => {
      const button = $("#refresh-button");
      if (button) button.disabled = true;

      try {
        await window.ArchiveAnalytics?.loadAll();

        if (state.page === "forex") {
          await window.ArchiveAnalytics?.loadForex(
            $("#forex-base")?.value || "EUR"
          );
        }

        if (state.page === "overview") {
          await window.ArchiveCharts?.render(state.asset, state.days);
        }

        const toast = $("#toast");
        if (toast) {
          toast.textContent = "Data refresh completed. Some providers may be unavailable.";
          toast.classList.add("visible");
          setTimeout(() => toast.classList.remove("visible"), 3000);
        }
      } finally {
        if (button) button.disabled = false;
      }
    });
  }

  function init() {
    initNavigation();
    initClock();
    initChartControls();
    initCountryEvents();
    initRefresh();

    window.ArchiveAnalytics?.init();
    window.ArchiveGlobe?.init("hero-globe");

    window.ArchiveCharts?.render(state.asset, state.days);

    setPage("overview");

    setInterval(() => {
      window.ArchiveAnalytics?.loadAll();
    }, window.ArchiveConfig?.refreshInterval || 300000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
