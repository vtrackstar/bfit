// Guest-only BFit Worker candidate.
// Static assets only. All account, sync and connected-service API paths fail closed.
const NO_STORE_HEADERS = {
  "cache-control": "no-store",
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff"
};

function unavailable() {
  return new Response(JSON.stringify({
    error: "Account and connected services are not available in this beta."
  }), { status: 503, headers: NO_STORE_HEADERS });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let decodedPath = url.pathname;
    try {
      // Normalize a bounded number of encoding layers before routing. A malformed
      // or repeatedly encoded path must never fall through to the static asset path.
      for (let i = 0; i < 4; i += 1) {
        const nextPath = decodeURIComponent(decodedPath);
        if (nextPath === decodedPath) break;
        decodedPath = nextPath;
      }
    } catch {
      return unavailable();
    }
    decodedPath = decodedPath.replace(/\\\\/g, "/");
    const isApi = /^\/bfit\/api(?:\/|$)/i.test(decodedPath);
    if (isApi) return unavailable();

    if (!env?.ASSETS || typeof env.ASSETS.fetch !== "function") {
      return new Response("Service unavailable", {
        status: 503,
        headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" }
      });
    }

    const response = await env.ASSETS.fetch(request);
    const isNutritionDocument =
      url.pathname.startsWith("/bfit/app/nutrition/") &&
      url.pathname.endsWith(".html") &&
      response.ok;

    if (!isNutritionDocument) return response;

    const headers = new Headers(response.headers);
    const policy = headers.get("content-security-policy");
    if (!policy || !policy.includes("frame-ancestors 'none'")) {
      return new Response(null, {
        status: 503,
        headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" }
      });
    }

    headers.set(
      "content-security-policy",
      policy.replace("frame-ancestors 'none'", "frame-ancestors 'self'")
    );
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
};
