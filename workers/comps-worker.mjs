/**
 * Cloudflare Worker for chez.games — Server-Side Gemini Vision /api/comps proxy
 *
 * Keeps GEMINI_API_KEY strictly server-side (never in client code).
 * Deploy with:
 *   npx wrangler deploy workers/comps-worker.mjs --name chez-thrift-comps
 *   npx wrangler secret put GEMINI_API_KEY --name chez-thrift-comps
 */

const ALLOWED_ORIGINS = new Set([
  'https://chez.games',
  'https://www.chez.games',
  'http://localhost:3000',
  'http://localhost:5173',
]);

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://chez.games';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
  };
}

function buildDeepLinks(query) {
  const q = encodeURIComponent(String(query || '').trim());
  return {
    ebaySold: `https://www.ebay.com/sch/i.html?_nkw=${q}&LH_Sold=1&LH_Complete=1`,
    depop: `https://www.depop.com/search/?q=${q}`,
    poshmark: `https://poshmark.com/search?query=${q}&availability=sold_out`,
    mercari: `https://www.mercari.com/search/?keyword=${q}&itemStatuses=2`,
    grailed: `https://www.grailed.com/shop?search=${q}`,
  };
}

function parseDataUrl(input) {
  if (typeof input !== 'string' || !input.startsWith('data:')) return null;
  const match = input.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  return {
    mime_type: mime === 'image/jpg' ? 'image/jpeg' : mime,
    data: match[2],
  };
}

export default {
  async fetch(request, env) {
    const headers = corsHeaders(request);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    if (request.method === 'GET') {
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'chez.games thrift comps worker',
          visionConfigured: Boolean(env.GEMINI_API_KEY),
        }),
        { status: 200, headers }
      );
    }

    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers,
      });
    }

    if (!env.GEMINI_API_KEY) {
      return new Response(
        JSON.stringify({
          error: 'GEMINI_API_KEY secret is not configured on this Cloudflare Worker.',
          code: 'MISSING_API_KEY',
        }),
        { status: 503, headers }
      );
    }

    try {
      const body = await request.json();
      const { photos = {}, noTag = false, rackPrice = 15, query = '', platform = 'eBay' } = body || {};

      const parts = [];
      const front = parseDataUrl(photos?.front);
      const tag = !noTag ? parseDataUrl(photos?.tag) : null;
      const detail = parseDataUrl(photos?.detail);

      if (front) {
        parts.push({ text: 'Photo 1 — Front / Full Item view:' });
        parts.push({ inline_data: front });
      }
      if (tag) {
        parts.push({ text: 'Photo 2 — Brand / Care / RN# Tag:' });
        parts.push({ inline_data: tag });
      }
      if (detail) {
        parts.push({ text: 'Photo 3 — Hardware / Stitching / Flaw:' });
        parts.push({ inline_data: detail });
      }

      parts.push({
        text: [
          'Appraise this secondhand/thrift item and return strict JSON with keys:',
          'brand, title, modelEra, material, category, authenticityRedFlags (string[]), searchQueries (3 strings),',
          'fmvLow, fmvMedian, fmvHigh, estimatedStr (1-99), estimatedSoldCount, estimatedActiveCount,',
          'verdict ("BUY"|"MAYBE"|"PASS"), verdictReasoning, resaleScore (1-100),',
          'soldComps (array of {platform, title, condition, dateLabel, price, shipping, outlier}).',
          `No Tag: ${Boolean(noTag)}. Rack Price: $${Number(rackPrice || 15).toFixed(2)}. Target Platform: ${platform}.`,
          query ? `User note: ${String(query).slice(0, 200)}` : '',
        ].join('\n'),
      });

      const modelName = env.GEMINI_MODEL || 'gemini-helium';
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
      const upstream = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });

      const data = await upstream.json();
      if (!upstream.ok) {
        return new Response(
          JSON.stringify({ error: data?.error?.message || 'Gemini Vision request failed.' }),
          { status: upstream.status, headers }
        );
      }

      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      const parsed = JSON.parse(rawText);
      const queries = Array.isArray(parsed.searchQueries) && parsed.searchQueries.length
        ? parsed.searchQueries.slice(0, 3)
        : [parsed.title || query || 'vintage thrift item'];

      return new Response(
        JSON.stringify({
          source: 'gemini-vision',
          ...parsed,
          searchQueries: queries,
          deepLinks: buildDeepLinks(queries[0]),
          disclaimer:
            'Needs human verification — AI visual appraisal and market ranges are estimates, not authentication guarantees.',
        }),
        { status: 200, headers }
      );
    } catch (err) {
      return new Response(
        JSON.stringify({ error: err instanceof Error ? err.message : 'Worker error' }),
        { status: 500, headers }
      );
    }
  },
};
