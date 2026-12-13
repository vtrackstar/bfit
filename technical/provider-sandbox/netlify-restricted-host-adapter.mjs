// Private hosting adapter only; no production admission or provider changes.
// The sealed proxy must first be retargeted and requalified for this origin.
export const NETLIFY_QA_ORIGIN = "https://bfit-connected-qa.netlify.app";
const hold = () => new Response("Restricted trial unavailable.", {
  status: 503, headers: {"cache-control":"private, no-store","x-robots-tag":"noindex, nofollow","referrer-policy":"no-referrer","content-security-policy":"default-src 'none'; frame-ancestors 'none'"}
});
export function createNetlifyRestrictedHandler({proxy, getEnv}) {
  if (typeof proxy?.fetch !== "function" || typeof getEnv !== "function") throw new TypeError("Required private host dependencies missing");
  return async function handle(req, context) {
    try {
      if (new URL(req.url).origin !== NETLIFY_QA_ORIGIN) return hold();
      if (getEnv("BFIT_RESTRICTED_HOST_PREVIEW") !== "enabled") return hold();
      const owner = getEnv("BFIT_NETLIFY_QA_OWNER_ID");
      // Netlify team-login identity, not a BFit customer or a header.
      if (!owner || context?.user?.id !== owner) return hold();
      const api = new URL(req.url).pathname.startsWith("/bfit/api/");
      if (!api && !["GET","HEAD"].includes(req.method)) return hold();
      if (api && getEnv("BFIT_CONNECTED_PROXY") !== "enabled") return hold();
      const env = {
        BFIT_CONNECTED_PROXY: getEnv("BFIT_CONNECTED_PROXY"),
        BFIT_PROXY_SECRET: getEnv("BFIT_PROXY_SECRET"),
        BFIT_CUSTOMER_PUBLISHABLE_KEY: getEnv("BFIT_CUSTOMER_PUBLISHABLE_KEY"),
        ASSETS: {fetch: async assetRequest => {
          if (api || assetRequest !== req || typeof context.next !== "function") return hold();
          return context.next();
        }}
      };
      const response = await proxy.fetch(req, env);
      if (!(response instanceof Response)) return hold();
      // The upstream proxy owns API response/cookie handling. Do not rebuild
      // its headers, collapse Set-Cookie or allow static fallback on API paths.
      if (api) return response;
      const headers = new Headers(response.headers);
      headers.set("cache-control","private, no-store");
      headers.set("x-robots-tag","noindex, nofollow");
      headers.set("referrer-policy","no-referrer");
      return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
    } catch { return hold(); }
  };
}
