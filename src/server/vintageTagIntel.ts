import { TagIntelReport } from '../types';

interface VintageTagSignature {
  name: string;
  patterns: RegExp[];
  era: string;
  tier: 'grail' | 'vintage' | 'modern';
  searchTerm: string;
  note: string;
}

const VINTAGE_TAG_SIGNATURES: VintageTagSignature[] = [
  {
    name: 'Brockum',
    patterns: [/\bbrockum\b/i, /\bbrockum\s+worldwide\b/i],
    era: 'Late 1980s–1990s',
    tier: 'grail',
    searchTerm: 'vintage 90s Brockum',
    note: 'Major rock/metal tour merch tag ($150–$800+ on authentic 90s graphics; verify cotton weight vs modern repros).',
  },
  {
    name: 'Giant',
    patterns: [/\bgiant\s+by\s+(?:tee\s*jays|anvil|tultex)\b/i, /\bgiant\s+merchandising\b/i],
    era: '1990s',
    tier: 'grail',
    searchTerm: 'vintage 90s Giant tag',
    note: 'Iconic 90s grunge, alternative rock & hip-hop concert tag — verify stitch era and licensing year.',
  },
  {
    name: 'Winterland',
    patterns: [/\bwinterland\b/i],
    era: 'Late 1970s–1990s',
    tier: 'grail',
    searchTerm: 'vintage Winterland',
    note: 'Classic tour merchandising house; authentic 80s/90s concert pieces carry strong collector premiums.',
  },
  {
    name: 'Liquid Blue',
    patterns: [/\bliquid\s*blue\b/i],
    era: '1990s–Present',
    tier: 'grail',
    searchTerm: 'vintage Liquid Blue',
    note: 'Famous for 90s all-over-print tie-dye tees (Grateful Dead, Marvel, skulls). Check graphic copyright year to rule out modern reprints.',
  },
  {
    name: 'Screen Stars Best',
    patterns: [/\bscreen\s*stars\s*best\b/i],
    era: 'Mid 1980s–Early 1990s',
    tier: 'vintage',
    searchTerm: 'vintage Screen Stars Best single stitch',
    note: 'Classic 50/50 soft blank from Fruit of the Loom; single-stitch hems & USA origin boost value.',
  },
  {
    name: 'Screen Stars',
    patterns: [/\bscreen\s*stars\b/i],
    era: '1980s–Mid 1990s',
    tier: 'vintage',
    searchTerm: 'vintage 80s Screen Stars',
    note: 'Quintessential 1980s single-stitch blank; check for red-bar 80s label vs mid-90s blue-star label.',
  },
  {
    name: 'Hanes Beefy-T',
    patterns: [/\bbeefy[\s-]*t\b/i, /\bhanes\s+beefy\b/i],
    era: '1980s–1990s',
    tier: 'vintage',
    searchTerm: 'vintage Hanes Beefy-T',
    note: 'Heavyweight 100% cotton blank favored for 80s/90s skate, art & promo tees; Made in USA adds premium.',
  },
  {
    name: 'Hanes Fifty-Fifty',
    patterns: [/\bfifty[\s-]*fifty\b/i, /\bhanes\s+50\s*\/?\s*50\b/i],
    era: '1980s–Early 1990s',
    tier: 'vintage',
    searchTerm: 'vintage 80s Hanes 50/50',
    note: 'True 80s poly-cotton blend blank — look for single-stitch sleeves.',
  },
  {
    name: 'Fruit of the Loom Best',
    patterns: [/\bfruit\s+of\s+the\s+loom\b.*\bbest\b/i, /\blofteez\b/i],
    era: '1990s',
    tier: 'vintage',
    searchTerm: 'vintage 90s Fruit of the Loom',
    note: '90s heavyweight blank common on vintage sports, NASCAR & pop-culture tees.',
  },
  {
    name: 'Single Stitch / 90s Blank',
    patterns: [
      /\btultex\b/i,
      /\bmurina\b/i,
      /\bwild\s*oats\b/i,
      /\btennessee\s+river\b/i,
      /\bnice\s*man\b/i,
      /\bvelva\s*sheen\b/i,
      /\bstedman\b/i,
      /\bdelta\s+pro\s+weight\b/i,
      /\bchanges\b.*\bmade\s+in\s+u\.?s\.?a/i,
    ],
    era: '1980s–1990s',
    tier: 'vintage',
    searchTerm: 'vintage 90s single stitch',
    note: 'Verified classic 80s/90s vintage tee blank maker — check sleeve stitch and graphic licensing year.',
  },
  {
    name: 'Champion Reverse Weave',
    patterns: [/\breverse\s+weave\b/i],
    era: '1980s–Present',
    tier: 'vintage',
    searchTerm: 'Champion Reverse Weave',
    note: 'High-demand heavyweight fleece; 80s/90s Made in USA embroidered tags fetch strong premiums over modern Honduran blanks.',
  },
  {
    name: 'Nike Vintage Tag',
    patterns: [/\bnike\b.*\bmade\s+in\s+u\.?s\.?a\b/i, /\bblue\s+tag\b.*\bnike\b/i, /\bsilver\s+tag\b.*\bnike\b/i],
    era: '1980s–1990s',
    tier: 'vintage',
    searchTerm: 'vintage 90s Nike Made in USA',
    note: '90s grey/silver/white Nike tags Made in USA command 2x–4x modern Nike Dri-FIT tees.',
  },
];

