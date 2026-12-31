export type PlatformName = 'eBay' | 'Depop' | 'Poshmark' | 'Mercari' | 'Grailed';

export type VerdictType = 'BUY' | 'MAYBE' | 'PASS';

export type VaultStatus = 'Watching' | 'Bought' | 'Listed' | 'Sold';

export type ScanEngineMode = 'auto' | 'free-local';

export interface DeepLinks {
  ebaySold: string;
  depop: string;
  poshmark: string;
  mercari: string;
  grailed: string;
}

export interface WebSource {
  title: string;
  url: string;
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
}

export interface ScanResult {
  id: string;
  source:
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
  deepLinks: DeepLinks;
  webSources?: WebSource[];
  visualDetections?: string[];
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
}

export const PLATFORM_FEES: Record<PlatformName, number> = {
  eBay: 0.1325,
  Depop: 0.1,
  Poshmark: 0.2,
  Mercari: 0.1,
  Grailed: 0.09,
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
  'Needs human verification — visual appraisal and market ranges are estimates, not authentication guarantees. Always inspect stitching, tags/RN#, hardware, and live sold comps before buying.';
