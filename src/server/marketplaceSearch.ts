import { DeepLinks, GamePriceTiers, PlatformName, ThriftCategoryHint } from '../types';

export interface RawMarketplaceCandidate {
  id: string;
  title: string;
  brand?: string;
  price: number;
  sold: boolean;
  marketplace: PlatformName;
  condition: string;
  dateLabel: string;
  soldAt?: string;
  shipping: number;
  imageUrl?: string;
  listingUrl?: string;
  size?: string;
  gameTiers?: GamePriceTiers;
}

export interface MarketplaceFetchResult {
  candidates: RawMarketplaceCandidate[];
  soldTotal: number;
  activeTotal: number;
  queriesTried: string[];
  sourcesUsed: PlatformName[];
}

export function isSafeHttpUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return undefined;
    return u.toString();
  } catch {
    return undefined;
  }
}

export function buildRichDeepLinks(query: string): DeepLinks {
  const q = encodeURIComponent(query.trim());
  return {
    ebaySold: `https://www.ebay.com/sch/i.html?_nkw=${q}&LH_Sold=1&LH_Complete=1`,
    depop: `https://www.depop.com/search/?q=${q}`,
    poshmark: `https://poshmark.com/search?query=${q}&availability=sold_out`,
    mercari: `https://www.mercari.com/search/?keyword=${q}&itemStatuses=2`,
    grailed: `https://www.grailed.com/shop?search=${q}`,
    priceCharting: `https://www.pricecharting.com/search-products?q=${q}&type=prices`,
    worthPoint: `https://www.worthpoint.com/inventory/search?query=${q}`,
    googleLens: `https://www.google.com/search?tbm=isch&q=${q}`,
  };
}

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

function formatPoshCondition(code?: string): string {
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
}

