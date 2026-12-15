import assert from "node:assert/strict";
import worker from "./worker.mjs";

const assetRequests = [];
const env = {
  ASSETS: {
    async fetch(request) {
      assetRequests.push(new URL(request.url).pathname);
      const path = new URL(request.url).pathname;
      const headers = { "content-type": path.endsWith(".html") ? "text/html" : "application/javascript" };
      if (path.startsWith("/bfit/app/nutrition/") && path.endsWith(".html")) {
        headers["content-security-policy"] = "default-src 'self'; frame-ancestors 'none'";
      }
      return new Response("asset:" + path, { status: 200, headers });
    }
  }
};

for (const [path, method] of [
  ["/bfit/api", "GET"],
  ["/bfit/api/account-sync", "GET"],
  ["/bfit/api/account-sync", "PUT"],
  ["/bfit/api/customer-auth/status", "POST"],
  ["/bfit/api/customer-auth/confirm-control", "POST"],
  ["/bfit/api/customer-service", "POST"],
  ["/bfit/api/coach-team/workouts", "POST"],
  ["/bfit/api/anything-else", "OPTIONS"],
  ["/bfit/api%2Faccount-sync", "GET"],
  ["/bfit/%61pi/account-sync", "PUT"],
  ["/bfit/%2561pi/account-sync", "GET"],
  ["/bfit/api%252Faccount-sync", "GET"],
  ["/bfit%5Capi%5Caccount-sync", "GET"],
  ["/bfit/API/account-sync", "GET"]
]) {
  const response = await worker.fetch(new Request("https://bfit.test" + path, {
    method,
    headers: { authorization: "Bearer must-not-be-used" }
  }), env);
  assert.equal(response.status, 503, path + " must remain closed");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(response.headers.get("content-type"), /application\/json/);
}
const malformedPath = await worker.fetch(
  new Request("https://bfit.test/bfit/api/%E0%A4%A"),
  env
);
assert.equal(malformedPath.status, 503, "malformed encoded paths must fail closed");
assert.deepEqual(assetRequests, [], "API and malformed paths must never reach static assets");

const app = await worker.fetch(new Request("https://bfit.test/bfit/app/app/index.html"), env);
assert.equal(app.status, 200);
assert.equal(await app.text(), "asset:/bfit/app/app/index.html");

const nutrition = await worker.fetch(new Request("https://bfit.test/bfit/app/nutrition/index.html"), env);
assert.equal(nutrition.status, 200);
assert.match(nutrition.headers.get("content-security-policy"), /frame-ancestors 'self'/);

const unsafeNutritionEnv = {
  ASSETS: {
    async fetch() {
      return new Response("nutrition", {
        status: 200,
        headers: { "content-security-policy": "default-src 'self'" }
      });
    }
  }
};
const unsafeNutrition = await worker.fetch(
  new Request("https://bfit.test/bfit/app/nutrition/index.html"),
  unsafeNutritionEnv
);
assert.equal(unsafeNutrition.status, 503, "unexpected nutrition CSP must fail closed");

const missingAssets = await worker.fetch(
  new Request("https://bfit.test/bfit/app/app/index.html"),
  {}
);
assert.equal(missingAssets.status, 503, "missing asset binding must fail closed");

console.log("PASS guest-only Worker candidate: API routes closed; static assets preserved; nutrition CSP guarded.");
