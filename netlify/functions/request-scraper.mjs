const OWNER = "CHIZL33";
const REPO = "chez-games-site";
const WORKFLOW = "update-demos.yml";
const BRANCH = "main";
const COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const GITHUB_API = "https://api.github.com";
const COOLDOWN_PATH = "bots/data/manual-scraper-cooldown.json";

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "cache-control": "no-store",
      "content-type": "application/json; charset=utf-8",
    },
  });
}

function configuration() {
  const config = {
    githubToken: process.env.SCRAPER_GITHUB_TOKEN,
    turnstileSecret: process.env.TURNSTILE_SECRET_KEY,
    turnstileSiteKey: process.env.TURNSTILE_SITE_KEY,
  };
  if (Object.values(config).some((value) => !value)) {
    throw new Error("Missing required Netlify environment variables");
  }
  return config;
}

async function githubRequest(path, token, options = {}) {
  const { allowNotFound, ...requestOptions } = options;
  const response = await fetch(`${GITHUB_API}${path}`, {
    ...requestOptions,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
      ...requestOptions.headers,
    },
  });

  if (allowNotFound && response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`GitHub API request failed (${response.status})`);
  }
  if (response.status === 204) return null;
  return response.json();
}

async function manualRunState(token) {
  const stateFile = await githubRequest(
    `/repos/${OWNER}/${REPO}/contents/${COOLDOWN_PATH}?ref=${BRANCH}`,
    token,
    { allowNotFound: true },
  );
  let cooldownUntil = null;

  if (stateFile) {
    const state = JSON.parse(Buffer.from(stateFile.content, "base64").toString("utf8"));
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

async function verifyTurnstile(token, secret, expectedHostname, remoteIp) {
  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) throw new Error(`Turnstile verification failed (${response.status})`);
  const result = await response.json();
  return result.success === true && result.hostname === expectedHostname;
}

function unavailableResponse(state) {
  if (state.activeRun) {
    return jsonResponse(409, { error: "A manual scraper run is already in progress." });
  }
  if (state.cooldownUntil) {
    return jsonResponse(429, {
      error: "The global 30-day manual-run cooldown is active.",
      cooldownUntil: state.cooldownUntil,
    });
  }
  return null;
}

export async function handler(request, context = {}) {
  if (request.method !== "GET" && request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." });
  }

  let config;
  try {
    config = configuration();
  } catch (error) {
    console.error(error.message);
    return jsonResponse(503, { error: "Manual scraper requests are not configured yet." });
  }

  try {
    if (request.method === "GET") {
      const state = await manualRunState(config.githubToken);
      return jsonResponse(200, {
        siteKey: config.turnstileSiteKey,
        ...state,
      });
    }

    const origin = request.headers.get("origin");
    if (!origin || new URL(origin).origin !== new URL(request.url).origin) {
      return jsonResponse(403, { error: "Requests must come from the dashboard." });
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return jsonResponse(400, { error: "Invalid request body." });
    }
    if (typeof payload.turnstileToken !== "string" || payload.turnstileToken.length > 4096) {
      return jsonResponse(400, { error: "Complete the security check and try again." });
    }

    const initialState = await manualRunState(config.githubToken);
    const blocked = unavailableResponse(initialState);
    if (blocked) return blocked;

    const hostname = new URL(origin).hostname;
    const verified = await verifyTurnstile(
      payload.turnstileToken,
      config.turnstileSecret,
      hostname,
      context.ip,
    );
    if (!verified) return jsonResponse(403, { error: "Security check failed. Please try again." });

    const currentState = await manualRunState(config.githubToken);
    const currentBlock = unavailableResponse(currentState);
    if (currentBlock) return currentBlock;

    await githubRequest(
      `/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/dispatches`,
      config.githubToken,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ref: BRANCH }),
      },
    );

    return jsonResponse(202, {
      message: "Scraper run requested. The dashboard will update when it finishes.",
      workflowUrl: `https://github.com/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}`,
    });
  } catch (error) {
    console.error("Manual scraper request failed:", error);
    return jsonResponse(502, { error: "Could not contact GitHub. Please try again later." });
  }
}

export default handler;
