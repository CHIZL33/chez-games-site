import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import worker from "../workers/request-scraper.mjs";

const endpoint = "https://scraper.example.workers.dev";
const origin = "https://chizl33.github.io";
const env = {
  SCRAPER_GITHUB_TOKEN: "test-token",
  TURNSTILE_SECRET_KEY: "test-secret",
  TURNSTILE_SITE_KEY: "test-site-key",
};
const originalFetch = globalThis.fetch;

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function githubRuns() {
  return jsonResponse({ workflow_runs: [] });
}

function noCooldown() {
  return new Response(null, { status: 404 });
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("GET returns the public CAPTCHA key and global run availability", async () => {
  globalThis.fetch = async (url) => {
    if (String(url).includes("/contents/")) return noCooldown();
    if (String(url).includes("/runs?")) return githubRuns();
    throw new Error(`Unexpected request: ${url}`);
  };

  const request = new Request(endpoint, { headers: { origin } });
  const result = await worker.fetch(request, env);
  const body = await result.json();

  assert.equal(result.status, 200);
  assert.equal(body.siteKey, "test-site-key");
  assert.equal(body.activeRun, false);
  assert.equal(body.cooldownUntil, null);
  assert.equal(result.headers.get("access-control-allow-origin"), origin);
});

test("OPTIONS allows the dashboard origin to make a POST request", async () => {
  const request = new Request(endpoint, { method: "OPTIONS", headers: { origin } });
  const result = await worker.fetch(request, env);

  assert.equal(result.status, 204);
  assert.equal(result.headers.get("access-control-allow-methods"), "GET, POST, OPTIONS");
});

test("POST verifies CAPTCHA and dispatches the workflow on main", async () => {
  let dispatches = 0;
  globalThis.fetch = async (url, options = {}) => {
    const requestUrl = String(url);
    if (requestUrl.includes("/contents/")) return noCooldown();
    if (requestUrl.includes("/runs?")) return githubRuns();
    if (requestUrl.includes("challenges.cloudflare.com")) {
      const body = new URLSearchParams(options.body);
      assert.equal(body.get("secret"), "test-secret");
      assert.equal(body.get("response"), "valid-captcha");
      return jsonResponse({ success: true, hostname: "chizl33.github.io" });
    }
    if (requestUrl.endsWith("/dispatches")) {
      dispatches += 1;
      assert.equal(options.method, "POST");
      assert.deepEqual(JSON.parse(options.body), { ref: "main" });
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected request: ${url}`);
  };

  const request = new Request(endpoint, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ turnstileToken: "valid-captcha" }),
  });
  const result = await worker.fetch(request, env, { ip: "192.0.2.1" });
  const body = await result.json();

  assert.equal(result.status, 202);
  assert.equal(dispatches, 1);
  assert.match(body.workflowUrl, /actions\/workflows\/update-demos\.yml$/);
});

test("POST refuses requests during the global 30-day cooldown", async () => {
  const cooldown = {
    last_manual_run: new Date().toISOString(),
  };
  let captchaVerified = false;
  globalThis.fetch = async (url) => {
    const requestUrl = String(url);
    if (requestUrl.includes("/contents/")) {
      return jsonResponse({
        content: btoa(JSON.stringify(cooldown)),
      });
    }
    if (requestUrl.includes("/runs?")) return githubRuns();
    if (requestUrl.includes("challenges.cloudflare.com")) captchaVerified = true;
    throw new Error(`Unexpected request: ${url}`);
  };

  const request = new Request(endpoint, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ turnstileToken: "valid-captcha" }),
  });
  const result = await worker.fetch(request, env);
  const body = await result.json();

  assert.equal(result.status, 429);
  assert.ok(body.cooldownUntil);
  assert.equal(captchaVerified, false);
});

test("Requests from other origins are rejected", async () => {
  let githubCalled = false;
  globalThis.fetch = async () => {
    githubCalled = true;
    throw new Error("GitHub should not be called");
  };

  const request = new Request(endpoint, {
    headers: { origin: "https://attacker.example" },
  });
  const result = await worker.fetch(request, env);

  assert.equal(result.status, 403);
  assert.equal(githubCalled, false);
});
