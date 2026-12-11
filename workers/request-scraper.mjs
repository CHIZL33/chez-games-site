const OWNER = "CHIZL33";
const REPO = "chez-games-site";
const WORKFLOW = "update-demos.yml";
const BRANCH = "main";
const ALLOWED_ORIGIN = "https://chizl33.github.io";
const COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const GITHUB_API = "https://api.github.com";
const COOLDOWN_PATH = "bots/data/manual-scraper-cooldown.json";

function response(status, body, origin = ALLOWED_ORIGIN) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: {
      "access-control-allow-headers": "content-type",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-origin": origin,
      "cache-control": "no-store",
      "content-type": "application/json; charset=utf-8",
      vary: "Origin",
    },
  });
}

function checkConfiguration(env) {
  if (!env.SCRAPER_GITHUB_TOKEN || !env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_SITE_KEY) {
    throw new Error("Missing required Cloudflare Worker secrets");
  }
}

async function githubRequest(path, token, options = {}) {
  const { allowNotFound, ...requestOptions } = options;
  const result = await fetch(`${GITHUB_API}${path}`, {
    ...requestOptions,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
      ...requestOptions.headers,
    },
  });

  if (allowNotFound && result.status === 404) return null;
  if (!result.ok) throw new Error(`GitHub API request failed (${result.status})`);
  if (result.status === 204) return null;
  return result.json();
}

async function manualRunState(token) {
  const stateFile = await githubRequest(
    `/repos/${OWNER}/${REPO}/contents/${COOLDOWN_PATH}?ref=${BRANCH}`,
    token,
    { allowNotFound: true },
  );
  let cooldownUntil = null;

  if (stateFile) {
    const binary = atob(stateFile.content.replace(/\s/g, ""));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    const state = JSON.parse(new TextDecoder().decode(bytes));
    const value = state?.last_manual_run;
    if (typeof value !== "string" || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) {
      throw new Error("Manual-run cooldown data is invalid");
    }
    const lastRun = Date.parse(value);
    if (!Number.isFinite(lastRun)) throw new Error("Manual-run cooldown date is invalid");
    const unlockTime = lastRun + COOLDOWN_MS;
    if (Date.now() < unlockTime) cooldownUntil = new Date(unlockTime).toISOString();
  }

  const runs = await githubRequest(
    `/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&branch=${BRANCH}&per_page=20`,
    token,
  );
  if (!Array.isArray(runs.workflow_runs)) {
    throw new Error("GitHub returned an invalid workflow run list");
  }
  const activeRun = runs.workflow_runs.some((run) =>
    ["queued", "in_progress", "waiting"].includes(run.status),
  );

  return { activeRun, cooldownUntil };
}

async function verifyTurnstile(token, secret, remoteIp) {
  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);
  const result = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!result.ok) throw new Error(`Turnstile verification failed (${result.status})`);
  const verification = await result.json();
  return verification.success === true
    && verification.hostname === new URL(ALLOWED_ORIGIN).hostname;
}

function unavailableResponse(state) {
  if (state.activeRun) {
    return response(409, { error: "A manual scraper run is already in progress." });
  }
  if (state.cooldownUntil) {
    return response(429, {
      error: "The global 30-day manual-run cooldown is active.",
      cooldownUntil: state.cooldownUntil,
    });
  }
  return null;
}

export default {
  async fetch(request, env, context) {
    const origin = request.headers.get("origin");
    if (origin !== ALLOWED_ORIGIN) {
      return response(403, { error: "Requests must come from the dashboard." });
    }
    if (request.method === "OPTIONS") return response(204, null);
    if (request.method !== "GET" && request.method !== "POST") {
      return response(405, { error: "Method not allowed." });
    }

    try {
      checkConfiguration(env);
    } catch (error) {
      console.error(error.message);
      return response(503, { error: "Manual scraper requests are not configured yet." });
    }

    try {
      if (request.method === "GET") {
        return response(200, {
          siteKey: env.TURNSTILE_SITE_KEY,
          ...(await manualRunState(env.SCRAPER_GITHUB_TOKEN)),
        });
      }

      let payload;
      try {
        payload = await request.json();
      } catch {
        return response(400, { error: "Invalid request body." });
      }
      if (typeof payload.turnstileToken !== "string" || payload.turnstileToken.length > 4096) {
        return response(400, { error: "Complete the security check and try again." });
      }

      const initialState = await manualRunState(env.SCRAPER_GITHUB_TOKEN);
      const blocked = unavailableResponse(initialState);
      if (blocked) return blocked;

      const verified = await verifyTurnstile(
        payload.turnstileToken,
        env.TURNSTILE_SECRET_KEY,
        request.headers.get("cf-connecting-ip") || context?.ip,
      );
      if (!verified) return response(403, { error: "Security check failed. Please try again." });

      const currentState = await manualRunState(env.SCRAPER_GITHUB_TOKEN);
      const currentBlock = unavailableResponse(currentState);
      if (currentBlock) return currentBlock;

      await githubRequest(
        `/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/dispatches`,
        env.SCRAPER_GITHUB_TOKEN,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ref: BRANCH }),
        },
      );

      return response(202, {
        message: "Scraper run requested. The dashboard will update when it finishes.",
        workflowUrl: `https://github.com/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}`,
      });
    } catch (error) {
      console.error("Manual scraper request failed:", error);
      return response(502, { error: "Could not contact GitHub. Please try again later." });
    }
  },
};