function formatRelativeDate(iso?: string): string {
  if (!iso) return 'Recent';
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 'Recent';
  const days = Math.max(1, Math.round(ms / (1000 * 60 * 60 * 24)));
  if (days < 14) return `${days}d ago`;
  const weeks = Math.round(days / 7);
  if (weeks < 9) return `${weeks}w ago`;
  return `${Math.round(days / 30)}mo ago`;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseUsdPrice(text?: string): number | undefined {
  if (!text) return undefined;
  const m = text.replace(/,/g, '').match(/\$([0-9]+(?:\.[0-9]{1,2})?)/);
  if (!m) return undefined;
  const val = Number(m[1]);
  return Number.isFinite(val) && val >= 1 && val <= 25000 ? val : undefined;
}

/**
 * 1. Poshmark live sold & active catalog (Apparel, Streetwear, Sneakers, Handbags, Pyrex/Home)
 */
export async function fetchPoshmarkCatalog(
  query: string,
  availability: 'sold_out' | 'available'
): Promise<{ items: RawMarketplaceCandidate[]; total: number }> {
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
    const rawItems = Array.isArray(grid?.data) ? grid.data : [];
    const total =
      Number(grid?.more?.total) || Number(grid?.total_listing_count) || rawItems.length;

    const items: RawMarketplaceCandidate[] = [];
    for (const item of rawItems) {
      const id = String(item.id || '').trim();
      const title = String(item.title || '').trim();
      const price = Number(item.price_amount?.val || 0);
      if (!id || !title || !Number.isFinite(price) || price < 3 || price > 10000) continue;

      const rawImg =
        item.cover_shot?.url_small || item.cover_shot?.url || item.picture_url || undefined;
      items.push({
        id: `posh-${availability}-${id}`,
        title,
        brand: String(item.brand || '').trim() || undefined,
        size: item.size ? String(item.size).trim() : undefined,
        imageUrl: isSafeHttpUrl(rawImg),
        listingUrl: `https://poshmark.com/listing/${encodeURIComponent(id)}`,
        price,
        sold: availability === 'sold_out',
        marketplace: 'Poshmark',
        condition: formatPoshCondition(item.condition),
        soldAt: item.inventory?.status_changed_at,
        dateLabel: formatRelativeDate(item.inventory?.status_changed_at),
        shipping: 7.97,
      });
    }
    return { items, total };
  } catch {
    return { items: [], total: 0 };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 2. PriceCharting live public catalog (Video Games, Consoles, Controllers, Retro Tech & Collectibles)
 * Returns real box-art thumbnails + Loose / Complete-in-Box (CIB) / New market sold values.
 */
export async function fetchPriceChartingCatalog(query: string): Promise<RawMarketplaceCandidate[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const url = `https://www.pricecharting.com/search-products?q=${encodeURIComponent(query)}&type=prices`;
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!resp.ok) return [];
    const html = await resp.text();

    const rows = html.match(/<tr[^>]*id="product-[^"]*"[\s\S]*?<\/tr>/gi) || [];
    const results: RawMarketplaceCandidate[] = [];

    for (const row of rows.slice(0, 18)) {
      const idMatch = row.match(/id="product-([^"]+)"/i);
      const imgMatch =
        row.match(/<img[^>]+src="([^"]+)"/i) || row.match(/<img[^>]+data-src="([^"]+)"/i);
      const titleBlockMatch = row.match(/<td[^>]*class="[^"]*title[^"]*"[^>]*>([\s\S]*?)<\/td>/i);
      const hrefMatch = titleBlockMatch?.[1]?.match(/href="([^"]+)"/i);
      const titleTextMatch = titleBlockMatch?.[1]?.match(/<a[^>]*>([\s\S]*?)<\/a>/i);
      const consoleMatch = row.match(
        /<td[^>]*class="[^"]*console[^"]*"[^>]*>([\s\S]*?)<\/td>/i
      );

      const usedMatch = row.match(
        /<td[^>]*class="[^"]*used_price[^"]*"[^>]*>([\s\S]*?)<\/td>/i
      );
      const cibMatch = row.match(
        /<td[^>]*class="[^"]*cib_price[^"]*"[^>]*>([\s\S]*?)<\/td>/i
      );
      const newMatch = row.match(
        /<td[^>]*class="[^"]*new_price[^"]*"[^>]*>([\s\S]*?)<\/td>/i
      );

      const title = titleTextMatch
        ? decodeHtmlEntities(titleTextMatch[1].replace(/<[^>]+>/g, ''))
        : '';
      const consoleName = consoleMatch
        ? decodeHtmlEntities(consoleMatch[1].replace(/<[^>]+>/g, ''))
        : '';

      const loose = parseUsdPrice(usedMatch?.[1]);
      const cib = parseUsdPrice(cibMatch?.[1]);
      const newSealed = parseUsdPrice(newMatch?.[1]);
      const primaryPrice = loose ?? cib ?? newSealed;

      if (!title || !primaryPrice) continue;

      let rawImg = imgMatch?.[1]?.trim();
      if (rawImg && rawImg.startsWith('//')) rawImg = `https:${rawImg}`;
      else if (rawImg && rawImg.startsWith('/')) rawImg = `https://www.pricecharting.com${rawImg}`;

      let listingUrl = hrefMatch?.[1]?.trim();
      if (listingUrl && listingUrl.startsWith('/')) {
        listingUrl = `https://www.pricecharting.com${listingUrl}`;
      }

      results.push({
        id: `pc-${idMatch?.[1] || results.length}`,
        title: consoleName ? `${title} (${consoleName})` : title,
        brand: consoleName || 'PriceCharting',
        price: primaryPrice,
        sold: true,
        marketplace: 'PriceCharting',
        condition: loose ? 'Loose Market Avg' : cib ? 'Complete (CIB)' : 'New / Sealed',
        dateLabel: 'Market Avg',
        shipping: 5.5,
        imageUrl: isSafeHttpUrl(rawImg),
        listingUrl: isSafeHttpUrl(listingUrl),
        gameTiers: {
          loose,
          cib,
          newSealed,
          consoleName: consoleName || undefined,
        },
      });
    }

    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 3. ShopGoodwill live public API (Uncapped, 200 OK across Antiques, Pyrex, Cameras, Video Games, Apparel & Collectibles!)
 */
