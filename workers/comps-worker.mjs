/**
 * Cloudflare Worker for chez.games — Zero-Key Live Web Comps (/api/web-comps) + Optional Owner-Protected Gemini Vision (/api/comps)
 *
 * Deploy with:
 *   npx wrangler deploy workers/comps-worker.mjs --name chez-thrift-comps
 *
 * Optional (only if you want Gemini Vision enabled for yourself — leave unset for 100% free public mode):
 *   npx wrangler secret put GEMINI_API_KEY --name chez-thrift-comps
 *   npx wrangler secret put OWNER_PASSCODE --name chez-thrift-comps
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
    'Access-Control-Allow-Headers': 'Content-Type, x-owner-passcode',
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

async function fetchPoshmarkCatalog(query, availability) {
  try {
    const url = `https://poshmark.com/search?query=${encodeURIComponent(query)}&availability=${availability}`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!resp.ok) return { items: [], total: 0 };
    const html = await resp.text();
    const marker = '"gridData":{"data":[';
    const idx = html.indexOf(marker);
    if (idx === -1) return { items: [], total: 0 };
    const start = idx + '"gridData":'.length;
    let depth = 0;
    let inStr = false;
    let esc = false;
    let end = start;
    for (let i = start; i < html.length; i++) {
      const ch = html[i];
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === '\\') {
        esc = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (!inStr) {
        if (ch === '{') depth++;
        else if (ch === '}') {
          depth--;
          if (depth === 0) {
            end = i + 1;
            break;
          }
        }
      }
    }
    const grid = JSON.parse(html.slice(start, end));
    const items = Array.isArray(grid?.data) ? grid.data : [];
    const total = Number(grid?.more?.total) || Number(grid?.total_listing_count) || items.length;
    return { items, total };
  } catch {
    return { items: [], total: 0 };
  }
}

async function handleLiveWebComps(request, headers) {
  const body = await request.json().catch(() => ({}));
  const cleanQuery = typeof body?.query === 'string' ? body.query.trim().slice(0, 140) : '';
  const cleanFallback =
    typeof body?.fallbackQuery === 'string' ? body.fallbackQuery.trim().slice(0, 140) : '';

  if (!cleanQuery) {
    return new Response(JSON.stringify({ error: 'Missing query' }), { status: 400, headers });
  }

  let activeQuery = cleanQuery;
  let [soldRes, activeRes] = await Promise.all([
    fetchPoshmarkCatalog(activeQuery, 'sold_out'),
    fetchPoshmarkCatalog(activeQuery, 'available'),
  ]);

  const mapItems = (items) =>
    items
      .map((item) => ({
        id: String(item.id || ''),
        title: String(item.title || '').trim(),
        brand: String(item.brand || '').trim(),
        size: item.size ? String(item.size).trim() : undefined,
        imageUrl: item.cover_shot?.url_small || item.cover_shot?.url || item.picture_url || undefined,
        price: Number(item.price_amount?.val || 0),
        soldAt: item.inventory?.status_changed_at,
      }))
      .filter((x) => x.id && x.title && Number.isFinite(x.price) && x.price >= 3 && x.price <= 5000);

  let validSold = mapItems(soldRes.items);
  if (validSold.length < 3 && cleanFallback && cleanFallback.toLowerCase() !== activeQuery.toLowerCase()) {
    const [rSold, rActive] = await Promise.all([
      fetchPoshmarkCatalog(cleanFallback, 'sold_out'),
      fetchPoshmarkCatalog(cleanFallback, 'available'),
    ]);
    const rValid = mapItems(rSold.items);
    if (rValid.length > validSold.length) {
      activeQuery = cleanFallback;
      soldRes = rSold;
      activeRes = rActive;
      validSold = rValid;
    }
  }

  if (!validSold.length) {
    return new Response(
      JSON.stringify({
        found: false,
        query: activeQuery,
        soldCount: 0,
        activeCount: activeRes.total,
        comps: [],
        webSources: [],
        deepLinks: buildDeepLinks(activeQuery),
      }),
      { status: 200, headers }
    );
  }

  const sortedPrices = validSold.map((c) => c.price).sort((a, b) => a - b);
  const mid = Math.floor(sortedPrices.length / 2);
  const rawMedian =
    sortedPrices.length % 2 !== 0 ? sortedPrices[mid] : (sortedPrices[mid - 1] + sortedPrices[mid]) / 2;

  const top10 = validSold.slice(0, 10).sort((a, b) => {
    const ta = a.soldAt ? new Date(a.soldAt).getTime() : 0;
    const tb = b.soldAt ? new Date(b.soldAt).getTime() : 0;
    return ta - tb;
  });

  const comps = top10.map((c) => ({
    id: `live-posh-${c.id}`,
    platform: 'Poshmark',
    title: c.title,
    condition: 'Pre-Owned',
    dateLabel: 'Recent',
    price: c.price,
    shipping: 7.97,
    outlier: c.price < rawMedian * 0.42 || c.price > rawMedian * 2.35,
    url: `https://poshmark.com/listing/${c.id}`,
    imageUrl: c.imageUrl,
    size: c.size,
  }));

  const cleanPrices = comps.filter((c) => !c.outlier).map((c) => c.price);
  const usePrices = cleanPrices.length ? cleanPrices : comps.map((c) => c.price);
  const sClean = [...usePrices].sort((a, b) => a - b);
  const cMid = Math.floor(sClean.length / 2);
  const fmvMedian = sClean.length % 2 !== 0 ? sClean[cMid] : (sClean[cMid - 1] + sClean[cMid]) / 2;

  const soldCount = Math.max(validSold.length, soldRes.total);
  const activeCount = Math.max(1, activeRes.total);
  const estimatedStr = Math.min(96, Math.max(8, Math.round((soldCount / (soldCount + activeCount)) * 100)));

  return new Response(
    JSON.stringify({
      found: true,
      query: activeQuery,
      topBrand: validSold[0]?.brand || '',
      fmvLow: sClean[0],
      fmvMedian,
      fmvHigh: sClean[sClean.length - 1],
      soldCount,
      activeCount,
      estimatedStr,
      comps,
      webSources: comps.slice(-6).reverse().map((c) => ({
        title: `${c.title} — Sold $${c.price.toFixed(0)} (Poshmark)`,
        url: c.url,
      })),
      deepLinks: buildDeepLinks(activeQuery),
    }),
    { status: 200, headers }
  );
}

export default {
  async fetch(request, env) {
    const headers = corsHeaders(request);
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    if (request.method === 'GET') {
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'chez.games thrift comps worker',
          visionConfigured: Boolean(env.GEMINI_API_KEY),
          ownerLocked: Boolean(env.OWNER_PASSCODE),
          liveFreeWebComps: true,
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

    // Zero-API-Key Live Web Comps route
    if (url.pathname.endsWith('/web-comps')) {
      return handleLiveWebComps(request, headers);
    }

    // Zero-API-Key Barcode / ISBN lookup route
    if (url.pathname.endsWith('/barcode')) {
      const body = await request.json().catch(() => ({}));
      const raw = String(body?.code || '').replace(/[^0-9Xx]/g, '').trim();
      if (raw.length < 8 || raw.length > 14) {
        return new Response(JSON.stringify({ error: 'Invalid barcode' }), { status: 400, headers });
      }
      try {
        if (raw.length === 10 || raw.startsWith('978') || raw.startsWith('979')) {
          const ol = await fetch(
            `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(raw)}&format=json&jscmd=data`
          );
          if (ol.ok) {
            const d = await ol.json();
            const book = d[`ISBN:${raw}`];
            if (book?.title) {
              const author = book.authors?.[0]?.name || '';
              return new Response(
                JSON.stringify({
                  found: true,
                  code: raw,
                  title: book.title,
                  brand: author || 'Book / Media',
                  category: 'Collectibles',
                  query: `${book.title} ${author}`.trim(),
                }),
                { status: 200, headers }
              );
            }
          }
        }
        const upc = await fetch(
          `https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(raw)}`
        );
        if (upc.ok) {
          const d = await upc.json();
          const item = d?.items?.[0];
          if (item?.title) {
            const brand = item.brand || '';
            return new Response(
              JSON.stringify({
                found: true,
                code: raw,
                title: item.title,
                brand: brand || 'UPC Match',
                category: 'Collectibles',
                query: `${brand} ${item.title}`.trim().slice(0, 90),
              }),
              { status: 200, headers }
            );
          }
        }
      } catch {
        // Fall through
      }
      return new Response(JSON.stringify({ found: false, code: raw, query: raw }), {
        status: 200,
        headers,
      });
    }

    // Optional Owner-Protected Gemini Vision route
    if (env.OWNER_PASSCODE) {
      const supplied = request.headers.get('x-owner-passcode') || '';
      if (supplied !== env.OWNER_PASSCODE) {
        return new Response(
          JSON.stringify({ error: 'Owner passcode required for Gemini Vision.', code: 'OWNER_LOCKED' }),
          { status: 403, headers }
        );
      }
    }

    if (!env.GEMINI_API_KEY) {
      return new Response(
        JSON.stringify({
          error: 'GEMINI_API_KEY is not configured; using free On-Device Lens + Live Web Comps.',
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
      const queries =
        Array.isArray(parsed.searchQueries) && parsed.searchQueries.length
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