// Verified corporate FTC Registered Identification Numbers (RN#) for major thrift & heritage brands
const VERIFIED_RN_BRANDS: Record<string, { brand: string; note: string }> = {
  '14806': { brand: 'Carhartt', note: 'Carhartt Inc. (Michigan) — verify Made in USA / Union tag for vintage workwear premium.' },
  '56323': { brand: 'Nike', note: 'Nike Inc. corporate RN# — check tag color (80s blue / 90s grey-silver vs modern printed neck).' },
  '51884': { brand: 'Patagonia', note: 'Patagonia Inc. — inspect style # & season code (e.g., F98, FA01) on interior white tag.' },
  '15763': { brand: "Levi's", note: 'Levi Strauss & Co. — check red tab, care tag date code, and top button back stamp.' },
  '13765': { brand: 'Fruit of the Loom', note: 'Fruit of the Loom / Screen Stars parent RN# — check Made in USA & single-stitch hems.' },
  '13960': { brand: 'Hanes', note: 'Hanesbrands Inc. (Hanes / Beefy-T / Champion modern) — date by tag font & origin.' },
  '26094': { brand: 'Champion', note: 'Champion Products / Sara Lee era RN# — strong indicator of vintage 80s/90s Champion.' },
  '41381': { brand: 'Polo Ralph Lauren', note: 'Ralph Lauren Corp. — verify blue/gold label, pony stitch density & fabric.' },
  '61661': { brand: 'The North Face', note: 'The North Face — check hologram tag (post-2010) vs 90s brown/black label.' },
  '88387': { brand: 'Adidas', note: 'Adidas America Inc. — Trefoil logo + 80s/90s country of origin raises vintage value.' },
  '71341': { brand: 'L.L.Bean', note: 'L.L.Bean Inc. — 80s/90s Script/Mountain tags Made in USA are highly collectible.' },
  '38619': { brand: 'Pendleton', note: 'Pendleton Woolen Mills — check "Warranted to be a Pendleton" blue/gold wool tag era.' },
  '93846': { brand: 'Stussy', note: 'Stussy Inc. — inspect Made in USA font & neck tag era for archival streetwear pricing.' },
  '101837': { brand: 'Supreme', note: 'Supreme (Chapter 4 Corp.) — high counterfeit risk; verify watermark & stitching.' },
  '106259': { brand: 'Lululemon', note: 'Lululemon Athletica — check interior size dot code in pocket/waistband to verify style.' },
  '62825': { brand: 'Timberland', note: 'Timberland LLC — verify waterproof leather & sole wear.' },
  '14902': { brand: 'Wrangler / VF', note: 'VF Corp (Wrangler / Lee / vintage workwear).' },
  '15099': { brand: 'Dickies', note: 'Williamson-Dickie Mfg. Co. — Made in USA 874s & Eisenhower jackets bring vintage premiums.' },
  '67365': { brand: 'Columbia', note: 'Columbia Sportswear — 90s Bugaboo & radial sleeve fleeces perform well.' },
  '89674': { brand: "Arc'teryx", note: "Arc'teryx Equipment — verify interior white PO# tag & seam tape integrity." },
  '37763': { brand: 'Tommy Hilfiger', note: 'Tommy Hilfiger — 90s big-flag sailing gear & crest pieces command strong demand.' },
  '54163': { brand: 'Brooks Brothers', note: 'Brooks Brothers — Makers & Merchants USA wool/OCBD pieces outperform modern outlet lines.' },
};

