import { env, pipeline, RawImage } from '@huggingface/transformers';
import {
  PlatformName,
  SoldComp,
  ThriftCategoryHint,
  VERIFICATION_DISCLAIMER,
  VerdictType,
  VisualMatchCandidate,
  WebEntityMatch,
  WebSource,
} from '../types';
import { analyzePhotoWithServerClip } from './freeClipLens';
import {
  buildRichDeepLinks,
  fetchMultiCategoryCandidates,
  isSafeHttpUrl,
  RawMarketplaceCandidate,
} from './marketplaceSearch';
import { analyzeVintageTagIntel } from './vintageTagIntel';

env.allowLocalModels = false;

// Explicit allowlist of trusted marketplace image CDN hosts for safe server-side thumbnail fetching
const ALLOWED_THUMBNAIL_HOSTS = new Set([
  'di2ponv0v5otw.cloudfront.net',
  'd2h1pu99sxkfvn.cloudfront.net',
  'i.ebayimg.com',
  'storage.googleapis.com',
  'www.pricecharting.com',
  'images.pricecharting.com',
  'u-mercari-images.mercdn.net',
  'media-photos.depop.com',
  'images.stockx.com',
  'upload.wikimedia.org',
  'shopgoodwillimages.azureedge.net',
]);

function isAllowedThumbnailUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    // Block loopback, private, and link-local hosts explicitly
    if (
      host === 'localhost' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host === '::1'
    ) {
      return null;
    }
    if (!ALLOWED_THUMBNAIL_HOSTS.has(host)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

// Monthly Google Cloud Vision free-tier guard (default 950 / 1,000 permanent free units/month)
const MAX_MONTHLY_VISION_CALLS = Math.min(
  980,
  Math.max(10, Number(process.env.CLOUD_VISION_MONTHLY_CAP) || 950)
);
let visionMonthKey = '';
let visionMonthCount = 0;

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function getCloudVisionStatus(): {
  configured: boolean;
  usedThisMonth: number;
  monthlyCap: number;
  available: boolean;
} {
  const key = process.env.GOOGLE_CLOUD_VISION_API_KEY?.trim();
  const mk = getCurrentMonthKey();
  if (visionMonthKey !== mk) {
    visionMonthKey = mk;
    visionMonthCount = 0;
  }
  const configured = Boolean(key);
  return {
    configured,
    usedThisMonth: visionMonthCount,
    monthlyCap: MAX_MONTHLY_VISION_CALLS,
    available: configured && visionMonthCount < MAX_MONTHLY_VISION_CALLS,
  };
}

interface CloudVisionWebResult {
  bestGuessLabels: string[];
  webEntities: WebEntityMatch[];
  matchingPages: WebSource[];
  similarImageUrls: string[];
}

async function runCloudVisionWebDetection(base64Content: string): Promise<CloudVisionWebResult | null> {
  const status = getCloudVisionStatus();
  const apiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY?.trim();
  if (!status.available || !apiKey) return null;

  visionMonthCount += 1;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);
  try {
    const resp = await fetch(
      `https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [
            {
              image: { content: base64Content },
              features: [{ type: 'WEB_DETECTION', maxResults: 10 }],
            },
          ],
        }),
      }
    );
    if (!resp.ok) return null;

    const data = (await resp.json()) as {
      responses?: Array<{
        webDetection?: {
          bestGuessLabels?: Array<{ label?: string }>;
          webEntities?: Array<{ description?: string; score?: number }>;
          pagesWithMatchingImages?: Array<{ url?: string; pageTitle?: string }>;
          visuallySimilarImages?: Array<{ url?: string }>;
        };
      }>;
    };

    const wd = data?.responses?.[0]?.webDetection;
    if (!wd) return null;

    const bestGuessLabels = (wd.bestGuessLabels || [])
      .map((l) => String(l.label || '').trim())
      .filter(Boolean);

    const webEntities: WebEntityMatch[] = (wd.webEntities || [])
      .map((e) => ({
        label: String(e.description || '').trim(),
        score: Math.round((Number(e.score) || 0) * 100),
      }))
      .filter((e) => e.label.length >= 2 && e.score >= 30)
      .slice(0, 8);

    const matchingPages: WebSource[] = (wd.pagesWithMatchingImages || [])
      .map((p) => {
        const safeUrl = isSafeHttpUrl(p.url);
        if (!safeUrl) return null;
        const cleanTitle = String(p.pageTitle || '')
          .replace(/<[^>]+>/g, '')
          .trim();
        return {
          title: cleanTitle || new URL(safeUrl).hostname.replace(/^www\./, ''),
          url: safeUrl,
        };
      })
      .filter((x): x is WebSource => Boolean(x))
      .slice(0, 6);

    const similarImageUrls = (wd.visuallySimilarImages || [])
      .map((img) => isSafeHttpUrl(img.url))
      .filter((x): x is string => Boolean(x))
      .slice(0, 6);

    return { bestGuessLabels, webEntities, matchingPages, similarImageUrls };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// =========================================================================
// TRUE IMAGE-TO-IMAGE CLIP EMBEDDING ENGINE (Server-Side, $0, Uncapped!)
// =========================================================================

type FeatureExtractorFn = (
  image: unknown,
  options?: { pooling?: string; normalize?: boolean }
) => Promise<{ data: Float32Array | number[]; dims?: number[] }>;

let imageEmbedderPromise: Promise<FeatureExtractorFn> | null = null;
const embeddingCache = new Map<string, Float32Array>();
const MAX_EMBEDDING_CACHE = 600;

function getImageEmbedder(): Promise<FeatureExtractorFn> {
  if (!imageEmbedderPromise) {
    imageEmbedderPromise = pipeline(
      'image-feature-extraction',
      'Xenova/clip-vit-base-patch32',
      { dtype: 'q8' }
    ).then((pipe) => pipe as unknown as FeatureExtractorFn);
  }
  return imageEmbedderPromise;
}

export function prewarmVisualMatcher(): void {
  setTimeout(() => {
    getImageEmbedder().catch(() => {
      imageEmbedderPromise = null;
    });
  }, 2500);
}

/**
 * Pool and L2-normalize any CLIP vision output tensor ([1, 512], [1, 768], or [1, 50, 768])
 * into a single unit-length Float32Array vector for exact cosine similarity comparison.
 */
function toNormalizedVector(tensor: { data: Float32Array | number[]; dims?: number[] }): Float32Array {
  const raw = tensor.data;
  const dims = tensor.dims || [1, raw.length];

  let vec: Float32Array;
  if (dims.length === 3) {
    // [batch=1, seqLen, hiddenDim] -> use CLS token (index 0) blended with mean patch embedding
    const seqLen = dims[1];
    const hidden = dims[2];
    vec = new Float32Array(hidden);
    for (let j = 0; j < hidden; j++) {
      let sum = 0;
      for (let t = 0; t < seqLen; t++) {
        sum += Number(raw[t * hidden + j]) || 0;
      }
      const meanVal = sum / Math.max(1, seqLen);
      const clsVal = Number(raw[j]) || 0;
      // Blend CLS + mean spatial patch representation for strong graphic & silhouette matching
      vec[j] = clsVal * 0.6 + meanVal * 0.4;
    }
  } else {
    vec = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      vec[i] = Number(raw[i]) || 0;
    }
  }

  let normSq = 0;
  for (let i = 0; i < vec.length; i++) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < vec.length; i++) {
    vec[i] /= norm;
  }
  return vec;
}

function dotProductCosine(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

async function embedRawImage(rawImg: RawImage): Promise<Float32Array> {
  const extractor = await getImageEmbedder();
  const out = await extractor(rawImg);
  return toNormalizedVector(out);
}

async function embedDataUrl(dataUrl: string): Promise<Float32Array> {
  const match = dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw new Error('Invalid base64 image data URL');
  const buf = Buffer.from(match[2], 'base64');
  const blob = new Blob([buf], { type: match[1] });
  const rawImg = await RawImage.fromBlob(blob);
  return embedRawImage(rawImg);
}

async function embedThumbnailUrl(url: string): Promise<Float32Array | null> {
  const safeUrl = isAllowedThumbnailUrl(url);
  if (!safeUrl) return null;

  const cached = embeddingCache.get(safeUrl);
  if (cached) return cached;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const resp = await fetch(safeUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ChezThriftScanner/2.0',
        Accept: 'image/jpeg,image/png,image/webp,image/*',
      },
    });
    if (!resp.ok) return null;
    const contentLength = Number(resp.headers.get('content-length') || 0);
    if (contentLength > 3 * 1024 * 1024) return null;

    const ab = await resp.arrayBuffer();
    if (ab.byteLength < 256 || ab.byteLength > 3 * 1024 * 1024) return null;

    const contentType = resp.headers.get('content-type') || 'image/jpeg';
    const blob = new Blob([ab], { type: contentType.split(';')[0] });
    const rawImg = await RawImage.fromBlob(blob);
    const vec = await embedRawImage(rawImg);

    if (embeddingCache.size >= MAX_EMBEDDING_CACHE) {
      const oldestKey = embeddingCache.keys().next().value;
      if (oldestKey) embeddingCache.delete(oldestKey);
    }
    embeddingCache.set(safeUrl, vec);
    return vec;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Calibrate CLIP ViT-B/32 real-world cross-lighting image-to-image cosine similarity:
 * - Unrelated items typically score ~0.46–0.58
 * - Same category / similar style scores ~0.64–0.72
 * - Visually close same-garment / same-product photos across different cameras/angles score ~0.73–0.86
 * - Near-identical photos score ~0.88–0.96
 */
function cosineToVisualPercent(cos: number): number {
  if (cos <= 0.48) return Math.max(15, Math.round(15 + (cos / 0.48) * 15));
  if (cos <= 0.66) return Math.round(30 + ((cos - 0.48) / 0.18) * 34); // 30%..64%
  if (cos <= 0.84) return Math.round(64 + ((cos - 0.66) / 0.18) * 30); // 64%..94%
  return Math.min(99, Math.round(94 + ((cos - 0.84) / 0.12) * 5)); // 94%..99%
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx]);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function calcMedian(nums: number[]): number {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 !== 0 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function categoryHintToLabel(hint: ThriftCategoryHint, fallback: string): string {
  switch (hint) {
    case 'apparel':
      return 'Apparel';
    case 'shoes_bags':
      return 'Footwear';
    case 'games_tech':
      return 'Games';
    case 'glass_antiques':
      return 'Collectibles';
    default:
      return fallback;
  }
}

function cleanOcrHint(raw?: string): string {
  if (!raw) return '';
  const words = raw
    .replace(/[^a-zA-Z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && /[a-zA-Z0-9]/.test(w));
  return words.slice(0, 6).join(' ').trim();
}

export interface VisualMatchInput {
  croppedImage: string;
  extraImages?: string[];
  categoryHint?: ThriftCategoryHint;
  queryHint?: string;
  ocrText?: string;
  detectedRn?: string;
  noTag?: boolean;
  rackPrice?: number;
  platform?: PlatformName;
}

/**
 * Fuse multiple unit-normalized angle embeddings (e.g., Front + Back + Tag/Detail)
 * into a primary-weighted unit vector for multi-view visual matching.
 */
function fuseAngleVectors(primary: Float32Array, extras: Float32Array[]): Float32Array {
  if (!extras.length) return primary;
  const len = primary.length;
  const fused = new Float32Array(len);
  const primaryWeight = 0.68;
  const extraWeight = (1 - primaryWeight) / extras.length;

  for (let i = 0; i < len; i++) {
    let val = primary[i] * primaryWeight;
    for (const v of extras) {
      val += (v[i] || 0) * extraWeight;
    }
    fused[i] = val;
  }

  let normSq = 0;
  for (let i = 0; i < len; i++) normSq += fused[i] * fused[i];
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < len; i++) fused[i] /= norm;
  return fused;
}

/**
 * Core Hybrid Visual Search Engine:
 * 1. Optional Google Cloud Vision WEB_DETECTION (strictly capped inside 1,000/mo free tier).
 * 2. Always-on uncapped multi-angle CLIP visual encoder + vintage tag/RN#/era decoder.
 * 3. Multi-category candidate fetching (Poshmark + ShopGoodwill + PriceCharting + eBay public listings).
 * 4. TRUE multi-view photo-to-photo CLIP cosine similarity ranking against real listing photos!
 */
export async function runHybridVisualMatch(input: VisualMatchInput) {
  const {
    croppedImage,
    extraImages = [],
    categoryHint = 'auto',
    queryHint = '',
    ocrText = '',
    detectedRn = '',
    noTag = false,
    rackPrice = 15,
    platform = 'eBay',
  } = input;

  const base64Match = croppedImage.match(/^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!base64Match) {
    throw new Error('A valid cropped base64 image data URL is required.');
  }

  const validExtras = extraImages
    .filter((img) => typeof img === 'string' && /^data:[^;]+;base64,[A-Za-z0-9+/=]+$/.test(img))
    .slice(0, 4);
  const angleCount = 1 + validExtras.length;

  // Step 1: Run (a) Primary + Extra Angle CLIP Embeddings, (b) CLIP Category/Brand/Color Discovery,
  // (c) Optional Cloud Vision Web Detection, and (d) Vintage Tag / RN# / Era Intel in parallel!
  const [primaryVector, extraVectorsRaw, clipSignals, cloudVision] = await Promise.all([
    embedDataUrl(croppedImage),
    Promise.all(validExtras.map((img) => embedDataUrl(img).catch(() => null))),
    analyzePhotoWithServerClip(croppedImage),
    runCloudVisionWebDetection(base64Match[2]),
  ]);

  const extraVectors = extraVectorsRaw.filter((v): v is Float32Array => Boolean(v));
  const queryVector = fuseAngleVectors(primaryVector, extraVectors);
  const allAngleVectors = [primaryVector, ...extraVectors];

  const tagIntel = analyzeVintageTagIntel({
    combinedOcrText: `${ocrText} ${queryHint}`.trim(),
    detectedRn,
  });

  const topClip = clipSignals.topMatches[0];
  const detectedBrand =
    tagIntel?.rnBrand ||
    cloudVision?.webEntities?.[0]?.label ||
    clipSignals.detectedBrand ||
    topClip?.brandHint ||
    '';
  const detectedColor = clipSignals.detectedColor || '';
  const cleanedOcr = cleanOcrHint(ocrText);
  const cleanedHint = queryHint.trim().slice(0, 120);

  // Build smart, visually-grounded discovery queries (incorporating vintage tag/era/RN intel when present!)
  const querySet: string[] = [];
  const pushQuery = (q?: string) => {
    const clean = (q || '').replace(/\s+/g, ' ').trim();
    if (clean.length >= 2 && !querySet.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      querySet.push(clean);
    }
  };

  if (cleanedHint) {
    pushQuery(cleanedHint);
  }
  if (tagIntel?.queryBoost && topClip) {
    const shortNoun = topClip.fallbackQuery.split(' ').slice(-2).join(' ');
    pushQuery(`${tagIntel.queryBoost} ${shortNoun}`);
  }
  if (cloudVision?.bestGuessLabels?.[0]) {
    pushQuery(cloudVision.bestGuessLabels[0]);
  }
  if (cloudVision?.webEntities?.length && cloudVision.webEntities.length >= 2) {
    pushQuery(`${cloudVision.webEntities[0].label} ${cloudVision.webEntities[1].label}`);
  }
  if (cleanedOcr && topClip) {
    const shortNoun = topClip.fallbackQuery.split(' ').slice(-2).join(' ');
    if (cleanedOcr.toLowerCase().includes(shortNoun.toLowerCase())) {
      pushQuery(cleanedOcr);
    } else {
      pushQuery(`${cleanedOcr} ${shortNoun}`);
    }
  }
  if (detectedBrand && topClip) {
    const bLow = detectedBrand.toLowerCase();
    const qBase = topClip.query.toLowerCase().includes(bLow)
      ? topClip.query
      : `${detectedBrand} ${topClip.fallbackQuery}`;
    pushQuery(
      detectedColor
        ? `${detectedBrand} ${detectedColor} ${topClip.fallbackQuery.replace(new RegExp(detectedBrand, 'ig'), '').trim()}`
        : qBase
    );
    pushQuery(qBase);
  }
  if (topClip) {
    pushQuery(detectedColor ? `${detectedColor} ${topClip.query}` : topClip.query);
    pushQuery(topClip.fallbackQuery);
  }
  if (tagIntel?.rnNumber || detectedRn) {
    pushQuery(`RN ${tagIntel?.rnNumber || detectedRn}`);
  }
  if (!querySet.length) {
    pushQuery('vintage thrift collectible');
  }

  const effectiveCategory = categoryHintToLabel(categoryHint, topClip?.category || 'Apparel');

  // Step 2: Pull real candidate listings with thumbnails across category-appropriate marketplaces
  const fetched = await fetchMultiCategoryCandidates({
    queries: querySet.slice(0, 3),
    category: effectiveCategory,
    categoryHint,
  });

  // Step 3: TRUE PHOTO-TO-PHOTO VISUAL RE-RANKING (Cosine similarity against up to 24 real product thumbnails)
  const candidatesWithThumb = fetched.candidates.filter((c) => Boolean(c.imageUrl)).slice(0, 24);
  const candidatesNoThumb = fetched.candidates.filter((c) => !c.imageUrl).slice(0, 6);

  const scoredWithThumb = await mapWithConcurrency<RawMarketplaceCandidate, VisualMatchCandidate>(
    candidatesWithThumb,
    6,
    async (cand) => {
      const thumbVec = cand.imageUrl ? await embedThumbnailUrl(cand.imageUrl) : null;
      let rawCos = 0.55;
      if (thumbVec && thumbVec.length === queryVector.length) {
        // Multi-angle fusion: blend fused bundle score with best matching individual angle (Front/Back/Detail)
        const fusedCos = dotProductCosine(queryVector, thumbVec);
        let bestAngleCos = fusedCos;
        for (const angleVec of allAngleVectors) {
          const c = dotProductCosine(angleVec, thumbVec);
          if (c > bestAngleCos) bestAngleCos = c;
        }
        rawCos = allAngleVectors.length > 1 ? fusedCos * 0.55 + bestAngleCos * 0.45 : fusedCos;
      }
      const visualSimilarity = thumbVec ? cosineToVisualPercent(rawCos) : 52;
      return {
        id: cand.id,
        title: cand.title,
        brand: cand.brand,
        price: cand.price,
        sold: cand.sold,
        marketplace: cand.marketplace,
        condition: cand.condition,
        dateLabel: cand.dateLabel,
        shipping: cand.shipping,
        imageUrl: cand.imageUrl,
        listingUrl: cand.listingUrl,
        size: cand.size,
        visualSimilarity,
        rawCosine: Number(rawCos.toFixed(4)),
        gameTiers: cand.gameTiers,
      };
    }
  );

  const fallbackUnscored: VisualMatchCandidate[] = candidatesNoThumb.map((cand) => ({
    id: cand.id,
    title: cand.title,
    brand: cand.brand,
    price: cand.price,
    sold: cand.sold,
    marketplace: cand.marketplace,
    condition: cand.condition,
    dateLabel: cand.dateLabel,
    shipping: cand.shipping,
    imageUrl: cand.imageUrl,
    listingUrl: cand.listingUrl,
    size: cand.size,
    visualSimilarity: 50,
    gameTiers: cand.gameTiers,
  }));

  // Sort strictly by TRUE photo-to-photo visual similarity (breaking ties in favor of sold listings)
  const rankedVisualCandidates = [...scoredWithThumb, ...fallbackUnscored].sort((a, b) => {
    if (b.visualSimilarity !== a.visualSimilarity) {
      return b.visualSimilarity - a.visualSimilarity;
    }
    return Number(b.sold) - Number(a.sold);
  });

  const topMatch = rankedVisualCandidates[0];
  const visualConfidence = topMatch?.visualSimilarity ?? (topClip?.confidence || 48);

  // Use the top visually-similar listings (prioritizing >=64% matches, or top 10 if all lower) for valuation!
  const strongVisualPool = rankedVisualCandidates.filter((c) => c.visualSimilarity >= 64);
  const pricingPool = (strongVisualPool.length >= 3 ? strongVisualPool : rankedVisualCandidates).slice(0, 12);
  const soldPool = pricingPool.filter((c) => c.sold);
  const activeValuationPool = soldPool.length >= 2 ? soldPool : pricingPool;

  const rawPrices = activeValuationPool.map((c) => c.price);
  const rawMedian = rawPrices.length ? calcMedian(rawPrices) : topClip?.fmvMedian || 32;

  const soldComps: SoldComp[] = pricingPool.map((c) => {
    const outlier = c.price < rawMedian * 0.4 || c.price > rawMedian * 2.4;
    return {
      id: c.id,
      platform: c.marketplace,
      title: c.title,
      condition: c.sold ? c.condition : `${c.condition} (Listed)`,
      dateLabel: c.dateLabel,
      price: c.price,
      shipping: c.shipping,
      outlier,
      url: c.listingUrl,
      imageUrl: c.imageUrl,
      size: c.size,
      visualSimilarity: c.visualSimilarity,
      sold: c.sold,
      gameTiers: c.gameTiers,
    };
  });

  const cleanPrices = soldComps.filter((c) => !c.outlier).map((c) => c.price);
  const usePrices = cleanPrices.length ? cleanPrices : rawPrices;
  const fmvMedian = usePrices.length ? calcMedian(usePrices) : topClip?.fmvMedian || 32;
  const fmvLow = usePrices.length ? Math.min(...usePrices) : topClip?.fmvLow || 18;
  const fmvHigh = usePrices.length ? Math.max(...usePrices) : topClip?.fmvHigh || 55;

  const soldCount = Math.max(soldPool.length, fetched.soldTotal);
  const activeCount = Math.max(1, fetched.activeTotal);
  const estimatedStr =
    fetched.candidates.length > 0
      ? Math.min(96, Math.max(12, Math.round((soldCount / (soldCount + activeCount)) * 100)))
      : topClip?.str || 48;

  // Determine the sharpest, most truthful title:
  // If Cloud Vision found a specific web guess OR our top photo-to-photo match is >= 74%, surface the REAL matched product!
  let resolvedTitle =
    cloudVision?.bestGuessLabels?.[0] ||
    (topMatch && topMatch.visualSimilarity >= 74 ? topMatch.title : '') ||
    cleanedHint ||
    topClip?.label ||
    'Visually Matched Thrift Item';

  if (resolvedTitle.length > 82) {
    resolvedTitle = `${resolvedTitle.slice(0, 79).trim()}…`;
  }

  const resolvedBrand =
    (topMatch && topMatch.visualSimilarity >= 74 && topMatch.brand) ||
    detectedBrand ||
    'Unverified Brand';

  const feeMap: Record<PlatformName, number> = {
    eBay: 0.1325,
    Depop: 0.1,
    Poshmark: 0.2,
    Mercari: 0.1,
    Grailed: 0.09,
    PriceCharting: 0.1325,
    ShopGoodwill: 0.1325,
  };
  const feeRate = feeMap[platform] ?? 0.1325;
  const maxToPay = Math.max(0, (fmvMedian * (1 - feeRate)) / 2.5);
  const netProfit = fmvMedian * (1 - feeRate) - rackPrice;

  let verdict: VerdictType = 'MAYBE';
  if (estimatedStr < 40 || rackPrice > maxToPay * 1.45 || netProfit <= 5) {
    verdict = 'PASS';
  } else if (rackPrice <= maxToPay && estimatedStr >= 50 && !noTag) {
    verdict = 'BUY';
  }

  const resaleScore = Math.min(
    96,
    Math.max(
      14,
      Math.round(
        visualConfidence * 0.28 +
          estimatedStr * 0.42 +
          Math.min(30, Math.max(0, (netProfit / Math.max(10, rackPrice || 10)) * 12))
      )
    )
  );

  const usedCloudVision = Boolean(cloudVision && (cloudVision.bestGuessLabels.length || cloudVision.webEntities.length));
  const bestGameTiers = rankedVisualCandidates.find((c) => c.gameTiers)?.gameTiers;

  const webSources: WebSource[] = [
    ...(cloudVision?.matchingPages || []),
    ...rankedVisualCandidates
      .filter((c) => c.listingUrl)
      .slice(0, 5)
      .map((c) => ({
        title: `${c.visualSimilarity}% visual match · ${c.title} ($${c.price.toFixed(0)} ${c.marketplace})`,
        url: c.listingUrl!,
      })),
  ].slice(0, 7);

  const authenticityRedFlags = buildCategoryCheckpoints(effectiveCategory, noTag, visualConfidence);

  const searchQueries = Array.from(
    new Set([
      ...(topMatch && topMatch.visualSimilarity >= 74 ? [topMatch.title.slice(0, 75)] : []),
      ...querySet,
    ])
  ).slice(0, 3);
  while (searchQueries.length < 3) {
    searchQueries.push(querySet[0] || resolvedTitle);
  }

  return {
    id: `visual-${Date.now()}`,
    source: usedCloudVision ? ('cloud-vision-hybrid' as const) : ('photo-to-photo-visual' as const),
    brand: resolvedBrand,
    title: resolvedTitle,
    modelEra:
      tagIntel?.eraEstimate
        ? `${tagIntel.eraEstimate}${tagIntel.tagMaker ? ` · ${tagIntel.tagMaker} Tag` : ''}${angleCount > 1 ? ` · ${angleCount} angles fused` : ''}`
        : topMatch && topMatch.visualSimilarity >= 72
        ? `Top photo-to-photo match (${topMatch.visualSimilarity}% visual similarity on ${topMatch.marketplace}${angleCount > 1 ? ` · ${angleCount} angles` : ''})`
        : `${detectedColor ? `${detectedColor} · ` : ''}${effectiveCategory} visual match (${visualConfidence}% similarity)`,
    material: tagIntel?.fabricCue || topClip?.material || 'Inspect material / markings in person',
    category: effectiveCategory,
    noTag,
    authenticityRedFlags: [
      ...(tagIntel?.cues || []),
      ...authenticityRedFlags,
    ].slice(0, 5),
    searchQueries,
    fmvLow,
    fmvMedian,
    fmvHigh,
    estimatedStr,
    estimatedSoldCount: soldCount,
    estimatedActiveCount: activeCount,
    verdict,
    verdictReasoning:
      rankedVisualCandidates.length > 0
        ? `Fused ${angleCount} ${angleCount === 1 ? 'photo' : 'angles'} and ranked ${rankedVisualCandidates.length} real marketplace listings by visual similarity (top match: ${visualConfidence}%).${tagIntel?.eraEstimate ? ` Tag intel: ${tagIntel.eraEstimate}.` : ''} Tap any visual match card above to lock exact comps.`
        : 'Few live listing photos matched this crop. Try tightening the crop box around the graphic, logo, or model plate, or rotate 90°.',
    resaleScore,
    soldComps,
    visualCandidates: rankedVisualCandidates.slice(0, 12),
    angleCount,
    tagIntel,
    visualConfidence,
    webEntities: cloudVision?.webEntities || [],
    gameTiers: bestGameTiers,
    deepLinks: buildRichDeepLinks(searchQueries[0] || resolvedTitle),
    webSources,
    visualMatches: clipSignals.topMatches.slice(0, 3).map((m) => ({
      label: m.label,
      query: m.query,
      confidence: m.confidence,
      category: m.category,
    })),
    liveQueryUsed: fetched.queriesTried[0] || searchQueries[0],
    detectedColor: detectedColor || undefined,
    detectedRn: detectedRn || undefined,
    ocrExcerpt: cleanedOcr || undefined,
    disclaimer: VERIFICATION_DISCLAIMER,
  };
}

/**
 * Re-queries live multi-category comps when the user taps "Lock Exact Match" on a specific visual match card
 * or edits the search query manually.
 */
export async function refineCompsForExactMatch(options: {
  query: string;
  category?: string;
  categoryHint?: ThriftCategoryHint;
}) {
  const cleanQuery = options.query.trim().slice(0, 140);
  if (!cleanQuery) {
    throw new Error('Missing exact item query to refine comps.');
  }

  const fetched = await fetchMultiCategoryCandidates({
    queries: [cleanQuery],
    category: options.category || 'Apparel',
    categoryHint: options.categoryHint || 'auto',
  });

  const soldItems = fetched.candidates.filter((c) => c.sold);
  const pool = (soldItems.length >= 2 ? soldItems : fetched.candidates).slice(0, 12);
  const rawPrices = pool.map((c) => c.price);
  const rawMedian = rawPrices.length ? calcMedian(rawPrices) : 0;

  const comps: SoldComp[] = pool.map((c) => ({
    id: c.id,
    platform: c.marketplace,
    title: c.title,
    condition: c.sold ? c.condition : `${c.condition} (Listed)`,
    dateLabel: c.dateLabel,
    price: c.price,
    shipping: c.shipping,
    outlier: rawMedian > 0 ? c.price < rawMedian * 0.4 || c.price > rawMedian * 2.4 : false,
    url: c.listingUrl,
    imageUrl: c.imageUrl,
    size: c.size,
    sold: c.sold,
    gameTiers: c.gameTiers,
  }));

  const cleanPrices = comps.filter((c) => !c.outlier).map((c) => c.price);
  const usePrices = cleanPrices.length ? cleanPrices : rawPrices;
  const fmvMedian = usePrices.length ? calcMedian(usePrices) : 0;
  const fmvLow = usePrices.length ? Math.min(...usePrices) : 0;
  const fmvHigh = usePrices.length ? Math.max(...usePrices) : 0;

  const soldCount = Math.max(soldItems.length, fetched.soldTotal);
  const activeCount = Math.max(1, fetched.activeTotal);
  const estimatedStr = comps.length
    ? Math.min(96, Math.max(12, Math.round((soldCount / (soldCount + activeCount)) * 100)))
    : 40;

  const gameTiers = fetched.candidates.find((c) => c.gameTiers)?.gameTiers;

  return {
    found: comps.length > 0,
    query: fetched.queriesTried[0] || cleanQuery,
    fmvLow,
    fmvMedian,
    fmvHigh,
    soldCount,
    activeCount,
    estimatedStr,
    comps,
    gameTiers,
    deepLinks: buildRichDeepLinks(cleanQuery),
    webSources: comps
      .filter((c) => c.url)
      .slice(0, 6)
      .map((c) => ({
        title: `${c.title} — $${c.price.toFixed(0)} (${c.platform})`,
        url: c.url!,
      })),
  };
}

function buildCategoryCheckpoints(
  category: string,
  noTag: boolean,
  visualConfidence: number
): string[] {
  const c = category.toLowerCase();
  const list: string[] = [];

  if (visualConfidence < 65) {
    list.push(
      'Low visual match confidence (<65%) — crop tightly around the logo, graphic, backstamp, or model plate and rescan.'
    );
  }
  if (noTag) {
    list.push(
      'No-Tag mode active: verify stitch density, hardware engravings (YKK/Talon), or molded maker stamps before buying.'
    );
  }

  if (c.includes('game') || c.includes('audio')) {
    list.push(
      'Inspect pins/contacts, battery compartments for alkaline corrosion, and verify OEM embossed logos vs reproduction shells.'
    );
    list.push(
      'Check disc surfaces under direct light for deep circular scratches or label peeling; Loose vs Complete-in-Box (CIB) pricing varies sharply.'
    );
  } else if (c.includes('collect') || c.includes('glass') || c.includes('home')) {
    list.push(
      'Run a fingernail along rims and spouts for flea-bite chips or hairline cracks—damage drops glassware value by 45–70%.'
    );
    list.push(
      'Inspect painted Pyrex/ceramic finish for dishwasher dullness (DWD) and verify bottom maker mark / pattern number.'
    );
  } else if (c.includes('foot')) {
    list.push(
      'Flex midsoles gently to test for foam crumbling or sole separation on vintage sneakers; check interior size tag production dates.'
    );
    list.push(
      'Inspect heel drag, suede staining, and insole branding wear—heavily worn soles cut sell-through sharply.'
    );
  } else {
    list.push(
      'Check underarms, collar, and graphic plastisol for dry rot, pinholes, or yellowing; measure pit-to-pit width on vintage blanks.'
    );
    list.push(
      'Verify neck tag stitching, RN# care label, and single- vs double-stitch hems against recent sold listings.'
    );
  }

  return list.slice(0, 4);
}
