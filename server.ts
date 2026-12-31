import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { analyzePhotoWithServerClip, prewarmServerClip } from './src/server/freeClipLens';
import {
  getCloudVisionStatus,
  prewarmVisualMatcher,
  refineCompsForExactMatch,
  runHybridVisualMatch,
} from './src/server/visualMatcher';
import { buildRichDeepLinks } from './src/server/marketplaceSearch';
import { PlatformName, ThriftCategoryHint } from './src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

interface DeepLinks {
  ebaySold: string;
  depop: string;
  poshmark: string;
  mercari: string;
  grailed: string;
}

interface WebSource {
  title: string;
  url: string;
}

function buildDeepLinks(query: string): DeepLinks {
  const q = encodeURIComponent(query.trim());
  return {
    ebaySold: `https://www.ebay.com/sch/i.html?_nkw=${q}&LH_Sold=1&LH_Complete=1`,
    depop: `https://www.depop.com/search/?q=${q}`,
    poshmark: `https://poshmark.com/search?query=${q}&availability=sold_out`,
    mercari: `https://www.mercari.com/search/?keyword=${q}&itemStatuses=2`,
    grailed: `https://www.grailed.com/shop?search=${q}`,
  };
}

interface ParsedImage {
  mime_type: string;
  data: string;
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

function parseDataUrl(input: unknown): ParsedImage | null {
  if (typeof input !== 'string' || !input.startsWith('data:')) return null;
  const match = input.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.has(mime)) return null;
  return {
    mime_type: mime === 'image/jpg' ? 'image/jpeg' : mime,
    data: match[2],
  };
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) return JSON.parse(fenced[1].trim());
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('Could not parse structured appraisal JSON from Gemini Vision response.');
  }
}

function extractWebSources(interaction: { steps?: unknown[] }): WebSource[] {
  const byUrl = new Map<string, WebSource>();
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  for (const rawStep of steps) {
    const step = rawStep as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && ann.url && !byUrl.has(ann.url)) {
              byUrl.set(ann.url, {
                url: ann.url,
                title: ann.title || new URL(ann.url).hostname.replace(/^www\./, ''),
              });
            }
          }
        }
      }
    }
  }
  return Array.from(byUrl.values()).slice(0, 6);
}