export function analyzeVintageTagIntel(options: {
  combinedOcrText: string;
  detectedRn?: string;
}): TagIntelReport | undefined {
  const raw = (options.combinedOcrText || '').trim();
  const rnFromText = raw.match(/\bRN\s*#?\s*[:.-]?\s*(\d{4,6})\b/i)?.[1];
  const wplMatch = raw.match(/\bWPL\s*#?\s*[:.-]?\s*(\d{3,6})\b/i)?.[1];
  const rnCode = (options.detectedRn || rnFromText || '').replace(/\D/g, '') || undefined;

  if (!raw && !rnCode && !wplMatch) return undefined;

  // 1. Check vintage blank / merch tag signatures
  let matchedTag: VintageTagSignature | undefined;
  for (const sig of VINTAGE_TAG_SIGNATURES) {
    if (sig.patterns.some((p) => p.test(raw))) {
      matchedTag = sig;
      break;
    }
  }

  // 2. Check RN# / WPL# registry
  const rnEntry = rnCode ? VERIFIED_RN_BRANDS[rnCode] : undefined;

  // 3. Check Made in USA vs offshore origin
  let origin: string | undefined;
  if (/\bmade\s+in\s+(?:the\s+)?u\.?\s*s\.?\s*a\.?\b/i.test(raw)) {
    origin = 'Made in USA';
  } else if (/\bmade\s+in\s+(mexico|canada|italy|japan|england|uk|france|scotland|ireland|hong\s+kong)\b/i.test(raw)) {
    const m = raw.match(
      /\bmade\s+in\s+(mexico|canada|italy|japan|england|uk|france|scotland|ireland|hong\s+kong)\b/i
    );
    if (m) origin = `Made in ${m[1].charAt(0).toUpperCase()}${m[1].slice(1).toLowerCase()}`;
  } else if (/\bmade\s+in\s+(honduras|el\s+salvador|haiti|nicaragua|bangladesh|vietnam|china|cambodia|pakistan)\b/i.test(raw)) {
    const m = raw.match(
      /\bmade\s+in\s+(honduras|el\s+salvador|haiti|nicaragua|bangladesh|vietnam|china|cambodia|pakistan)\b/i
    );
    if (m) origin = `Made in ${m[1].charAt(0).toUpperCase()}${m[1].slice(1).toLowerCase()}`;
  }

  // 4. Extract graphic copyright year (e.g., © 1994, 1989, 1997)
  const yearMatch = raw.match(/(?:©|\(c\)|copyright|tm)?\s*\b(19[6-9]\d|200[0-4])\b/i);
  const copyrightYear = yearMatch?.[1];

  // 5. Fabric composition cue (50/50 poly-cotton vs 100% cotton)
  let fabricCue: string | undefined;
  if (/50\s*%?\s*cotton.*50\s*%?\s*poly|50\s*\/\s*50/i.test(raw)) {
    fabricCue = '50/50 Cotton-Poly Blend (Classic 80s/Early 90s)';
  } else if (/100\s*%?\s*(?:pre[\s-]*shrunk\s+)?cotton/i.test(raw)) {
    fabricCue = '100% Cotton';
  } else if (/100\s*%?\s*(?:virgin\s+)?wool/i.test(raw)) {
    fabricCue = '100% Wool';
  } else if (/100\s*%?\s*silk/i.test(raw)) {
    fabricCue = '100% Silk';
  }

  // 6. Infer Era Estimate & Query Boost
  let eraEstimate: string | undefined;
  if (wplMatch) {
    eraEstimate = '1941–1959 (WPL Pre-RN Vintage)';
  } else if (copyrightYear) {
    const yr = Number(copyrightYear);
    if (yr < 1980) eraEstimate = `${copyrightYear} (1970s Vintage)`;
    else if (yr < 1990) eraEstimate = `${copyrightYear} (1980s Vintage)`;
    else if (yr < 2000) eraEstimate = `${copyrightYear} (1990s Vintage)`;
    else eraEstimate = `${copyrightYear} (Y2K Era)`;
  } else if (matchedTag) {
    eraEstimate = matchedTag.era;
  } else if (origin === 'Made in USA' && fabricCue?.includes('50/50')) {
    eraEstimate = '1980s–Early 1990s (USA 50/50)';
  } else if (origin === 'Made in USA') {
    eraEstimate = 'Likely 1980s–1990s (Made in USA)';
  } else if (origin && /honduras|el salvador|nicaragua|haiti|vietnam|bangladesh/i.test(origin)) {
    eraEstimate = 'Late 1990s–Modern (Offshore)';
  }

  const cues: string[] = [];
  if (matchedTag) cues.push(`${matchedTag.name}: ${matchedTag.note}`);
  if (wplMatch) cues.push(`WPL #${wplMatch} detected — issued 1941–1959 under the Wool Products Labeling Act.`);
  if (rnEntry) cues.push(`RN #${rnCode} verified as ${rnEntry.brand}: ${rnEntry.note}`);
  else if (rnCode) cues.push(`RN #${rnCode} detected — cross-check corporate owner on rn.ftc.gov.`);
  if (origin === 'Made in USA') {
    cues.push('Made in USA tag detected — strong vintage demand signal; check sleeve/hem for single-stitch.');
  }
  if (copyrightYear) {
    cues.push(`Graphic year ${copyrightYear} read — confirm print crackle & tag era match ${copyrightYear} (rule out modern reprints).`);
  }

  if (!matchedTag && !rnCode && !wplMatch && !origin && !copyrightYear && !fabricCue) {
    return undefined;
  }

  const queryBoostParts: string[] = [];
  if (matchedTag) queryBoostParts.push(matchedTag.searchTerm);
  else if (copyrightYear) queryBoostParts.push(`vintage ${copyrightYear}`);
  else if (origin === 'Made in USA') queryBoostParts.push('vintage Made in USA');

  if (rnEntry && !queryBoostParts.join(' ').toLowerCase().includes(rnEntry.brand.toLowerCase())) {
    queryBoostParts.push(rnEntry.brand);
  }

  return {
    tagMaker: matchedTag?.name,
    tier: matchedTag?.tier || (wplMatch || origin === 'Made in USA' || copyrightYear ? 'vintage' : undefined),
    rnNumber: rnCode,
    wplNumber: wplMatch,
    rnBrand: rnEntry?.brand,
    origin,
    copyrightYear,
    fabricCue,
    eraEstimate,
    cues: cues.slice(0, 4),
    queryBoost: queryBoostParts.join(' ').trim() || undefined,
    ftcLookupUrl: rnCode ? 'https://rn.ftc.gov/' : undefined,
  };
}
