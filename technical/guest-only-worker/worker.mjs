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
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(url.pathname);
    } catch {
      // A malformed encoded path must not be allowed to fall through to assets.
      return unavailable();
    }
    const isApi = /^\\/bfit\\/api(?:\\/|$)/i.test(decodedPath);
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
