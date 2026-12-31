export type PlatformName = 'eBay' | 'Depop' | 'Poshmark' | 'Mercari' | 'Grailed' | 'PriceCharting' | 'ShopGoodwill';

export type ThriftCategoryHint =
  | 'auto'
  | 'apparel'
  | 'shoes_bags'
  | 'games_tech'
  | 'glass_antiques';

export type VerdictType = 'BUY' | 'MAYBE' | 'PASS';

export type VaultStatus = 'Watching' | 'Bought' | 'Listed' | 'Sold';

export type ScanEngineMode = 'hybrid-visual' | 'free-local' | 'auto';

export interface DeepLinks {
  ebaySold: string;
  depop: string;
  poshmark: string;
  mercari: string;
  grailed: string;
  priceCharting?: string;
  worthPoint?: string;
  googleLens?: string;
}

export interface WebSource {
  title: string;
  url: string;
}

export interface GamePriceTiers {
  loose?: number;
  cib?: number;
  newSealed?: number;
  consoleName?: string;
}

export interface VisualMatchCandidate {
  id: string;
  title: string;
  brand?: string;
  price: number;
  sold: boolean;
  marketplace: PlatformName;
  condition: string;
  dateLabel: string;
  shipping: number;
  imageUrl?: string;
  listingUrl?: string;
  size?: string;
  visualSimilarity: number; // 0-100 true photo-to-photo cosine match
  rawCosine?: number;
  gameTiers?: GamePriceTiers;
}

export interface SoldComp {
  id: string;
  platform: PlatformName;
  title: string;
  condition: string;
  dateLabel: string;
  price: number;
  shipping: number;
  outlier: boolean;
  url?: string;
  imageUrl?: string;
  size?: string;
  visualSimilarity?: number;
  sold?: boolean;
  gameTiers?: GamePriceTiers;
}

export interface VisualMatchOption {
  label: string;
  query: string;
  confidence: number;
  category?: string;
}

export interface WebEntityMatch {
  label: string;
  score: number;
}

export interface TagIntelReport {
  tagMaker?: string;
  tier?: 'grail' | 'vintage' | 'modern';
  rnNumber?: string;
  wplNumber?: string;
  rnBrand?: string;
  origin?: string;
  copyrightYear?: string;
  fabricCue?: string;
  eraEstimate?: string;
  cues: string[];
  queryBoost?: string;
  ftcLookupUrl?: string;
}

export interface ScanResult {
  id: string;
  source:
    | 'cloud-vision-hybrid'
    | 'photo-to-photo-visual'
    | 'gemini-vision'
    | 'on-device-lens-web'
    | 'free-local-ocr'
    | 'sample-dataset'
    | 'offline-fallback';
  brand: string;
  title: string;
  modelEra: string;
  material: string;
  category: string;
  noTag: boolean;
  authenticityRedFlags: string[];
  taglessRedFlags?: string[];
  searchQueries: string[];
  fmvLow: number;
  fmvMedian: number;
  fmvHigh: number;
  estimatedStr: number;
  estimatedSoldCount: number;
  estimatedActiveCount: number;
  verdict: VerdictType;
  verdictReasoning: string;
  resaleScore: number;
  soldComps: SoldComp[];
  visualCandidates?: VisualMatchCandidate[];
  lockedMatchId?: string | null;
  croppedImage?: string | null;
  extraImages?: string[];
  angleCount?: number;
  tagIntel?: TagIntelReport;
  visualConfidence?: number;
  webEntities?: WebEntityMatch[];
  gameTiers?: GamePriceTiers;
  deepLinks: DeepLinks;
  webSources?: WebSource[];
  visualDetections?: string[];
  visualMatches?: VisualMatchOption[];
  liveQueryUsed?: string;
  disclaimer: string;
  defaultRack?: number;
  shortLabel?: string;
  ocrExcerpt?: string;
  detectedColor?: string;
  detectedRn?: string;
}

export interface PhotoSlots {
  front: string | null;
  tag: string | null;
  detail: string | null;
}

export interface CropRect {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  width: number; // 0..1 normalized
  height: number; // 0..1 normalized
}

export interface RapidShotItem {
  id: string;
  imageDataUrl: string; // Primary center-cropped frame used for visual matching
  fullImageDataUrl: string; // Full primary frame so user can still Adjust Crop later
  extraImages?: string[]; // Additional angles snapped for the SAME item (tag, back, stitch, detail)
  status: 'queued' | 'scanning' | 'done' | 'error';
  result?: ScanResult;
  error?: string;
  rackPrice: number;
  categoryHint: ThriftCategoryHint;
  savedToVault?: boolean;
  capturedAt: number;
}

export interface VaultItem {
  uid: string;
  title: string;
  brand: string;
  category: string;
  store: string;
  platform: PlatformName;
  status: VaultStatus;
  bin: string;
  paid: number;
  estValue: number;
  soldFor: number;
  createdAt: string;
  thumbnail?: string;
}

export const PLATFORM_FEES: Record<PlatformName, number> = {
  eBay: 0.1325,
  Depop: 0.1,
  Poshmark: 0.2,
  Mercari: 0.1,
  Grailed: 0.09,
  PriceCharting: 0.1325,
  ShopGoodwill: 0.1325,
};

export const STORE_OPTIONS = [
  'Goodwill',
  'Savers',
  'Goodwill Bins',
  'Estate Sale',
  'Garage Sale',
  'Flea Market',
  'Vintage Market',
  'Other',
];

export const VERIFICATION_DISCLAIMER =
  'Visual match & resale estimates need human verification before purchasing. Inspect stitching, tags/RN#, hardware, chips/cracks, and live sold comps.';
