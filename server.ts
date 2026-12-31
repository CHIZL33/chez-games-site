import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client (never exposed to browser)
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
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

const COMPS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    brand: { type: 'string', description: 'Identified brand name or "Unbranded / Vintage".' },
    title: { type: 'string', description: 'Concise, accurate resale listing title.' },
    modelEra: {
      type: 'string',
      description: 'Exact model code, silhouette, and estimated era (e.g., "J97 Moss Blanket-Lined · Late 1990s").',
    },
    material: {
      type: 'string',
      description: 'Primary fabric, shell, metal, or construction material observed.',
    },
    category: {
      type: 'string',
      description: 'Primary resale category (Outerwear, Apparel, Footwear, Techwear, Games, Audio, Accessories, Collectibles, Home).',
    },
    authenticityRedFlags: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 5 concrete authenticity red flags and physical field checkpoints tailored to the item and whether tags are missing.',
    },
    searchQueries: {
      type: 'array',
      items: { type: 'string' },
      description: 'Exactly 3 marketplace search queries ordered from most exact to broadest.',
    },
    fmvLow: { type: 'number', description: 'Conservative low fair market value in USD.' },
    fmvMedian: { type: 'number', description: 'Expected median sold fair market value in USD.' },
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
      description: '1 to 2 concise sentences explaining why this item is a BUY, MAYBE, or PASS.',
    },
    resaleScore: {
      type: 'integer',
      description: 'Overall thrift resale confidence score from 1 to 100.',
    },
    soldComps: {
      type: 'array',
      description: '6 realistic comparable sold price benchmarks across eBay, Depop, Poshmark, Mercari, and Grailed (include 1 damaged/flawed outlier marked outlier: true).',
      items: {
        type: 'object',
        properties: {
          platform: {
            type: 'string',
            enum: ['eBay', 'Depop', 'Poshmark', 'Mercari', 'Grailed'],
          },
          title: { type: 'string' },
          condition: { type: 'string' },
          dateLabel: { type: 'string', description: 'Relative or short date like "3d ago", "1w ago", "18d ago".' },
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

  // Preserve existing GitHub repo static routes (/bots/ permit dashboard)
  app.use('/bots', express.static(path.join(__dirname, 'bots')));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      visionConfigured: Boolean(process.env.GEMINI_API_KEY),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/comps', async (req, res) => {
    try {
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
          error: 'Upload at least one photo (Front, Tag, or Hardware) or provide an item query.',
        });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
          code: 'MISSING_API_KEY',
        });
      }

      const inputBlocks: Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = [];

      if (frontImg) {
        inputBlocks.push({ type: 'text', text: 'Photo 1 — Front / Full Item view:' });
        inputBlocks.push({ type: 'image', mime_type: frontImg.mime_type, data: frontImg.data });
      }
      if (tagImg) {
        inputBlocks.push({ type: 'text', text: 'Photo 2 — Brand / Care / RN# Tag close-up:' });
        inputBlocks.push({ type: 'image', mime_type: tagImg.mime_type, data: tagImg.data });
      }
      if (detailImg) {
        inputBlocks.push({ type: 'text', text: 'Photo 3 — Hardware, stitching, zipper, or flaw close-up:' });
        inputBlocks.push({ type: 'image', mime_type: detailImg.mime_type, data: detailImg.data });
      }

      const promptLines = [
        'Analyze this secondhand/thrift item for resale valuation and authentication.',
        `No Tag / Missing Label flag: ${noTag ? 'TRUE (neck/brand/care tag is missing or cut out — penalize confidence, highlight tagless authentication checks, and warn about resale discount)' : 'FALSE'}.`,
        `Store Rack Price: $${numericRack.toFixed(2)} USD.`,
        `Target Primary Marketplace: ${typeof platform === 'string' ? platform : 'eBay'}.`,
      ];

      if (cleanQuery) {
        promptLines.push(`User item note / search hint: "${cleanQuery}".`);
      }

      promptLines.push(
        'Provide realistic, conservative resale numbers based on current secondhand market knowledge.',
        'If Sell-Through Rate (STR) is below 40%, favor PASS or MAYBE unless rack price is exceptionally low.',
        'Return strictly valid JSON matching the requested schema.'
      );

      inputBlocks.push({ type: 'text', text: promptLines.join('\n') });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are a veteran vintage and secondhand resale appraiser (workwear, streetwear, archival techwear, retro video games, vintage electronics, footwear, and collectibles). You give sharp, conservative, realistic Fair Market Value estimates, honest Sell-Through Rates (STR), specific stitching/hardware/tag authenticity red flags, and crisp marketplace search queries. Never inflate values or hallucinate certainty when tags are missing.',
        input: inputBlocks,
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

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'Gemini Vision returned an empty response. Please retry.',
          code: 'EMPTY_RESPONSE',
        });
      }

      const parsed = JSON.parse(rawText);
      const queries: string[] = Array.isArray(parsed.searchQueries)
        ? parsed.searchQueries.filter((q: unknown) => typeof q === 'string' && q.trim().length > 0).slice(0, 3)
        : [];
      const bestQuery = queries[0] || parsed.title || cleanQuery || 'vintage thrift item';
      while (queries.length < 3) {
        queries.push(queries.length === 1 ? `${parsed.brand || ''} ${parsed.category || ''}`.trim() || bestQuery : bestQuery);
      }

      const deepLinks = buildDeepLinks(bestQuery);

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
        verdict: ['BUY', 'MAYBE', 'PASS'].includes(parsed.verdict) ? parsed.verdict : 'MAYBE',
        verdictReasoning: String(
          parsed.verdictReasoning || 'Estimate generated from visual cues; confirm with live sold listings.'
        ),
        resaleScore: Math.min(99, Math.max(5, Math.round(Number(parsed.resaleScore) || 60))),
        soldComps: Array.isArray(parsed.soldComps)
          ? parsed.soldComps.slice(0, 8).map((c: Record<string, unknown>, idx: number) => ({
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
            }))
          : [],
        deepLinks,
        disclaimer:
          'Needs human verification — AI visual appraisal & market estimates are not authentication guarantees. Verify stitching, RN#/serials, and live sold comps before purchasing.',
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