const COMPS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    brand: { type: 'string', description: 'Exact brand identified visually or "Unbranded / Vintage".' },
    title: { type: 'string', description: 'Concise, exact resale listing title (Brand + Model + Colorway/Era).' },
    modelEra: {
      type: 'string',
      description: 'Exact model code, colorway, silhouette, and estimated era.',
    },
    material: {
      type: 'string',
      description: 'Primary fabric, leather, metal, or construction material observed.',
    },
    category: {
      type: 'string',
      description: 'Primary resale category (Outerwear, Apparel, Footwear, Techwear, Games, Audio, Accessories, Collectibles, Home).',
    },
    authenticityRedFlags: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 5 concrete authenticity red flags and physical field checkpoints tailored to the item.',
    },
    searchQueries: {
      type: 'array',
      items: { type: 'string' },
      description: 'Exactly 3 marketplace search queries ordered from most exact to broadest.',
    },
    fmvLow: { type: 'number', description: 'Conservative low fair market value in USD grounded in web comps.' },
    fmvMedian: { type: 'number', description: 'Expected median sold fair market value in USD grounded in web comps.' },
    fmvHigh: { type: 'number', description: 'High-end fair market value in USD for clean condition.' },
    estimatedStr: {
      type: 'number',
      description: 'Estimated 90-day Sell-Through Rate percentage from 5 to 98.',
    },
    estimatedSoldCount: {
      type: 'integer',
      description: 'Estimated 90-day comparable sold count across major marketplaces.',
    },
    estimatedActiveCount: {
      type: 'integer',
      description: 'Estimated active competing listings count.',
    },
    verdict: {
      type: 'string',
      enum: ['BUY', 'MAYBE', 'PASS'],
      description: 'BUY, MAYBE, or PASS verdict factoring in rack price, FMV, STR, and missing-tag risk.',
    },
    verdictReasoning: {
      type: 'string',
      description: '1 to 2 concise sentences explaining why this item is a BUY, MAYBE, or PASS based on live web comps.',
    },
    resaleScore: {
      type: 'integer',
      description: 'Overall thrift resale confidence score from 1 to 100.',
    },
    soldComps: {
      type: 'array',
      description: '6 realistic comparable sold price benchmarks grounded in web search across eBay, Depop, Poshmark, Mercari, and Grailed (include 1 flawed outlier marked outlier: true).',
      items: {
        type: 'object',
        properties: {
          platform: {
            type: 'string',
            enum: ['eBay', 'Depop', 'Poshmark', 'Mercari', 'Grailed'],
          },
          title: { type: 'string' },
          condition: { type: 'string' },
          dateLabel: { type: 'string' },
          price: { type: 'number' },
          shipping: { type: 'number' },
          outlier: { type: 'boolean' },
        },
        required: ['platform', 'title', 'condition', 'dateLabel', 'price', 'shipping', 'outlier'],
      },
    },
  },
  required: [
    'brand',
    'title',
    'modelEra',
    'material',
    'category',
    'authenticityRedFlags',
    'searchQueries',
    'fmvLow',
    'fmvMedian',
    'fmvHigh',
    'estimatedStr',
    'estimatedSoldCount',
    'estimatedActiveCount',
    'verdict',
    'verdictReasoning',
    'resaleScore',
    'soldComps',
  ],
};

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '25mb' }));

  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=*');
    next();
  });

  // Preserve existing GitHub repo static routes (/bots/ permit dashboard)
  app.use('/bots', express.static(path.join(__dirname, 'bots')));

  // In-memory per-IP daily rate limiter for /api/comps (protects owner's Gemini quota)
  const GEMINI_DAILY_LIMIT = Math.max(1, Number(process.env.GEMINI_DAILY_LIMIT) || 15);
  const ipQuotaMap = new Map<string, { count: number; resetAt: number }>();

  const checkIpRateLimit = (ip: string): { allowed: boolean; remaining: number } => {
    const now = Date.now();
    const record = ipQuotaMap.get(ip);
    if (!record || now > record.resetAt) {
      ipQuotaMap.set(ip, { count: 1, resetAt: now + 24 * 60 * 60 * 1000 });
      return { allowed: true, remaining: GEMINI_DAILY_LIMIT - 1 };
    }
    if (record.count >= GEMINI_DAILY_LIMIT) {
      return { allowed: false, remaining: 0 };
    }
    record.count += 1;
    return { allowed: true, remaining: GEMINI_DAILY_LIMIT - record.count };
  };

  // Quietly pre-warm free server-side OpenAI CLIP models (classifier + photo-to-photo embedder)
  prewarmServerClip();
  prewarmVisualMatcher();

  app.get('/api/health', (_req, res) => {
    const cv = getCloudVisionStatus();
    res.json({
      ok: true,
      visionConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.API_KEY),
      ownerLocked: Boolean(process.env.OWNER_PASSCODE),
      dailyLimit: GEMINI_DAILY_LIMIT,
      webGrounding: true,
      liveFreeWebComps: true,
      freeServerClipLens: true,
      photoToPhotoVisual: true,
      cloudVisionConfigured: cv.configured,
      cloudVisionAvailable: cv.available,
      cloudVisionMonthlyCap: cv.monthlyCap,
      barcodeLookup: true,
      timestamp: new Date().toISOString(),
    });
  });

  // Core Hybrid Visual Match route (100% public & uncapped photo-to-photo CLIP cosine matching + optional free-tier Cloud Vision Web Detection)
  app.post('/api/visual-match', async (req, res) => {
    try {
      const body = req.body ?? {};
      const croppedImage = typeof body.croppedImage === 'string' ? body.croppedImage : '';
      if (!parseDataUrl(croppedImage)) {
        return res.status(400).json({ error: 'A valid cropped base64 image data URL is required.' });
      }
      const allowedHints = new Set<ThriftCategoryHint>([
        'auto',
        'apparel',
        'shoes_bags',
        'games_tech',
        'glass_antiques',
      ]);
      const categoryHint: ThriftCategoryHint = allowedHints.has(body.categoryHint)
        ? body.categoryHint
        : 'auto';

      const allowedPlatforms = new Set<PlatformName>([
        'eBay',
        'Depop',
        'Poshmark',
        'Mercari',
        'Grailed',
        'PriceCharting',
      ]);
      const platform: PlatformName = allowedPlatforms.has(body.platform) ? body.platform : 'eBay';

      const rackPrice =
        Number.isFinite(Number(body.rackPrice)) && Number(body.rackPrice) >= 0
          ? Number(body.rackPrice)
          : 15;

      const extraImages: string[] = Array.isArray(body.extraImages)
        ? body.extraImages
            .filter((img: unknown): img is string => typeof img === 'string' && Boolean(parseDataUrl(img)))
            .slice(0, 4)
        : [];

      const result = await runHybridVisualMatch({
        croppedImage,
        extraImages,
        categoryHint,
        queryHint: typeof body.queryHint === 'string' ? body.queryHint.slice(0, 140) : '',
        ocrText: typeof body.ocrText === 'string' ? body.ocrText.slice(0, 320) : '',
        detectedRn: typeof body.detectedRn === 'string' ? body.detectedRn.slice(0, 24) : '',
        noTag: Boolean(body.noTag),
        rackPrice,
        platform,
      });

      return res.status(200).json({ ok: true, result });
    } catch (err: unknown) {
      console.error('[/api/visual-match error]', err);
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Visual photo matching failed.',
      });
    }
  });

  // Multi-Category Exact Match Refinement route (Poshmark + PriceCharting + eBay public comps)
  app.post('/api/refine-comps', async (req, res) => {
    try {
      const body = req.body ?? {};
      const query = typeof body.query === 'string' ? body.query.trim().slice(0, 140) : '';
      if (!query) {
        return res.status(400).json({ error: 'Search query is required to refine comps.' });
      }
      const allowedHints = new Set<ThriftCategoryHint>([
        'auto',
        'apparel',
        'shoes_bags',
        'games_tech',
        'glass_antiques',
      ]);
      const categoryHint: ThriftCategoryHint = allowedHints.has(body.categoryHint)
        ? body.categoryHint
        : 'auto';

      const data = await refineCompsForExactMatch({
        query,
        category: typeof body.category === 'string' ? body.category.slice(0, 48) : 'Apparel',
        categoryHint,
      });

      return res.status(200).json({
        ok: true,
        ...data,
        deepLinks: data.deepLinks || buildRichDeepLinks(query),
      });
    } catch (err: unknown) {
      console.error('[/api/refine-comps error]', err);
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to refine live comps.',
      });
    }
  });

  // Free Open-Source Visual Lens route (Zero API Key — 3-pass OpenAI CLIP on server so iPhone Safari never hits WASM limits)
  app.post('/api/lens', async (req, res) => {
    try {
      const image = typeof req.body?.image === 'string' ? req.body.image : '';
      if (!parseDataUrl(image)) {
        return res.status(400).json({ error: 'Valid base64 image data URL is required.' });
      }
      const analysis = await analyzePhotoWithServerClip(image);
      return res.status(200).json({
        ok: true,
        ...analysis,
      });
    } catch (err: unknown) {
      console.error('[/api/lens error]', err);
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Free visual lens analysis failed.',
      });
    }
  });

  // Free Barcode / ISBN / UPC Lookup route (Zero API Key — Open Library + UPCitemdb public trial)
  app.post('/api/barcode', async (req, res) => {
    try {
      const raw = String(req.body?.code || '').replace(/[^0-9Xx]/g, '').trim();
      if (raw.length < 8 || raw.length > 14) {
        return res.status(400).json({ error: 'Invalid barcode / UPC / ISBN code.' });
      }

      const isIsbn = raw.length === 10 || raw.startsWith('978') || raw.startsWith('979');
      if (isIsbn) {
        const olRes = await fetch(
          `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(raw)}&format=json&jscmd=data`,
          { headers: { 'User-Agent': 'ChezThriftScanner/1.0' } }
        );
        if (olRes.ok) {
          const data = (await olRes.json()) as Record<
            string,
            { title?: string; authors?: Array<{ name?: string }>; publishers?: Array<{ name?: string }> }
          >;
          const book = data[`ISBN:${raw}`];
          if (book?.title) {
            const author = book.authors?.[0]?.name || '';
            const query = `${book.title} ${author}`.trim();
            return res.status(200).json({
              found: true,
              code: raw,
              title: book.title,
              brand: author || book.publishers?.[0]?.name || 'Book / Media',
              category: 'Collectibles',
              query,
            });
          }
        }
      }

      const upcRes = await fetch(
        `https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(raw)}`,
        { headers: { Accept: 'application/json', 'User-Agent': 'ChezThriftScanner/1.0' } }
      );
      if (upcRes.ok) {
        const upcData = (await upcRes.json()) as {
          items?: Array<{ title?: string; brand?: string; category?: string }>;
        };
        const item = upcData?.items?.[0];
        if (item?.title) {
          const brand = item.brand || '';
          const query = item.title.toLowerCase().includes(brand.toLowerCase())
            ? item.title
            : `${brand} ${item.title}`.trim();
          return res.status(200).json({
            found: true,
            code: raw,
            title: item.title,
            brand: brand || 'UPC Match',
            category: item.category?.split('>')[0]?.trim() || 'Collectibles',
            query: query.slice(0, 90),
          });
        }
      }

      return res.status(200).json({
        found: false,
        code: raw,
        query: raw,
      });
    } catch {
      return res.status(200).json({
        found: false,
        code: String(req.body?.code || ''),
        query: String(req.body?.code || ''),
      });
    }
  });

  interface PoshmarkRawItem {
    id?: string;
    title?: string;
    brand?: string;
    size?: string;
    condition?: string;
    picture_url?: string;
    cover_shot?: { url_small?: string; url?: string };
    price_amount?: { val?: string };
    inventory?: { status_changed_at?: string };
  }

  // Helper: extract JSON object from Poshmark embedded catalog state (zero API key, live web sold comps + thumbnails + true total counts)
  const fetchPoshmarkCatalog = async (
    query: string,
    availability: 'sold_out' | 'available'
  ): Promise<{ items: PoshmarkRawItem[]; total: number }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const url = `https://poshmark.com/search?query=${encodeURIComponent(query)}&availability=${availability}`;
      const resp = await fetch(url, {
        signal: controller.signal,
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
      const grid = JSON.parse(html.slice(start, end)) as {
        data?: PoshmarkRawItem[];
        total_listing_count?: number;
        more?: { total?: number };
      };
      const items = Array.isArray(grid?.data) ? grid.data : [];
      const total =
        Number(grid?.more?.total) ||
        Number(grid?.total_listing_count) ||
        items.length;
      return { items, total };
    } catch {
      return { items: [], total: 0 };
    } finally {
      clearTimeout(timer);
    }
  };

  const formatCondition = (code?: string): string => {
    switch (code) {
      case 'nwt':
        return 'New With Tags';
      case 'nwot':
        return 'New Without Tags';
      case 'uln':
        return 'Like New';
      case 'ug':
        return 'Pre-Owned Good';
      case 'uf':
        return 'Pre-Owned Fair';
      default:
        return 'Pre-Owned';
    }
  };

  const formatRelativeDate = (iso?: string): string => {
    if (!iso) return 'Recent';
    const ms = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(ms) || ms < 0) return 'Recent';
    const days = Math.max(1, Math.round(ms / (1000 * 60 * 60 * 24)));
    if (days < 14) return `${days}d ago`;
    const weeks = Math.round(days / 7);
    if (weeks < 9) return `${weeks}w ago`;
    return `${Math.round(days / 30)}mo ago`;
  };

  const STOP_ADJECTIVES = new Set([
    'vintage',
    'retro',
    'pre-owned',
    'classic',
    'heavyweight',
    'modern',
    'casual',
    'basic',
    'charcoal',
    'forest',
    'olive',
    'cream',
    'burgundy',
    'tan',
    'grey',
    'gray',
    'brown',
    'black',
    'white',
    'blue',
    'navy',
    'red',
    'green',
    'tone',
    'collectible',
    'genuine',
  ]);

  const broadenQuery = (q: string): string | null => {
    const words = q
      .replace(/[^a-zA-Z0-9\s'-]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    const core = words.filter((w) => !STOP_ADJECTIVES.has(w.toLowerCase()));
    if (core.length >= 2 && core.join(' ').toLowerCase() !== q.toLowerCase()) {
      return core.slice(0, 3).join(' ');
    }
    if (words.length > 2) {
      return words.slice(0, 2).join(' ');
    }
    return null;
  };

  // Free Live Web Comps route (Zero API Key — pulls real sold & active comps + thumbnails + true STR)
  app.post('/api/web-comps', async (req, res) => {
    try {
      const { query = '', fallbackQuery = '' } = req.body ?? {};
      const cleanQuery = typeof query === 'string' ? query.trim().slice(0, 140) : '';
      const cleanFallback =
        typeof fallbackQuery === 'string' ? fallbackQuery.trim().slice(0, 140) : '';

      if (!cleanQuery) {
        return res.status(400).json({ error: 'Missing search query for live web comps.' });
      }

      let activeQuery = cleanQuery;
      let [soldRes, activeRes] = await Promise.all([
        fetchPoshmarkCatalog(activeQuery, 'sold_out'),
        fetchPoshmarkCatalog(activeQuery, 'available'),
      ]);

      const parseSoldItems = (items: PoshmarkRawItem[]) =>
        items
          .map((item) => ({
            id: String(item.id || ''),
            title: String(item.title || '').trim(),
            brand: String(item.brand || '').trim(),
            size: item.size ? String(item.size).trim() : undefined,
            imageUrl: item.cover_shot?.url_small || item.cover_shot?.url || item.picture_url || undefined,
            price: Number(item.price_amount?.val || 0),
            condition: formatCondition(item.condition),
            soldAt: item.inventory?.status_changed_at,
            dateLabel: formatRelativeDate(item.inventory?.status_changed_at),
          }))
          .filter(
            (x) =>
              x.id &&
              x.title &&
              Number.isFinite(x.price) &&
              x.price >= 3 &&
              x.price <= 5000
          );

      let validSold = parseSoldItems(soldRes.items);

      // Progressive query broadening if specific query returns <3 sold comps
      if (validSold.length < 3) {
        const retryQuery =
          (cleanFallback && cleanFallback.toLowerCase() !== activeQuery.toLowerCase()
            ? cleanFallback
            : broadenQuery(activeQuery)) || null;
        if (retryQuery) {
          const [retrySold, retryActive] = await Promise.all([
            fetchPoshmarkCatalog(retryQuery, 'sold_out'),
            fetchPoshmarkCatalog(retryQuery, 'available'),
          ]);
          const retryValid = parseSoldItems(retrySold.items);
          if (retryValid.length > validSold.length) {
            activeQuery = retryQuery;
            soldRes = retrySold;
            activeRes = retryActive;
            validSold = retryValid;
          }
        }
      }

      if (!validSold.length) {
        return res.status(200).json({
          found: false,
          query: activeQuery,
          soldCount: 0,
          activeCount: activeRes.total,
          comps: [],
          webSources: [],
          deepLinks: buildDeepLinks(activeQuery),
        });
      }

      // Compute median across all retrieved sold items to flag extreme outliers accurately
      const sortedPrices = validSold.map((c) => c.price).sort((a, b) => a - b);
      const mid = Math.floor(sortedPrices.length / 2);
      const rawMedian =
        sortedPrices.length % 2 !== 0
          ? sortedPrices[mid]
          : (sortedPrices[mid - 1] + sortedPrices[mid]) / 2;

      // Sort oldest-to-newest for chronological StockX-style price chart plotting
      const top10 = validSold.slice(0, 10).sort((a, b) => {
        const ta = a.soldAt ? new Date(a.soldAt).getTime() : 0;
        const tb = b.soldAt ? new Date(b.soldAt).getTime() : 0;
        return ta - tb;
      });

      const comps = top10.map((c) => {
        const isOutlier = c.price < rawMedian * 0.42 || c.price > rawMedian * 2.35;
        return {
          id: `live-posh-${c.id}`,
          platform: 'Poshmark' as const,
          title: c.title,
          condition: c.condition,
          dateLabel: c.dateLabel,
          price: c.price,
          shipping: 7.97,
          outlier: isOutlier,
          url: `https://poshmark.com/listing/${c.id}`,
          imageUrl: c.imageUrl,
          size: c.size,
        };
      });

      const cleanPrices = comps.filter((c) => !c.outlier).map((c) => c.price);
      const usePrices = cleanPrices.length ? cleanPrices : comps.map((c) => c.price);
      const sClean = [...usePrices].sort((a, b) => a - b);
      const cMid = Math.floor(sClean.length / 2);
      const fmvMedian =
        sClean.length % 2 !== 0 ? sClean[cMid] : (sClean[cMid - 1] + sClean[cMid]) / 2;
      const fmvLow = sClean[0];
      const fmvHigh = sClean[sClean.length - 1];

      // TRUE Sell-Through Rate from real total sold vs real total active catalog listings
      const soldCount = Math.max(validSold.length, soldRes.total);
      const activeCount = Math.max(1, activeRes.total);
      const estimatedStr = Math.min(
        96,
        Math.max(8, Math.round((soldCount / (soldCount + activeCount)) * 100))
      );

      // Detect most common real brand returned by live sold comps
      const brandFreq = new Map<string, number>();
      for (const item of validSold.slice(0, 14)) {
        if (item.brand && item.brand.toLowerCase() !== 'none' && item.brand.toLowerCase() !== 'vintage') {
          brandFreq.set(item.brand, (brandFreq.get(item.brand) || 0) + 1);
        }
      }
      let topBrand = '';
      let maxB = 0;
      for (const [b, cnt] of brandFreq.entries()) {
        if (cnt > maxB) {
          maxB = cnt;
          topBrand = b;
        }
      }

      const webSources: WebSource[] = comps.slice(-6).reverse().map((c) => ({
        title: `${c.title} — Sold $${c.price.toFixed(0)} (Poshmark)`,
        url: c.url,
      }));

      return res.status(200).json({
        found: true,
        query: activeQuery,
        topBrand,
        fmvLow,
        fmvMedian,
        fmvHigh,
        soldCount,
        activeCount,
        estimatedStr,
        comps,
        webSources,
        deepLinks: buildDeepLinks(activeQuery),
      });
    } catch (err: unknown) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Live web comps lookup failed.',
      });
    }
  });

  app.post('/api/comps', async (req, res) => {
    try {
      // Optional owner-only lock so public visitors cannot burn through your Gemini quota
      const ownerPasscode = process.env.OWNER_PASSCODE;
      if (ownerPasscode) {
        const supplied = String(req.headers['x-owner-passcode'] || '');
        if (supplied !== ownerPasscode) {
          return res.status(403).json({
            error: 'Gemini Vision is locked to the site owner. Use the free On-Device Lens + Live Web mode instead.',
            code: 'OWNER_LOCKED',
          });
        }
      }

      // Per-IP daily scan quota guard
      const clientIp =
        String(req.headers['x-forwarded-for'] || '')
          .split(',')[0]
          .trim() ||
        req.socket.remoteAddress ||
        'unknown';
      const quota = checkIpRateLimit(clientIp);
      if (!quota.allowed) {
        return res.status(429).json({
          error: `Daily Gemini Vision cap reached (${GEMINI_DAILY_LIMIT}/day). Continuing with free On-Device Lens + Live Web Comps.`,
          code: 'RATE_LIMITED',
        });
      }

      const {
        photos = {},
        noTag = false,
        rackPrice = 15,
        query = '',
        platform = 'eBay',
      } = req.body ?? {};

      const frontImg = parseDataUrl(photos?.front);
      const tagImg = !noTag ? parseDataUrl(photos?.tag) : null;
      const detailImg = parseDataUrl(photos?.detail);

      const hasPhotos = Boolean(frontImg || tagImg || detailImg);
      const cleanQuery = typeof query === 'string' ? query.trim().slice(0, 200) : '';
      const numericRack = Number.isFinite(Number(rackPrice)) && Number(rackPrice) >= 0 ? Number(rackPrice) : 15;

      if (!hasPhotos && !cleanQuery) {
        return res.status(400).json({
          error: 'Snap or upload at least one photo, or enter an item note to scan.',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Server Gemini API key is not configured.',
          code: 'MISSING_API_KEY',
        });
      }

      const inputBlocks: Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = [];

      if (frontImg) {
        inputBlocks.push({ type: 'text', text: 'Photo 1 — Front / Main Visual Subject:' });
        inputBlocks.push({ type: 'image', mime_type: frontImg.mime_type, data: frontImg.data });
      }
      if (tagImg) {
        inputBlocks.push({ type: 'text', text: 'Photo 2 — Brand / Care / RN# Tag close-up:' });
        inputBlocks.push({ type: 'image', mime_type: tagImg.mime_type, data: tagImg.data });
      }
      if (detailImg) {
        inputBlocks.push({ type: 'text', text: 'Photo 3 — Hardware, stitching, sole, or flaw close-up:' });
        inputBlocks.push({ type: 'image', mime_type: detailImg.mime_type, data: detailImg.data });
      }

      const promptLines = [
        'Act like Google Lens for thrifting & resale appraisal:',
        '1. Visually identify the EXACT item in the photo(s): brand, model name/code, colorway, material, and era (even without visible tags).',
        '2. Use Google Search to check LIVE current resale & sold prices on eBay, Depop, Poshmark, Mercari, Grailed, or PriceCharting for this exact item.',
        `No Tag / Missing Label flag: ${noTag ? 'TRUE (apply tagless discount & add tagless authentication checks)' : 'FALSE'}.`,
        `Store Rack Price: $${numericRack.toFixed(2)} USD. Target Marketplace: ${typeof platform === 'string' ? platform : 'eBay'}.`,
      ];

      if (cleanQuery) {
        promptLines.push(`User item note: "${cleanQuery}".`);
      }

      promptLines.push(
        'If Sell-Through Rate (STR) is below 40%, favor PASS or MAYBE unless rack price is exceptionally low.',
        'Return strictly valid JSON with keys: brand, title, modelEra, material, category, authenticityRedFlags, searchQueries (3 strings), fmvLow, fmvMedian, fmvHigh, estimatedStr, estimatedSoldCount, estimatedActiveCount, verdict ("BUY"|"MAYBE"|"PASS"), verdictReasoning, resaleScore, soldComps.'
      );

      inputBlocks.push({ type: 'text', text: promptLines.join('\n') });

      const systemInstruction =
        'You are an expert Google-Lens-style visual resale appraiser for thrifting (vintage apparel, sneakers, workwear, techwear, retro video games, cameras, audio gear, handbags, glassware, and collectibles). First identify the exact item visually from the image, then ground pricing in live Google Search resale comps. Never fabricate certainty when details are obscured.';

      // Use Gemini Vision + Live Google Search Grounding
      let interaction;
      try {
        interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: systemInstruction,
          input: inputBlocks,
          tools: [{ type: 'google_search' }],
          store: false,
          generation_config: {
            thinking_level: 'low',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: COMPS_RESPONSE_SCHEMA,
          },
        });
      } catch (firstErr) {
        // Fallback if tools + response_format cannot be combined on current tier: keep live google_search grounding!
        console.warn('[/api/comps] Retrying Google Search grounded Vision without response_format:', firstErr);
        interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: `${systemInstruction} Output ONLY a single raw JSON object (no markdown prose outside JSON).`,
          input: inputBlocks,
          tools: [{ type: 'google_search' }],
          store: false,
          generation_config: {
            thinking_level: 'low',
          },
        });
      }

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'Gemini Vision returned an empty response. Please retry.',
          code: 'EMPTY_RESPONSE',
        });
      }

      const parsed = extractJsonObject(rawText);
      const webSources = extractWebSources(interaction as unknown as { steps?: unknown[] });

      const rawQueries = Array.isArray(parsed.searchQueries) ? parsed.searchQueries : [];
      const queries: string[] = rawQueries
        .filter((q: unknown): q is string => typeof q === 'string' && q.trim().length > 0)
        .slice(0, 3);
      const bestQuery = queries[0] || String(parsed.title || cleanQuery || 'vintage thrift item');
      while (queries.length < 3) {
        queries.push(
          queries.length === 1
            ? `${String(parsed.brand || '')} ${String(parsed.category || '')}`.trim() || bestQuery
            : bestQuery
        );
      }

      const deepLinks = buildDeepLinks(bestQuery);
      const rawComps = Array.isArray(parsed.soldComps) ? parsed.soldComps : [];

      return res.status(200).json({
        source: 'gemini-vision',
        noTag: Boolean(noTag),
        brand: String(parsed.brand || 'Unbranded'),
        title: String(parsed.title || bestQuery),
        modelEra: String(parsed.modelEra || 'Era unverified'),
        material: String(parsed.material || 'Mixed / Unverified'),
        category: String(parsed.category || 'Apparel'),
        authenticityRedFlags: Array.isArray(parsed.authenticityRedFlags)
          ? parsed.authenticityRedFlags.map(String).slice(0, 6)
          : ['Verify stitching, hardware engravings, and live sold comps before purchasing.'],
        searchQueries: queries,
        fmvLow: Math.max(1, Number(parsed.fmvLow) || 15),
        fmvMedian: Math.max(1, Number(parsed.fmvMedian) || 35),
        fmvHigh: Math.max(1, Number(parsed.fmvHigh) || 55),
        estimatedStr: Math.min(99, Math.max(1, Math.round(Number(parsed.estimatedStr) || 45))),
        estimatedSoldCount: Math.max(1, Math.round(Number(parsed.estimatedSoldCount) || 18)),
        estimatedActiveCount: Math.max(1, Math.round(Number(parsed.estimatedActiveCount) || 22)),
        verdict: ['BUY', 'MAYBE', 'PASS'].includes(String(parsed.verdict))
          ? String(parsed.verdict)
          : 'MAYBE',
        verdictReasoning: String(
          parsed.verdictReasoning || 'Visual identification grounded in live web comps; verify before buying.'
        ),
        resaleScore: Math.min(99, Math.max(5, Math.round(Number(parsed.resaleScore) || 60))),
        soldComps: rawComps.slice(0, 8).map((c: Record<string, unknown>, idx: number) => ({
          id: `ai-comp-${idx}`,
          platform: ['eBay', 'Depop', 'Poshmark', 'Mercari', 'Grailed'].includes(String(c.platform))
            ? String(c.platform)
            : 'eBay',
          title: String(c.title || bestQuery),
          condition: String(c.condition || 'Pre-Owned'),
          dateLabel: String(c.dateLabel || `${(idx + 1) * 3}d ago`),
          price: Math.max(1, Number(c.price) || Number(parsed.fmvMedian) || 30),
          shipping: Math.max(0, Number(c.shipping) || 7.5),
          outlier: Boolean(c.outlier),
        })),
        deepLinks,
        webSources,
        disclaimer:
          'Needs human verification — AI visual appraisal and live web comp ranges are estimates, not authentication guarantees. Verify stitching, RN#/serials, and live sold comps before purchasing.',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unexpected server error during vision appraisal.';
      console.error('[/api/comps error]', err);
      const status = message.includes('API_KEY') || message.includes('PERMISSION_DENIED') ? 403 : 500;
      return res.status(status).json({
        error: message,
        code: 'VISION_FAILED',
      });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Chez Thrift Scanner server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