export async function fetchShopGoodwillCatalog(query: string): Promise<RawMarketplaceCandidate[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const resp = await fetch('https://buyerapi.shopgoodwill.com/api/Search/ItemListing', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      body: JSON.stringify({
        searchText: query,
        page: 1,
        pageSize: 12,
        sortColumn: '1',
        sortDescending: false,
        searchDescriptions: false,
        searchClosedAuctions: false,
        closedAuctionEndingDate: '',
        closedAuctionDaysBack: '7',
        searchCanadaShipping: false,
        searchInternationalShippingOnly: false,
        useBuyerPrefs: false,
        categoryIds: '',
        selectedCategoryIds: '',
        selectedSellerIds: '',
        lowPrice: '0',
        highPrice: '999999',
        searchBuyNowOnly: '',
        searchPickupOnly: 'false',
        searchNoPickupOnly: 'false',
        searchOneCentShippingOnly: 'false',
        isWeddingCatagory: 'false',
        isMultipleCategoryIds: false,
        isFromHeaderMenu: false,
        layout: '',
        isDesktop: true,
        isHomepage: false,
        isFromSearch: true,
      }),
    });
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      searchResults?: {
        items?: Array<{
          itemId?: number | string;
          title?: string;
          currentPrice?: number;
          imageURL?: string;
          numBids?: number;
          endTime?: string;
        }>;
      };
    };
    const items = json?.searchResults?.items || [];
    const results: RawMarketplaceCandidate[] = [];
    for (const item of items.slice(0, 12)) {
      const id = String(item.itemId || '').trim();
      const title = String(item.title || '').trim();
      const price = Number(item.currentPrice || 0);
      if (!id || !title || !Number.isFinite(price) || price < 3 || price > 15000) continue;

      const normalizedImg = typeof item.imageURL === 'string'
        ? item.imageURL.replace(/\\/g, '/')
        : undefined;

      results.push({
        id: `sgw-${id}`,
        title,
        price,
        sold: false,
        marketplace: 'ShopGoodwill',
        condition: (item.numBids || 0) > 0 ? `Live Auction (${item.numBids} bids)` : 'Live Thrift Auction',
        dateLabel: 'Live Bid',
        shipping: 9.95,
        imageUrl: isSafeHttpUrl(normalizedImg),
        listingUrl: `https://shopgoodwill.com/item/${encodeURIComponent(id)}`,
      });
    }
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 4. eBay Public Search parser (Covers Antiques, Pyrex, Glassware, Cameras, Electronics, Apparel & Shoes)
 * Gracefully degrades to [] if bot-challenged so scans never fail.
 */
export async function fetchEbayPublicListings(
  query: string,
  soldOnly = true
): Promise<RawMarketplaceCandidate[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const params = new URLSearchParams({
      _nkw: query,
      _ipg: '25',
    });
    if (soldOnly) {
      params.set('LH_Sold', '1');
      params.set('LH_Complete', '1');
    }
    const url = `https://www.ebay.com/sch/i.html?${params.toString()}`;
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    if (html.includes('Pardon Our Interruption') || html.includes('splashui/challenge')) {
      return [];
    }

    const blocks = html.split(/<li[^>]*class="[^"]*s-item[^"]*"/i).slice(1, 26);
    const results: RawMarketplaceCandidate[] = [];

    for (const block of blocks) {
      const titleMatch = block.match(
        /class="s-item__title"[^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i
      );
      const rawTitle = titleMatch
        ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, ''))
        : '';
      if (!rawTitle || /^shop on ebay$/i.test(rawTitle)) continue;

      const priceMatch = block.match(/class="s-item__price"[^>]*>([\s\S]*?)<\/span>/i);
      const price = parseUsdPrice(priceMatch?.[1]?.replace(/<[^>]+>/g, ''));
      if (!price || price < 3 || price > 15000) continue;

      const linkMatch = block.match(/class="s-item__link"[^>]*href="([^"]+)"/i);
      const imgMatch =
        block.match(/<img[^>]+src="(https:\/\/i\.ebayimg\.com\/[^"]+)"/i) ||
        block.match(/<img[^>]+data-src="(https:\/\/i\.ebayimg\.com\/[^"]+)"/i);
      const condMatch = block.match(/class="SECONDARY_INFO"[^>]*>([\s\S]*?)<\/span>/i);
      const dateMatch = block.match(/Sold\s+([A-Z][a-z]{2}\s+\d{1,2},\s+\d{4})/i);

      const cleanUrl = linkMatch?.[1]?.split('?')[0];
      const idMatch = cleanUrl?.match(/\/itm\/(\d+)/);

      results.push({
        id: `ebay-${soldOnly ? 'sold' : 'act'}-${idMatch?.[1] || results.length}`,
        title: rawTitle.replace(/^New Listing\s*/i, '').trim(),
        price,
        sold: soldOnly,
        marketplace: 'eBay',
        condition: condMatch
          ? decodeHtmlEntities(condMatch[1].replace(/<[^>]+>/g, ''))
          : 'Pre-Owned',
        dateLabel: dateMatch ? dateMatch[1] : soldOnly ? 'Sold' : 'Active',
        shipping: 9.5,
        imageUrl: isSafeHttpUrl(imgMatch?.[1]),
        listingUrl: isSafeHttpUrl(cleanUrl),
      });
    }

    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

