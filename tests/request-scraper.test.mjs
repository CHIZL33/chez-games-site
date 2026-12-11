import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { handler } from "../netlify/functions/request-scraper.mjs";

const endpoint = "https://site.example/.netlify/functions/request-scraper";
const envKeys = ["SCRAPER_GITHUB_TOKEN", "TURNSTILE_SECRET_KEY", "TURNSTILE_SITE_KEY"];
const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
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

beforeEach(() => {
  process.env.SCRAPER_GITHUB_TOKEN = "test-token";
  process.env.TURNSTILE_SECRET_KEY = "test-secret";
  process.env.TURNSTILE_SITE_KEY = "test-site-key";
});

afterEach(() => {
  for (const key of envKeys) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
  globalThis.fetch = originalFetch;
});

test("GET returns the public CAPTCHA key and global run availability", async () => {
  globalThis.fetch = async (url) => {
    if (String(url).includes("/contents/")) return noCooldown();
    if (String(url).includes("/runs?")) return githubRuns();
    throw new Error(`Unexpected request: ${url}`);
  };

  const result = await handler(new Request(endpoint));
  const body = await result.json();

  assert.equal(result.status, 200);
  assert.equal(body.siteKey, "test-site-key");
  assert.equal(body.activeRun, false);
  assert.equal(body.cooldownUntil, null);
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
      return jsonResponse({ success: true, hostname: "site.example" });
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
    headers: { origin: "https://site.example", "content-type": "application/json" },
    body: JSON.stringify({ turnstileToken: "valid-captcha" }),
  });
  const result = await handler(request, { ip: "192.0.2.1" });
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
        content: Buffer.from(JSON.stringify(cooldown)).toString("base64"),
      });
    }
    if (requestUrl.includes("/runs?")) return githubRuns();
    if (requestUrl.includes("challenges.cloudflare.com")) captchaVerified = true;
    throw new Error(`Unexpected request: ${url}`);
  };

  const request = new Request(endpoint, {
    method: "POST",
    headers: { origin: "https://site.example", "content-type": "application/json" },
    body: JSON.stringify({ turnstileToken: "valid-captcha" }),
  });
  const result = await handler(request);
  const body = await result.json();

  assert.equal(result.status, 429);
  assert.ok(body.cooldownUntil);
  assert.equal(captchaVerified, false);
});

test("POST rejects cross-origin requests", async () => {
  let githubCalled = false;
  globalThis.fetch = async () => {
    githubCalled = true;
    throw new Error("GitHub should not be called");
  };

  const request = new Request(endpoint, {
    method: "POST",
    headers: { origin: "https://attacker.example", "content-type": "application/json" },
    body: JSON.stringify({ turnstileToken: "valid-captcha" }),
  });
  const result = await handler(request);

  assert.equal(result.status, 403);
  assert.equal(githubCalled, false);
});
