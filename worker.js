
const ALLOWED_INTERVALS = new Set([
  "1min", "5min", "15min", "1h", "4h", "1day", "1week"
]);

function response(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type"
        }
      });
    }

    if (request.method !== "GET") {
      return response({ error: "Method not allowed" }, 405);
    }

    if (!env.TWELVE_DATA_API_KEY) {
      return response({
        error: "Twelve Data API key is not configured in Worker secrets."
      }, 500);
    }

    const action = url.searchParams.get("action");
    const symbol = url.searchParams.get("symbol");

    if (!symbol || !/^[A-Za-z0-9._:/-]{1,32}$/.test(symbol)) {
      return response({ error: "Invalid symbol." }, 400);
    }

    const upstream = new URL("https://api.twelvedata.com/" + (
      action === "quote" ? "quote" :
      action === "series" ? "time_series" : ""
    ));

    if (!upstream.pathname.endsWith("/quote") &&
        !upstream.pathname.endsWith("/time_series")) {
      return response({ error: "Unknown action." }, 400);
    }

    upstream.searchParams.set("symbol", symbol);
    upstream.searchParams.set("apikey", env.TWELVE_DATA_API_KEY);

    if (action === "quote") {
      upstream.searchParams.set("interval", "1day");
      upstream.searchParams.set("timezone", "UTC");
    }

    if (action === "series") {
      const interval = url.searchParams.get("interval") || "1day";

      if (!ALLOWED_INTERVALS.has(interval)) {
        return response({ error: "Unsupported interval." }, 400);
      }

      upstream.searchParams.set("interval", interval);
      upstream.searchParams.set("outputsize", "300");
      upstream.searchParams.set("timezone", "UTC");
      upstream.searchParams.set("order", "asc");
    }

    try {
      const result = await fetch(upstream.toString(), {
        headers: { "Accept": "application/json" }
      });

      const data = await result.json();

      if (!result.ok || data.status === "error" || data.code) {
        return response({
          error: data.message || data.error || "Market data provider error.",
          providerCode: data.code || result.status
        }, result.status >= 400 ? result.status : 502);
      }

      return response(data);
    } catch (error) {
      return response({
        error: "Could not connect to Twelve Data."
      }, 502);
    }
  }
};