const STOP_ADJECTIVES = new Set([
  'vintage',
  'retro',
  'pre-owned',
  'classic',
  'heavyweight',
  'modern',
  'casual',
  'basic',
  'tone',
  'collectible',
  'genuine',
  'authentic',
  'rare',
  'item',
]);

export function broadenSearchQuery(q: string): string | null {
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
}

function isGamesOrTechCategory(category: string, hint: ThriftCategoryHint): boolean {
  if (hint === 'games_tech') return true;
  const c = category.toLowerCase();
  return (
    c.includes('game') ||
    c.includes('console') ||
    c.includes('audio') ||
    c.includes('camera') ||
    c.includes('electronic') ||
    c.includes('nintendo') ||
    c.includes('playstation') ||
    c.includes('xbox')
  );
}

function isGlassOrAntiquesCategory(category: string, hint: ThriftCategoryHint): boolean {
  if (hint === 'glass_antiques') return true;
  const c = category.toLowerCase();
  return (
    c.includes('collect') ||
    c.includes('glass') ||
    c.includes('pyrex') ||
    c.includes('ceramic') ||
    c.includes('antique') ||
    c.includes('home') ||
    c.includes('kitchen') ||
    c.includes('cookware')
  );
}

/**
 * Multi-category parallel candidate fetcher:
 * Casts a wide net across Poshmark, PriceCharting, and eBay public search depending on category,
 * deduplicates listings, and returns rich thumbnails for CLIP photo-to-photo visual re-ranking.
 */
export async function fetchMultiCategoryCandidates(options: {
  queries: string[];
  category: string;
  categoryHint?: ThriftCategoryHint;
}): Promise<MarketplaceFetchResult> {
  const hint = options.categoryHint || 'auto';
  const uniqueQueries = Array.from(
    new Set(
      options.queries
        .map((q) => q.trim())
        .filter((q) => q.length >= 2)
        .slice(0, 3)
    )
  );
  if (!uniqueQueries.length) {
    return { candidates: [], soldTotal: 0, activeTotal: 0, queriesTried: [], sourcesUsed: [] };
  }

  const primaryQuery = uniqueQueries[0];
  const secondaryQuery = uniqueQueries[1] || broadenSearchQuery(primaryQuery);
  const gamesTech = isGamesOrTechCategory(options.category, hint);
  const glassAntiques = isGlassOrAntiquesCategory(options.category, hint);

  const tasks: Array<Promise<{ source: PlatformName; items: RawMarketplaceCandidate[]; soldTotal?: number; activeTotal?: number }>> = [];

  // Always query Poshmark sold + active for Apparel/Shoes/Bags/Home/General
  tasks.push(
    Promise.all([
      fetchPoshmarkCatalog(primaryQuery, 'sold_out'),
      fetchPoshmarkCatalog(primaryQuery, 'available'),
    ]).then(([soldRes, activeRes]) => ({
      source: 'Poshmark' as const,
      items: [...soldRes.items.slice(0, 22), ...activeRes.items.slice(0, 8)],
      soldTotal: soldRes.total,
      activeTotal: activeRes.total,
    }))
  );

  // Secondary broader Poshmark query gives visual diversity so CLIP image-to-image finds the exact graphic/pattern!
  if (secondaryQuery && secondaryQuery.toLowerCase() !== primaryQuery.toLowerCase()) {
    tasks.push(
      fetchPoshmarkCatalog(secondaryQuery, 'sold_out').then((soldRes) => ({
        source: 'Poshmark' as const,
        items: soldRes.items.slice(0, 14),
        soldTotal: 0,
        activeTotal: 0,
      }))
    );
  }

  // ShopGoodwill live public thrift catalog (massive real-photo coverage for cameras, Pyrex, games, antiques, and vintage!)
  tasks.push(
    fetchShopGoodwillCatalog(primaryQuery).then((items) => ({
      source: 'ShopGoodwill' as const,
      items: items.slice(0, gamesTech || glassAntiques ? 10 : 6),
    }))
  );

  // Video games, consoles, controllers, retro electronics & collectibles -> PriceCharting
  if (gamesTech || glassAntiques || hint === 'auto') {
    tasks.push(
      fetchPriceChartingCatalog(primaryQuery).then((items) => ({
        source: 'PriceCharting' as const,
        items: items.slice(0, gamesTech ? 14 : 6),
      }))
    );
  }

  // eBay public sold listings (critical for Pyrex, glassware, cameras, electronics, antiques, and rare tees)
  tasks.push(
    fetchEbayPublicListings(primaryQuery, true).then(async (soldItems) => {
      if (soldItems.length >= 4) {
        return { source: 'eBay' as const, items: soldItems.slice(0, 16) };
      }
      const activeFallback = await fetchEbayPublicListings(primaryQuery, false);
      return {
        source: 'eBay' as const,
        items: [...soldItems, ...activeFallback].slice(0, 16),
      };
    })
  );

  const settled = await Promise.all(tasks);

  const seenKeys = new Set<string>();
  const combined: RawMarketplaceCandidate[] = [];
  const sourcesUsed = new Set<PlatformName>();
  let soldTotal = 0;
  let activeTotal = 0;

  for (const bucket of settled) {
    if (bucket.items.length > 0) sourcesUsed.add(bucket.source);
    if (bucket.soldTotal) soldTotal = Math.max(soldTotal, bucket.soldTotal);
    if (bucket.activeTotal) activeTotal = Math.max(activeTotal, bucket.activeTotal);
    for (const item of bucket.items) {
      const dedupeKey = `${item.marketplace}:${item.imageUrl || item.title.toLowerCase().slice(0, 48)}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      combined.push(item);
    }
  }

  // If primary queries returned very few items, broaden once more on Poshmark + PriceCharting
  if (combined.length < 4) {
    const broad = broadenSearchQuery(secondaryQuery || primaryQuery);
    if (broad && !uniqueQueries.includes(broad)) {
      uniqueQueries.push(broad);
      const [poshSold, poshAct, pcFallback] = await Promise.all([
        fetchPoshmarkCatalog(broad, 'sold_out'),
        fetchPoshmarkCatalog(broad, 'available'),
        gamesTech ? fetchPriceChartingCatalog(broad) : Promise.resolve([]),
      ]);
      soldTotal = Math.max(soldTotal, poshSold.total);
      activeTotal = Math.max(activeTotal, poshAct.total);
      for (const item of [...poshSold.items.slice(0, 18), ...pcFallback.slice(0, 8)]) {
        const dedupeKey = `${item.marketplace}:${item.imageUrl || item.title.toLowerCase().slice(0, 48)}`;
        if (!seenKeys.has(dedupeKey)) {
          seenKeys.add(dedupeKey);
          combined.push(item);
          sourcesUsed.add(item.marketplace);
        }
      }
    }
  }

  return {
    candidates: combined,
    soldTotal: Math.max(soldTotal, combined.filter((c) => c.sold).length),
    activeTotal: Math.max(activeTotal, 1),
    queriesTried: uniqueQueries,
    sourcesUsed: Array.from(sourcesUsed),
  };
}
