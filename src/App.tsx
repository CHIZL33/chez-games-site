import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Check,
  Copy,
  Crop,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  ScanLine,
  Search,
  ShieldAlert,
  Tag,
  Trash2,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { CropMatchCanvas } from './components/CropMatchCanvas';
import { InstallSheet } from './components/InstallSheet';
import { LensCamera } from './components/LensCamera';
import { PriceHistoryChart } from './components/PriceHistoryChart';
import { RapidCameraModal } from './components/RapidCameraModal';
import { SoldCompsGrid } from './components/SoldCompsGrid';
import { VaultTracker } from './components/VaultTracker';
import { VisualMatchStrip } from './components/VisualMatchStrip';
import { buildMarketplaceDeepLinks, SAMPLE_PRESETS } from './data/samplePresets';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  CropRect,
  PLATFORM_FEES,
  PhotoSlots,
  PlatformName,
  RapidShotItem,
  ScanResult,
  ThriftCategoryHint,
  VaultItem,
  VERIFICATION_DISCLAIMER,
  VerdictType,
  VisualMatchCandidate,
} from './types';
import { extractCleanCropText } from './utils/cropOcr';
import { runOnDeviceLensScan } from './utils/freeLocalScanner';
import { compressImageFile } from './utils/imageCompress';

type ActiveTab = 'scan' | 'comps' | 'vault';
type ConditionTier = 'mint' | 'good' | 'flawed';
type GameTierMode = 'loose' | 'cib' | 'newSealed';

const CATEGORY_QUICK_CHIPS: Array<{ id: ThriftCategoryHint; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'apparel', label: 'Apparel' },
  { id: 'shoes_bags', label: 'Shoes & Bags' },
  { id: 'games_tech', label: 'Games & Tech' },
  { id: 'glass_antiques', label: 'Glass & Antiques' },
];

const VAULT_STORAGE_KEY = 'chez_thrift_scanner_vault_v3';
const GAS_STORAGE_KEY = 'chez_thrift_scanner_trip_gas_v3';
const STORE_STORAGE_KEY = 'chez_thrift_scanner_default_store_v3';
const HISTORY_STORAGE_KEY = 'chez_thrift_scanner_history_v2';

function loadVault(): VaultItem[] {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadScanHistory(): ScanResult[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function calcMedian(nums: number[]): number {
  if (!nums.length) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function getConditionConfig(category: string): Record<ConditionTier, { label: string; factor: number }> {
  const c = category.toLowerCase();
  if (c.includes('collect') || c.includes('glass') || c.includes('home')) {
    return {
      mint: { label: 'Mint / Bright (+20%)', factor: 1.2 },
      good: { label: 'Light Wear', factor: 1.0 },
      flawed: { label: 'Chip / Crack (-45%)', factor: 0.55 },
    };
  }
  if (c.includes('game') || c.includes('audio')) {
    return {
      mint: { label: 'Mint / CIB (+25%)', factor: 1.25 },
      good: { label: 'Good / Tested', factor: 1.0 },
      flawed: { label: 'Untested (-40%)', factor: 0.6 },
    };
  }
  return {
    mint: { label: 'NWT / Mint (+20%)', factor: 1.2 },
    good: { label: 'Good', factor: 1.0 },
    flawed: { label: 'Flawed (-30%)', factor: 0.7 },
  };
}

export default function App() {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [activeTab, setActiveTab] = useState<ActiveTab>('scan');
  const [scanResult, setScanResult] = useState<ScanResult>(SAMPLE_PRESETS[0]);
  const [photos, setPhotos] = useState<PhotoSlots>({ front: null, tag: null, detail: null });

  // Interactive Crop-to-Match Studio state
  const [isCropping, setIsCropping] = useState(false);
  const [lastCropRect, setLastCropRect] = useState<CropRect>({
    x: 0.1,
    y: 0.1,
    width: 0.8,
    height: 0.8,
  });
  const [lastRotation, setLastRotation] = useState<number>(0);
  const [croppedPreview, setCroppedPreview] = useState<string | null>(null);

  // Rapid Aisle & Same-Item Rapid Fire Continuous Capture Mode + Background Queue
  const [rapidModeOpen, setRapidModeOpen] = useState(false);
  const [rapidInitialStyle, setRapidInitialStyle] = useState<'same-item' | 'shelf-sweep'>('same-item');
  const [rapidShots, setRapidShots] = useState<RapidShotItem[]>([]);
  const rapidInFlightRef = useRef<Set<string>>(new Set());

  const [categoryHint, setCategoryHint] = useState<ThriftCategoryHint>('auto');
  const [noTag, setNoTag] = useState(false);
  const [rackPrice, setRackPrice] = useState<number>(SAMPLE_PRESETS[0].defaultRack ?? 18);
  const [targetPlatform, setTargetPlatform] = useState<PlatformName>('eBay');
  const [queryHint, setQueryHint] = useState('');
  const [activeQueryIdx, setActiveQueryIdx] = useState(0);

  const [mpFilter, setMpFilter] = useState<'All' | PlatformName>('All');
  const [stripOutliers, setStripOutliers] = useState(true);
  const [conditionTier, setConditionTier] = useState<ConditionTier>('good');
  const [gameTierMode, setGameTierMode] = useState<GameTierMode>('loose');
  const [sellerShipCost, setSellerShipCost] = useState<number>(0);

  const [isScanning, setIsScanning] = useState(false);
  const [scanStatusText, setScanStatusText] = useState('Matching visual features…');
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showInstallSheet, setShowInstallSheet] = useState(false);

  const [scanHistory, setScanHistory] = useState<ScanResult[]>(loadScanHistory);
  const [vault, setVault] = useState<VaultItem[]>(loadVault);
  const [defaultStore, setDefaultStore] = useState<string>(() => {
    return localStorage.getItem(STORE_STORAGE_KEY) || 'Goodwill';
  });
  const [tripGasCost, setTripGasCost] = useState<number>(() => {
    const saved = parseFloat(localStorage.getItem(GAS_STORAGE_KEY) || '0');
    return Number.isFinite(saved) && saved >= 0 ? saved : 0;
  });

  const frontInputRef = useRef<HTMLInputElement>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const detailInputRef = useRef<HTMLInputElement>(null);
  const verdictRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(vault));
    } catch {
      // Ignore storage quota errors
    }
  }, [vault]);

  useEffect(() => {
    try {
      localStorage.setItem(GAS_STORAGE_KEY, String(tripGasCost));
      localStorage.setItem(STORE_STORAGE_KEY, defaultStore);
    } catch {
      // Ignore storage quota errors
    }
  }, [tripGasCost, defaultStore]);

  useEffect(() => {
    try {
      // Avoid storing giant base64 strings inside localStorage history
      const compact = scanHistory.slice(0, 8).map((item) => ({
        ...item,
        croppedImage: null,
      }));
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
  }, [scanHistory]);

  const recordScanHistory = (res: ScanResult) => {
    if (res.source === 'sample-dataset' || res.source === 'offline-fallback') return;
    setScanHistory((prev) => {
      const deduped = prev.filter((item) => item.title.toLowerCase() !== res.title.toLowerCase());
      return [res, ...deduped].slice(0, 8);
    });
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  };

  const conditionConfig = useMemo(
    () => getConditionConfig(scanResult.category),
    [scanResult.category]
  );

  const hasGameTiers = Boolean(
    scanResult.gameTiers &&
      (scanResult.gameTiers.loose || scanResult.gameTiers.cib || scanResult.gameTiers.newSealed)
  );

  // Live recalculated financial metrics, category-adaptive condition & game tier pricing
  const metrics = useMemo(() => {
    const cleanComps = stripOutliers
      ? scanResult.soldComps.filter((c) => !c.outlier)
      : scanResult.soldComps;
    const prices = cleanComps.map((c) => c.price);

    let compMedian: number;
    let fmvLow: number;
    let fmvHigh: number;

    if (hasGameTiers && scanResult.gameTiers) {
      const tierPrice =
        scanResult.gameTiers[gameTierMode] ||
        scanResult.gameTiers.loose ||
        scanResult.gameTiers.cib ||
        scanResult.fmvMedian;
      compMedian = tierPrice;
      fmvLow = Math.max(1, tierPrice * 0.85);
      fmvHigh = tierPrice * 1.18;
    } else {
      const condFactor = conditionConfig[conditionTier].factor;
      const rawMedian = prices.length ? calcMedian(prices) : scanResult.fmvMedian;
      compMedian = rawMedian * condFactor;
      fmvLow = (prices.length ? Math.min(...prices) : scanResult.fmvLow) * condFactor;
      fmvHigh = (prices.length ? Math.max(...prices) : scanResult.fmvHigh) * condFactor;
    }

    const str = scanResult.estimatedStr;
    const isStrTrap = str < 40;
    const feeRate = PLATFORM_FEES[targetPlatform] ?? 0.1325;
    const estFee = compMedian * feeRate;
    const netProfit = compMedian - estFee - rackPrice - sellerShipCost;
    const roi = rackPrice > 0 ? Math.round((netProfit / rackPrice) * 100) : 0;
    const maxToPay = Math.max(0, (compMedian * (1 - feeRate) - sellerShipCost) / 2.5);

    const primaryPlatforms: PlatformName[] = ['eBay', 'Poshmark', 'Mercari', 'Depop', 'Grailed'];
    const platformPayouts = primaryPlatforms
      .map((p) => {
        const net = compMedian * (1 - PLATFORM_FEES[p]) - rackPrice - sellerShipCost;
        return { platform: p, net };
      })
      .sort((a, b) => b.net - a.net);

    let liveVerdict: VerdictType;
    if (rackPrice > maxToPay * 1.45 || isStrTrap || netProfit <= 5) {
      liveVerdict = 'PASS';
    } else if (rackPrice > maxToPay || str < 50 || noTag) {
      liveVerdict = 'MAYBE';
    } else {
      liveVerdict = 'BUY';
    }

    const effectiveRedFlags =
      noTag && scanResult.taglessRedFlags?.length
        ? [...scanResult.taglessRedFlags, ...scanResult.authenticityRedFlags.slice(0, 2)]
        : scanResult.authenticityRedFlags;

    return {
      compMedian,
      fmvLow,
      fmvHigh,
      str,
      isStrTrap,
      feeRate,
      estFee,
      netProfit,
      roi,
      maxToPay,
      liveVerdict,
      effectiveRedFlags,
      platformPayouts,
    };
  }, [
    scanResult,
    stripOutliers,
    targetPlatform,
    rackPrice,
    noTag,
    conditionTier,
    conditionConfig,
    hasGameTiers,
    gameTierMode,
    sellerShipCost,
  ]);

  const activeQuery =
    scanResult.searchQueries[activeQueryIdx] || scanResult.searchQueries[0] || scanResult.title;

  const activeDeepLinks = useMemo(() => {
    if (activeQueryIdx === 0 && scanResult.deepLinks) return scanResult.deepLinks;
    return buildMarketplaceDeepLinks(activeQuery);
  }, [activeQuery, activeQueryIdx, scanResult.deepLinks]);

  const uploadedCount = [photos.front, noTag ? null : photos.tag, photos.detail].filter(Boolean).length;
  const maxSlots = noTag ? 2 : 3;

  // =========================================================================
  // RAPID AISLE BACKGROUND QUEUE WORKER (Free uncapped /api/visual-match, concurrency = 2)
  // =========================================================================
  useEffect(() => {
    const MAX_CONCURRENT = 2;
    const currentlyScanning = rapidInFlightRef.current.size;
    if (currentlyScanning >= MAX_CONCURRENT) return;

    const slotsAvailable = MAX_CONCURRENT - currentlyScanning;
    const nextToRun = rapidShots
      .filter((s) => s.status === 'queued' && !rapidInFlightRef.current.has(s.id))
      .slice(0, slotsAvailable);

    if (!nextToRun.length) return;

    for (const shot of nextToRun) {
      rapidInFlightRef.current.add(shot.id);
      setRapidShots((prev) =>
        prev.map((item) => (item.id === shot.id ? { ...item, status: 'scanning' } : item))
      );

      (async () => {
        try {
          // Run clean multi-angle OCR across the primary shot + any tag/back angles in the same-item bundle!
          const { ocrText, detectedRn } = await extractCleanCropText(
            shot.imageDataUrl,
            null,
            shot.extraImages || []
          );

          const res = await fetch('/api/visual-match', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              croppedImage: shot.imageDataUrl,
              extraImages: shot.extraImages || [],
              categoryHint: shot.categoryHint,
              ocrText,
              detectedRn,
              noTag,
              rackPrice: shot.rackPrice,
              platform: targetPlatform,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data?.result) {
            throw new Error(data?.error || `Visual match failed (HTTP ${res.status})`);
          }
          const matched: ScanResult = {
            ...data.result,
            croppedImage: shot.imageDataUrl,
            extraImages: shot.extraImages,
            lockedMatchId: null,
            defaultRack: shot.rackPrice,
          };
          setRapidShots((prev) =>
            prev.map((item) =>
              item.id === shot.id ? { ...item, status: 'done', result: matched } : item
            )
          );
          recordScanHistory(matched);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Match failed';
          setRapidShots((prev) =>
            prev.map((item) =>
              item.id === shot.id ? { ...item, status: 'error', error: msg } : item
            )
          );
        } finally {
          rapidInFlightRef.current.delete(shot.id);
        }
      })();
    }
  }, [rapidShots, noTag, targetPlatform]);

  const handleRapidSnapShot = (payload: {
    imageDataUrl: string;
    fullImageDataUrl: string;
    extraImages?: string[];
  }) => {
    const newShot: RapidShotItem = {
      id: `rapid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      imageDataUrl: payload.imageDataUrl,
      fullImageDataUrl: payload.fullImageDataUrl,
      extraImages: payload.extraImages,
      status: 'queued',
      rackPrice,
      categoryHint,
      capturedAt: Date.now(),
    };
    setRapidShots((prev) => [newShot, ...prev].slice(0, 30));
    if (payload.extraImages?.length) {
      showToast(`Matching ${1 + payload.extraImages.length} angles + tag intel…`);
    }
  };

  const handleOpenRapidShotFull = (shot: RapidShotItem) => {
    setPhotos({
      front: shot.fullImageDataUrl,
      tag: shot.extraImages?.[0] || null,
      detail: shot.extraImages?.[1] || null,
    });
    setCroppedPreview(shot.imageDataUrl);
    setRackPrice(shot.rackPrice);
    if (shot.result) {
      setScanResult({
        ...shot.result,
        croppedImage: shot.imageDataUrl,
        extraImages: shot.extraImages,
      });
      setActiveQueryIdx(0);
      setConditionTier('good');
      setGameTierMode('loose');
      setIsCropping(false);
      setTimeout(() => {
        verdictRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    } else {
      setIsCropping(true);
    }
  };

  const handleSaveRapidShotToVault = (shot: RapidShotItem) => {
    if (!shot.result || shot.savedToVault) return;
    const newItem: VaultItem = {
      uid: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: shot.result.title,
      brand: shot.result.brand,
      category: shot.result.category,
      store: defaultStore,
      platform: targetPlatform,
      status: 'Watching',
      bin: '',
      paid: Number(shot.rackPrice.toFixed(2)),
      estValue: Number(shot.result.fmvMedian.toFixed(2)),
      soldFor: 0,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setVault((prev) => [newItem, ...prev]);
    setRapidShots((prev) =>
      prev.map((s) => (s.id === shot.id ? { ...s, savedToVault: true } : s))
    );
    showToast(`Saved ${shot.result.title.slice(0, 28)} to Vault`);
  };

  const handleSaveAllRapidBuys = () => {
    const winners = rapidShots.filter(
      (s) => s.status === 'done' && s.result?.verdict === 'BUY' && !s.savedToVault
    );
    if (!winners.length) {
      showToast('No unsaved BUY finds yet');
      return;
    }
    const newItems: VaultItem[] = winners.map((shot) => ({
      uid: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: shot.result!.title,
      brand: shot.result!.brand,
      category: shot.result!.category,
      store: defaultStore,
      platform: targetPlatform,
      status: 'Watching',
      bin: '',
      paid: Number(shot.rackPrice.toFixed(2)),
      estValue: Number(shot.result!.fmvMedian.toFixed(2)),
      soldFor: 0,
      createdAt: new Date().toISOString().slice(0, 10),
    }));
    const savedIds = new Set(winners.map((w) => w.id));
    setVault((prev) => [...newItems, ...prev]);
    setRapidShots((prev) =>
      prev.map((s) => (savedIds.has(s.id) ? { ...s, savedToVault: true } : s))
    );
    showToast(`Saved ${winners.length} BUY find${winners.length === 1 ? '' : 's'} to Vault`);
  };

  // =========================================================================
  // 1. TRUE PHOTO-TO-PHOTO VISUAL MATCH PIPELINE (Triggered from Crop Studio)
  // =========================================================================
  const executeVisualCropMatch = async (payload: {
    croppedDataUrl: string;
    cropRect: CropRect;
    rotation: number;
  }) => {
    setLastCropRect(payload.cropRect);
    setLastRotation(payload.rotation);
    setCroppedPreview(payload.croppedDataUrl);
    setIsScanning(true);
    setFallbackNotice(null);

    if (!isOnline) {
      setScanStatusText('Offline — running local fallback scan…');
      try {
        const offlineRes = await runOnDeviceLensScan({
          photos: { front: payload.croppedDataUrl, tag: noTag ? null : photos.tag, detail: photos.detail },
          noTag,
          rackPrice,
          queryHint,
          platform: targetPlatform,
          onProgress: setScanStatusText,
        });
        setScanResult({ ...offlineRes, croppedImage: payload.croppedDataUrl });
        setIsCropping(false);
        setFallbackNotice('Offline mode — connect to the internet for live photo-to-photo marketplace matching.');
      } finally {
        setIsScanning(false);
      }
      return;
    }

    try {
      // Step 1: Extract clean upright/rotated text, vintage tag cues & RN# across all angles!
      setScanStatusText('1/3 · Reading cropped visual features, tags & RN#…');
      const extraAngles = [
        ...(!noTag && photos.tag ? [photos.tag] : []),
        ...(photos.detail ? [photos.detail] : []),
      ];
      const { ocrText, detectedRn } = await extractCleanCropText(
        payload.croppedDataUrl,
        noTag ? null : photos.tag,
        photos.detail ? [photos.detail] : []
      );

      // Step 2: Send cropped image + extra angles to Server Photo-to-Photo CLIP Matcher + Vintage Tag Intel
      setScanStatusText('2/3 · Pulling live listings & ranking photos visually…');
      const res = await fetch('/api/visual-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          croppedImage: payload.croppedDataUrl,
          extraImages: extraAngles,
          categoryHint,
          queryHint: queryHint.trim(),
          ocrText,
          detectedRn,
          noTag,
          rackPrice,
          platform: targetPlatform,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.result) {
        throw new Error(data?.error || `Visual match returned HTTP ${res.status}`);
      }

      const nextScan: ScanResult = {
        ...data.result,
        croppedImage: payload.croppedDataUrl,
        lockedMatchId: null,
        defaultRack: rackPrice,
      };

      setScanResult(nextScan);
      recordScanHistory(nextScan);
      setActiveQueryIdx(0);
      setConditionTier('good');
      setGameTierMode('loose');
      setIsCropping(false);

      const count = nextScan.visualCandidates?.length || 0;
      const topPct = nextScan.visualConfidence || 0;
      showToast(
        count > 0
          ? `Ranked ${count} real photos (Top match ${topPct}%)`
          : 'Visual scan complete — adjust crop to refine'
      );
      setTimeout(() => {
        verdictRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Visual match unavailable';
      setFallbackNotice(`Visual match fallback: ${msg}`);
      showToast('Could not complete visual match');
    } finally {
      setIsScanning(false);
    }
  };

  // =========================================================================
  // 2. ONE-TAP "LOCK EXACT MATCH" ON ANY VISUAL CANDIDATE CARD
  // =========================================================================
  const handleLockVisualMatch = async (candidate: VisualMatchCandidate) => {
    if (!isOnline) {
      showToast('Connect to the internet to lock live comps');
      return;
    }
    setIsScanning(true);
    setScanStatusText(`Locking exact comps for "${candidate.title.slice(0, 42)}"…`);
    try {
      const res = await fetch('/api/refine-comps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: candidate.title,
          category: scanResult.category,
          categoryHint,
        }),
      });
      const live = await res.json().catch(() => null);

      setScanResult((prev) => {
        const refinedComps =
          live?.found && Array.isArray(live.comps) && live.comps.length > 0
            ? live.comps
            : prev.soldComps;
        const refinedMedian =
          live?.found && live.fmvMedian > 0 ? live.fmvMedian : candidate.price;
        return {
          ...prev,
          lockedMatchId: candidate.id,
          title: candidate.title,
          brand: candidate.brand || prev.brand,
          modelEra: `Locked exact match · ${candidate.visualSimilarity}% visual match on ${candidate.marketplace}`,
          fmvLow: live?.found && live.fmvLow > 0 ? live.fmvLow : candidate.price * 0.85,
          fmvMedian: refinedMedian,
          fmvHigh: live?.found && live.fmvHigh > 0 ? live.fmvHigh : candidate.price * 1.15,
          estimatedStr: live?.found ? live.estimatedStr : prev.estimatedStr,
          estimatedSoldCount: live?.found ? live.soldCount : prev.estimatedSoldCount,
          estimatedActiveCount: live?.found ? live.activeCount : prev.estimatedActiveCount,
          soldComps: refinedComps,
          gameTiers: candidate.gameTiers || live?.gameTiers || prev.gameTiers,
          searchQueries: [
            candidate.title.slice(0, 72),
            ...prev.searchQueries.filter((q) => q !== candidate.title.slice(0, 72)),
          ].slice(0, 3),
          deepLinks: live?.deepLinks || buildMarketplaceDeepLinks(candidate.title),
          webSources: live?.webSources?.length ? live.webSources : prev.webSources,
          liveQueryUsed: candidate.title,
        };
      });
      setActiveQueryIdx(0);
      showToast(`Locked exact match ($${candidate.price.toFixed(0)} ${candidate.marketplace})`);
    } catch {
      showToast('Failed to refresh exact match comps');
    } finally {
      setIsScanning(false);
    }
  };

  // =========================================================================
  // 3. MANUAL KEYWORD / BARCODE / QUERY REFINEMENT SEARCH
  // =========================================================================
  const executeTextOrBarcodeSearch = async (overrideQuery?: string) => {
    let activeHint = (overrideQuery ?? queryHint).trim();
    if (!activeHint) {
      if (photos.front) {
        setIsCropping(true);
        return;
      }
      showToast('Snap a photo or type an item / barcode to search');
      return;
    }

    setIsScanning(true);
    setFallbackNotice(null);

    try {
      // Auto-resolve 8–14 digit barcode / ISBN / UPC first
      const cleanedDigits = activeHint.replace(/[\s-]/g, '');
      let barcodeMeta: { title?: string; brand?: string; category?: string } | null = null;
      if (/^[0-9]{8,13}[0-9Xx]?$/.test(cleanedDigits) && isOnline) {
        setScanStatusText(`Looking up barcode ${cleanedDigits}…`);
        try {
          const bcRes = await fetch('/api/barcode', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: cleanedDigits }),
          });
          const bcData = await bcRes.json().catch(() => null);
          if (bcData?.found && bcData.query) {
            activeHint = bcData.query;
            barcodeMeta = bcData;
            setQueryHint(bcData.query);
            showToast(`Barcode matched: ${bcData.title}`);
          }
        } catch {
          // Continue with raw digits
        }
      }

      setScanStatusText(`Checking multi-marketplace comps for "${activeHint}"…`);
      const res = await fetch('/api/refine-comps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: activeHint,
          category: barcodeMeta?.category || scanResult.category,
          categoryHint,
        }),
      });
      const live = await res.json().catch(() => null);

      if (live?.found && Array.isArray(live.comps) && live.comps.length > 0) {
        const nextScan: ScanResult = {
          id: `query-${Date.now()}`,
          source: 'on-device-lens-web',
          brand: barcodeMeta?.brand || live.comps[0]?.platform || 'Live Search',
          title: barcodeMeta?.title || activeHint,
          modelEra: `Live multi-marketplace comps (${live.comps.length} listings found)`,
          material: 'Verify material & condition in person',
          category:
            barcodeMeta?.category ||
            (categoryHint === 'games_tech'
              ? 'Games'
              : categoryHint === 'glass_antiques'
              ? 'Collectibles'
              : categoryHint === 'shoes_bags'
              ? 'Footwear'
              : 'Apparel'),
          noTag,
          authenticityRedFlags: [
            'Compare exact graphic, model number, or maker backstamp against sold thumbnails below.',
            'Inspect condition carefully—chips, dry rot, corrosion, or missing parts drop resale ceiling sharply.',
          ],
          searchQueries: [activeHint, activeHint.split(' ').slice(0, 3).join(' '), activeHint],
          fmvLow: live.fmvLow,
          fmvMedian: live.fmvMedian,
          fmvHigh: live.fmvHigh,
          estimatedStr: live.estimatedStr,
          estimatedSoldCount: live.soldCount,
          estimatedActiveCount: live.activeCount,
          verdict: live.estimatedStr < 40 ? 'PASS' : 'MAYBE',
          verdictReasoning: `Pulled ${live.comps.length} live comps across marketplaces for "${activeHint}".`,
          resaleScore: Math.min(92, Math.max(25, Math.round(live.estimatedStr * 0.9 + 15))),
          soldComps: live.comps,
          visualCandidates: live.comps.slice(0, 8).map((c: ScanResult['soldComps'][number]) => ({
            id: c.id,
            title: c.title,
            price: c.price,
            sold: c.sold ?? true,
            marketplace: c.platform,
            condition: c.condition,
            dateLabel: c.dateLabel,
            shipping: c.shipping,
            imageUrl: c.imageUrl,
            listingUrl: c.url,
            size: c.size,
            visualSimilarity: c.visualSimilarity ?? 78,
            gameTiers: c.gameTiers,
          })),
          gameTiers: live.gameTiers,
          deepLinks: live.deepLinks || buildMarketplaceDeepLinks(activeHint),
          webSources: live.webSources || [],
          liveQueryUsed: live.query || activeHint,
          disclaimer: VERIFICATION_DISCLAIMER,
          defaultRack: rackPrice,
        };
        setScanResult(nextScan);
        recordScanHistory(nextScan);
        setActiveQueryIdx(0);
        setConditionTier('good');
        setGameTierMode('loose');
        showToast(`Loaded ${live.comps.length} live comps ($${live.fmvMedian.toFixed(0)} med)`);
        verdictRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        showToast(`No direct comps for "${activeHint}" — try eBay Sold or WorthPoint links`);
        setScanResult((prev) => ({
          ...prev,
          title: activeHint,
          searchQueries: [activeHint, prev.searchQueries[1] || activeHint, prev.searchQueries[2] || activeHint],
          deepLinks: buildMarketplaceDeepLinks(activeHint),
        }));
      }
    } finally {
      setIsScanning(false);
    }
  };

  // Capture / Upload handlers -> IMMEDIATELY open Interactive Crop-to-Match Studio!
  const handleLiveCameraSnap = (dataUrl: string) => {
    setPhotos((prev) => ({ ...prev, front: dataUrl }));
    setLastCropRect({ x: 0.1, y: 0.1, width: 0.8, height: 0.8 });
    setLastRotation(0);
    setIsCropping(true);
    showToast('Drag corners around the exact item, then tap Find Visual Matches');
  };

  const handleBarcodeDetected = (code: string) => {
    setQueryHint(code);
    showToast(`Barcode read: ${code}`);
    void executeTextOrBarcodeSearch(code);
  };

  const handlePhotoUpload = async (slot: keyof PhotoSlots, file?: File) => {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotos((prev) => ({ ...prev, [slot]: compressed }));
      if (slot === 'front') {
        setLastCropRect({ x: 0.1, y: 0.1, width: 0.8, height: 0.8 });
        setLastRotation(0);
        setIsCropping(true);
        showToast('Crop tightly around the logo or item to match');
      } else {
        showToast(`${slot === 'tag' ? 'Tag' : 'Hardware'} photo added — re-crop or rescan to include`);
      }
    } catch {
      showToast('Could not read photo');
    }
  };

  const clearPhotoSlot = (slot: keyof PhotoSlots) => {
    setPhotos((prev) => ({ ...prev, [slot]: null }));
    if (slot === 'front') {
      setIsCropping(false);
      setCroppedPreview(null);
    }
  };

  const handleSelectQuery = async (idx: number) => {
    setActiveQueryIdx(idx);
    const q = scanResult.searchQueries[idx];
    if (q) {
      await executeTextOrBarcodeSearch(q);
    }
  };

  const handleSelectPreset = (preset: ScanResult) => {
    setScanResult(preset);
    setNoTag(preset.noTag);
    setRackPrice(preset.defaultRack ?? 15);
    setActiveQueryIdx(0);
    setConditionTier('good');
    setGameTierMode('loose');
    setFallbackNotice(null);
    showToast(`Loaded ${preset.shortLabel || preset.brand}`);
  };

  const handleSaveToVault = () => {
    const newItem: VaultItem = {
      uid: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: scanResult.title,
      brand: scanResult.brand,
      category: scanResult.category,
      store: defaultStore,
      platform: targetPlatform,
      status: 'Watching',
      bin: '',
      paid: Number(rackPrice.toFixed(2)),
      estValue: Number(metrics.compMedian.toFixed(2)),
      soldFor: 0,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setVault((prev) => [newItem, ...prev]);
    showToast(`Saved to Vault (${defaultStore})`);
  };

  const handleCopyDraft = async () => {
    const listPrice = (metrics.compMedian * 1.1).toFixed(2);
    const draft = [
      `${scanResult.title}${noTag ? ' (No Tag)' : ''}`,
      `Brand: ${scanResult.brand} | Category: ${scanResult.category}`,
      `Suggested List Price: $${listPrice} (Est. Median Sold: $${metrics.compMedian.toFixed(2)})`,
      `Search Keywords: ${scanResult.searchQueries.join(' · ')}`,
      `Condition: Pre-owned. Inspect photos & measurements before purchase.`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(draft);
      showToast('Listing draft copied');
    } catch {
      showToast('Copy unavailable in this browser');
    }
  };

  const handleExportCsv = () => {
    if (!vault.length) {
      showToast('Vault is empty');
      return;
    }
    const headers = [
      'Title',
      'Brand',
      'Store',
      'Status',
      'Bin',
      'Paid',
      'EstValue',
      'SoldFor',
      'Platform',
      'Date',
      'NetProfit',
    ];
    const rows = vault.map((i) => {
      const paid = Number(i.paid) || 0;
      const est = Number(i.estValue) || 0;
      const sold = Number(i.soldFor) || 0;
      const net = i.status === 'Sold' ? (sold - paid).toFixed(2) : (est - paid).toFixed(2);
      return [
        `"${i.title.replace(/"/g, '""')}"`,
        `"${i.brand.replace(/"/g, '""')}"`,
        `"${i.store.replace(/"/g, '""')}"`,
        i.status,
        `"${i.bin.replace(/"/g, '""')}"`,
        paid.toFixed(2),
        est.toFixed(2),
        sold.toFixed(2),
        i.platform,
        i.createdAt,
        net,
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chez-vault-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Vault CSV downloaded');
  };

  const verdictStyles: Record<VerdictType, { badge: string; label: string }> = {
    BUY: { badge: 'bg-[#ECF7F1] text-[#146C43] border-[#B7E1CA]', label: 'BUY' },
    MAYBE: { badge: 'bg-[#FDF6E9] text-[#9A5B13] border-[#EED3A1]', label: 'MAYBE' },
    PASS: { badge: 'bg-[#FEF0EE] text-[#B42318] border-[#F3B9B3]', label: 'PASS' },
  };

  const sourceLabel =
    scanResult.source === 'cloud-vision-hybrid'
      ? 'Cloud Vision Lens + Photo Match'
      : scanResult.source === 'photo-to-photo-visual'
      ? 'Photo-to-Photo Visual Match'
      : scanResult.source === 'on-device-lens-web'
      ? 'Live Multi-Marketplace Comps'
      : scanResult.source === 'offline-fallback'
      ? 'Offline Sample'
      : 'Sample Benchmark';

  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#111111] flex flex-col">
      {/* 3-Zone Editorial Top Bar */}
      <header className="sticky top-0 z-30 bg-[#F6F5F1]/92 backdrop-blur-md border-b border-[#E5E2D9] safe-top">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className="font-serif text-2xl tracking-tight text-[#111111] whitespace-nowrap shrink-0"
          >
            Chez Thrift Scanner
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5F5D57]" aria-label="Primary">
            {(
              [
                { id: 'scan', label: 'Scan' },
                { id: 'comps', label: 'Matches' },
                { id: 'vault', label: `Vault (${vault.length})` },
              ] as const
            ).map((navItem) => {
              const active = activeTab === navItem.id;
              return (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => setActiveTab(navItem.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-[#111111] border-[#111111] font-semibold'
                      : 'border-transparent hover:text-[#111111]'
                  }`}
                >
                  {navItem.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            {!isInstalled && (
              <button
                type="button"
                onClick={() => {
                  if (isInstallable) {
                    install();
                  } else {
                    setShowInstallSheet(true);
                  }
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#111111] text-[#F6F5F1] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#2A2A2A] transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Install App
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Non-intrusive Offline Banner */}
      {!isOnline && (
        <div className="bg-[#FDF6E9] border-b border-[#EED3A1] px-4 py-2 text-xs text-[#9A5B13]">
          <div className="max-w-6xl mx-auto flex items-center justify-center gap-2 font-medium">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>Offline Mode — Local Vault &amp; sample benchmarks remain available.</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12">
        {activeTab === 'scan' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Live Viewfinder OR Interactive Crop-to-Match Studio */}
            <div className="lg:col-span-5 space-y-5">
              {/* Hidden Native Camera / Gallery File Inputs */}
              <input
                ref={frontInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handlePhotoUpload('front', e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <input
                ref={tagInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  void handlePhotoUpload('tag', e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <input
                ref={detailInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  void handlePhotoUpload('detail', e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              {/* Interactive Crop-to-Match Studio when cropping a snapped/uploaded photo */}
              {isCropping && photos.front ? (
                <CropMatchCanvas
                  sourceImage={photos.front}
                  initialCrop={lastCropRect}
                  initialRotation={lastRotation}
                  categoryHint={categoryHint}
                  onCategoryHintChange={setCategoryHint}
                  isScanning={isScanning}
                  scanStatusText={scanStatusText}
                  onConfirmCrop={(payload) => void executeVisualCropMatch(payload)}
                  onCancel={() => setIsCropping(false)}
                />
              ) : (
                <section className="bg-white border border-[#E5E2D9] rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-serif text-2xl text-[#111111] leading-none">
                        Visual Lens
                      </h2>
                      <p className="text-xs text-[#5F5D57] mt-1">
                        Snap or upload → crop the exact item → match real photos
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={noTag}
                      onClick={() => {
                        setNoTag((prev) => !prev);
                        showToast(!noTag ? 'No-Tag mode enabled' : 'Tag slot restored');
                      }}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                        noTag
                          ? 'bg-[#FDF6E9] border-[#E6CFA3] text-[#9A5B13]'
                          : 'bg-[#F6F5F1] border-[#E5E2D9] text-[#5F5D57] hover:text-[#111111]'
                      }`}
                    >
                      <Tag className="w-3.5 h-3.5" />
                      No Tag
                    </button>
                  </div>

                  {/* Mode Launcher Bar: Same-Item Multi-Shot Rapid Fire vs Shelf Sweep */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRapidInitialStyle('same-item');
                        setRapidModeOpen(true);
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-[#B84A27] hover:bg-[#9E3C1D] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-xs"
                    >
                      <Tag className="w-3.5 h-3.5" />
                      Rapid Same Item
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRapidInitialStyle('shelf-sweep');
                        setRapidModeOpen(true);
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-[#111111] hover:bg-[#2A2A2A] text-[#F6F5F1] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Zap className="w-3.5 h-3.5 text-[#F6F5F1]" />
                      Rapid Shelf Sweep
                    </button>
                  </div>

                  {/* Quick Category Focus Chips */}
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {CATEGORY_QUICK_CHIPS.map((chip) => {
                      const active = categoryHint === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setCategoryHint(chip.id)}
                          className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                            active
                              ? 'bg-[#111111] text-[#F6F5F1] font-semibold'
                              : 'bg-[#F6F5F1] text-[#5F5D57] border border-[#E5E2D9] hover:text-[#111111]'
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Live Camera / Photo Viewfinder */}
                  <LensCamera
                    capturedImage={croppedPreview || photos.front}
                    isScanning={isScanning}
                    scanStatusText={scanStatusText}
                    onCaptureDataUrl={handleLiveCameraSnap}
                    onBarcodeDetected={handleBarcodeDetected}
                    onUploadClick={() => frontInputRef.current?.click()}
                    onOpenRapidMode={() => setRapidModeOpen(true)}
                    onClearImage={() => clearPhotoSlot('front')}
                  />

                  {/* One-tap Re-Crop / Rotate CTA when a photo is loaded */}
                  {photos.front && (
                    <button
                      type="button"
                      onClick={() => setIsCropping(true)}
                      className="w-full min-h-[44px] rounded-xl bg-[#FDF6E9] border border-[#E6CFA3] text-[#9A5B13] hover:border-[#B84A27] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Crop className="w-4 h-4 text-[#B84A27]" />
                      Adjust Crop Box or Rotate 90° to Re-Match
                    </button>
                  )}

                  {/* 3-Slot Refinement Matrix (Front + Optional Tag + Hardware) */}
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { key: 'front' as const, num: '01', label: 'Front', sub: 'Crop & Match', ref: frontInputRef, disabled: false },
                        { key: 'tag' as const, num: '02', label: 'Brand / Tag', sub: noTag ? 'Skipped' : 'RN# / OCR', ref: tagInputRef, disabled: noTag },
                        { key: 'detail' as const, num: '03', label: 'Mark / Flaw', sub: 'Backstamp', ref: detailInputRef, disabled: false },
                      ]
                    ).map((slot) => {
                      const img = photos[slot.key];
                      return (
                        <div key={slot.key} className="relative">
                          <button
                            type="button"
                            disabled={slot.disabled}
                            onClick={() => slot.ref.current?.click()}
                            className={`w-full min-h-[72px] rounded-xl border p-2.5 text-left flex flex-col justify-between relative overflow-hidden transition-colors ${
                              slot.disabled
                                ? 'bg-[#EFECE5] border-[#E5E2D9] opacity-55 cursor-not-allowed'
                                : img
                                ? 'border-[#111111] bg-[#111111] text-white'
                                : 'bg-[#F6F5F1] border-[#E5E2D9] hover:border-[#111111]'
                            }`}
                          >
                            {img && !slot.disabled && (
                              <img
                                src={img}
                                alt={`${slot.label} thumbnail`}
                                className="absolute inset-0 w-full h-full object-cover opacity-45"
                              />
                            )}
                            <div className="relative z-10 flex items-center justify-between w-full">
                              <span className={`font-mono text-[10px] font-semibold ${img && !slot.disabled ? 'text-white' : 'text-[#B84A27]'}`}>
                                {slot.num}
                              </span>
                              {img && !slot.disabled && <Check className="w-3.5 h-3.5 text-white" />}
                            </div>
                            <div className="relative z-10">
                              <p className="text-xs font-semibold leading-tight">{slot.label}</p>
                              <p className={`font-mono text-[10px] mt-0.5 ${img && !slot.disabled ? 'text-white/80' : 'text-[#5F5D57]'}`}>
                                {slot.sub}
                              </p>
                            </div>
                          </button>

                          {img && !slot.disabled && (
                            <button
                              type="button"
                              onClick={() => clearPhotoSlot(slot.key)}
                              aria-label={`Clear ${slot.label} photo`}
                              className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#111111] text-white border border-white flex items-center justify-center"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick Keyword / Barcode / Model Number Search + Rack Price */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void executeTextOrBarcodeSearch();
                    }}
                    className="space-y-3"
                  >
                    <div>
                      <label
                        htmlFor="item-query-hint"
                        className="block text-xs font-medium text-[#5F5D57] mb-1.5"
                      >
                        Optional Note, Model #, Barcode / ISBN, or Pyrex Pattern
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="item-query-hint"
                          type="text"
                          value={queryHint}
                          onChange={(e) => setQueryHint(e.target.value)}
                          placeholder="e.g., Canon AE-1, Pyrex 443, Pokemon Emerald, UPC"
                          className="flex-1 min-h-[44px] rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] px-3.5 py-2 text-sm text-[#111111] placeholder:text-[#8E8B82]"
                        />
                        <button
                          type="submit"
                          disabled={isScanning}
                          aria-label="Search multi-marketplace comps"
                          className="min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-[#EFECE5] border border-[#E5E2D9] text-[#111111] hover:border-[#111111] flex items-center justify-center transition-colors"
                        >
                          <Search className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Rack Price + Sell Platform */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="rack-price-input" className="block text-xs font-medium text-[#5F5D57] mb-1.5">
                          Rack Price ($)
                        </label>
                        <input
                          id="rack-price-input"
                          type="number"
                          min="0"
                          step="0.50"
                          value={rackPrice}
                          onChange={(e) => setRackPrice(Math.max(0, parseFloat(e.target.value) || 0))}
                          className="w-full min-h-[44px] rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] px-3.5 py-2 font-mono text-sm font-bold text-[#111111] tabular-nums"
                        />
                      </div>

                      <div>
                        <label htmlFor="target-platform-select" className="block text-xs font-medium text-[#5F5D57] mb-1.5">
                          Platform ({Math.round(metrics.feeRate * 100)}% fee)
                        </label>
                        <select
                          id="target-platform-select"
                          value={targetPlatform}
                          onChange={(e) => setTargetPlatform(e.target.value as PlatformName)}
                          className="w-full min-h-[44px] rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] px-3 py-2 text-sm font-medium text-[#111111]"
                        >
                          {(['eBay', 'Poshmark', 'Mercari', 'Depop', 'Grailed'] as PlatformName[]).map((p) => (
                            <option key={p} value={p}>
                              {p} ({(PLATFORM_FEES[p] * 100).toFixed(1).replace('.0', '')}%)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isScanning}
                      className="w-full min-h-[48px] rounded-xl bg-[#111111] text-[#F6F5F1] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#2A2A2A] active:scale-[0.99] disabled:opacity-60 transition-all"
                    >
                      {isScanning ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          {scanStatusText}
                        </>
                      ) : (
                        <>
                          <ScanLine className="w-4 h-4" />
                          {queryHint.trim()
                            ? 'Pull Live Multi-Marketplace Comps'
                            : photos.front
                            ? 'Open Crop Box & Find Visual Matches'
                            : 'Check Live Comps'}
                        </>
                      )}
                    </button>
                  </form>

                  {fallbackNotice && (
                    <div className="rounded-xl bg-[#FDF6E9] border border-[#EED3A1] px-3.5 py-2.5 text-xs text-[#9A5B13] leading-relaxed">
                      {fallbackNotice}
                    </div>
                  )}
                </section>
              )}

              {/* Rapid Aisle Session Queue Strip (Persists after exiting camera!) */}
              {rapidShots.length > 0 && (
                <section className="bg-white border border-[#E5E2D9] rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Zap className="w-4 h-4 text-[#B84A27]" />
                      <h3 className="text-xs font-semibold text-[#111111]">
                        Rapid Aisle Queue ({rapidShots.length})
                      </h3>
                      {rapidShots.some((s) => s.status === 'queued' || s.status === 'scanning') && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#B84A27]">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Matching…
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {rapidShots.some((s) => s.result?.verdict === 'BUY' && !s.savedToVault) && (
                        <button
                          type="button"
                          onClick={handleSaveAllRapidBuys}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#1E6B45] text-white text-[11px] font-semibold"
                        >
                          Save All BUYs
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setRapidModeOpen(true)}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#111111] text-[#F6F5F1] text-[11px] font-semibold"
                      >
                        Keep Snapping
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRapidShots([]);
                          showToast('Rapid queue cleared');
                        }}
                        aria-label="Clear rapid queue"
                        className="min-h-[32px] min-w-[32px] rounded-lg bg-[#F6F5F1] text-[#5F5D57] hover:text-[#B42318] flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {rapidShots.map((shot) => {
                      const v = shot.result?.verdict;
                      const badgeCls =
                        v === 'BUY'
                          ? 'bg-[#1E6B45] text-white'
                          : v === 'MAYBE'
                          ? 'bg-[#B56E12] text-white'
                          : 'bg-[#B3261E] text-white';
                      return (
                        <button
                          key={shot.id}
                          type="button"
                          onClick={() => handleOpenRapidShotFull(shot)}
                          className="w-28 shrink-0 rounded-xl border border-[#E5E2D9] hover:border-[#111111] bg-[#F6F5F1] overflow-hidden text-left transition-colors"
                        >
                          <div className="relative aspect-square w-full bg-[#181715]">
                            <img
                              src={shot.imageDataUrl}
                              alt={shot.result?.title || 'Rapid snap'}
                              className="w-full h-full object-cover"
                            />
                            {shot.status === 'queued' || shot.status === 'scanning' ? (
                              <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                                <Loader2 className="w-5 h-5 animate-spin text-white" />
                              </div>
                            ) : shot.result ? (
                              <>
                                <span
                                  className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${badgeCls}`}
                                >
                                  {shot.result.verdict}
                                </span>
                                <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white font-mono text-[10px] font-bold tabular-nums">
                                  ${shot.result.fmvMedian.toFixed(0)}
                                </span>
                              </>
                            ) : (
                              <span className="absolute inset-x-0 bottom-0 bg-[#B3261E] text-white font-mono text-[10px] py-0.5 text-center">
                                Tap to crop
                              </span>
                            )}
                          </div>
                          <div className="p-2">
                            <p className="text-[11px] font-semibold text-[#111111] truncate">
                              {shot.result?.title ||
                                (shot.status === 'error' ? 'Needs crop' : 'Matching…')}
                            </p>
                            <p className="font-mono text-[10px] text-[#5F5D57] tabular-nums mt-0.5">
                              {shot.result?.visualConfidence
                                ? `${shot.result.visualConfidence}% vis · $${shot.rackPrice}`
                                : `Rack $${shot.rackPrice}`}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Recent Store Scans History */}
              {scanHistory.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#5F5D57]">
                    <span className="font-medium">Recent Scans ({scanHistory.length})</span>
                    <button
                      type="button"
                      onClick={() => {
                        setScanHistory([]);
                        showToast('Scan history cleared');
                      }}
                      className="font-mono text-[11px] hover:text-[#111111]"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                    {scanHistory.map((item) => {
                      const active = scanResult.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setScanResult(item);
                            setActiveQueryIdx(0);
                            showToast(`Restored ${item.title}`);
                          }}
                          className={`min-h-[40px] max-w-[200px] px-3 py-1.5 rounded-xl text-left text-xs whitespace-nowrap shrink-0 transition-colors flex items-center gap-2 ${
                            active
                              ? 'bg-[#111111] text-[#F6F5F1]'
                              : 'bg-white text-[#111111] border border-[#E5E2D9] hover:border-[#111111]'
                          }`}
                        >
                          <span className="truncate font-medium">{item.title}</span>
                          <span className="font-mono text-[11px] opacity-80 tabular-nums">
                            ${item.fmvMedian.toFixed(0)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Instant Sample Benchmarks */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#5F5D57]">
                  <span className="font-medium">Sample Benchmarks</span>
                  <span className="font-mono text-[11px]">
                    {uploadedCount}/{maxSlots} photos
                  </span>
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                  {SAMPLE_PRESETS.map((preset) => {
                    const active = scanResult.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset)}
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-[#111111] text-[#F6F5F1]'
                            : 'bg-white text-[#111111] border border-[#E5E2D9] hover:border-[#111111]'
                        }`}
                      >
                        {preset.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Photo-to-Photo Visual Matches + Instant Verdict Dossier + Price Chart */}
            <div ref={verdictRef} className="lg:col-span-7 space-y-5">
              {/* TRUE PHOTO-TO-PHOTO VISUAL MATCHES STRIP */}
              {((scanResult.visualCandidates && scanResult.visualCandidates.length > 0) ||
                scanResult.croppedImage) && (
                <VisualMatchStrip
                  croppedImage={scanResult.croppedImage || croppedPreview}
                  candidates={scanResult.visualCandidates || []}
                  lockedMatchId={scanResult.lockedMatchId}
                  visualConfidence={scanResult.visualConfidence}
                  webEntities={scanResult.webEntities}
                  isRefining={isScanning}
                  onLockMatch={(cand) => void handleLockVisualMatch(cand)}
                  onAdjustCrop={() => {
                    if (photos.front) {
                      setIsCropping(true);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                  onSelectEntityQuery={(q) => void executeTextOrBarcodeSearch(q)}
                />
              )}

              <article className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden">
                {/* Item Identity & Verdict Stamp */}
                <div className="p-5 sm:p-6 flex items-start justify-between gap-4 border-b border-[#E5E2D9]">
                  <div className="min-w-0">
                    <p className="text-xs text-[#5F5D57]">
                      {scanResult.brand} · {scanResult.category} · {sourceLabel}
                    </p>
                    <h1 className="font-serif text-3xl sm:text-4xl text-[#111111] leading-[1.08] mt-1 [text-wrap:balance]">
                      {scanResult.title}
                    </h1>
                    <p className="text-xs sm:text-sm text-[#5F5D57] mt-1.5">{scanResult.modelEra}</p>
                    {scanResult.ocrExcerpt && (
                      <p className="font-mono text-[11px] text-[#5F5D57] mt-1.5 truncate">
                        Text read: {scanResult.ocrExcerpt}
                        {scanResult.detectedRn ? ` · RN# ${scanResult.detectedRn}` : ''}
                      </p>
                    )}

                    {/* Multi-Angle Bundle Strip when 2+ rapid-fire angles were fused */}
                    {scanResult.extraImages && scanResult.extraImages.length > 0 && (
                      <div className="mt-2.5 flex items-center gap-1.5">
                        <span className="font-mono text-[10px] text-[#5F5D57] mr-0.5">
                          Fused angles:
                        </span>
                        {[scanResult.croppedImage, ...scanResult.extraImages]
                          .filter((x): x is string => Boolean(x))
                          .slice(0, 5)
                          .map((img, i) => (
                            <img
                              key={i}
                              src={img}
                              alt={`Angle ${i + 1}`}
                              className="w-8 h-8 rounded-md object-cover border border-[#E5E2D9]"
                            />
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={`inline-flex items-center justify-center px-3.5 py-1.5 rounded-xl border font-mono text-sm font-bold tracking-wider ${
                        verdictStyles[metrics.liveVerdict].badge
                      }`}
                    >
                      {verdictStyles[metrics.liveVerdict].label}
                    </div>
                    <p className="font-mono text-[11px] text-[#5F5D57] mt-1.5 tabular-nums">
                      Score <strong className="text-[#111111]">{scanResult.resaleScore}</strong>/100
                    </p>
                  </div>
                </div>

                {/* Vintage Tag, Blank Maker & FTC RN# Intelligence Strip */}
                {scanResult.tagIntel && (
                  <div className="px-5 py-3.5 bg-[#FDF6E9]/85 border-b border-[#EED3A1] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="px-2 py-0.5 rounded-md bg-[#111111] text-[#F6F5F1] font-mono text-[10px] font-bold uppercase tracking-wide">
                        Tag &amp; Era Intel
                      </span>
                      {scanResult.tagIntel.tagMaker && (
                        <span className="px-2 py-0.5 rounded-md bg-[#B84A27] text-white font-mono text-[11px] font-semibold">
                          {scanResult.tagIntel.tagMaker}
                        </span>
                      )}
                      {scanResult.tagIntel.eraEstimate && (
                        <span className="font-semibold text-[#111111]">
                          {scanResult.tagIntel.eraEstimate}
                        </span>
                      )}
                      {scanResult.tagIntel.origin && (
                        <span className="px-2 py-0.5 rounded-md bg-white border border-[#E6CFA3] font-mono text-[11px] text-[#111111]">
                          {scanResult.tagIntel.origin}
                        </span>
                      )}
                      {scanResult.tagIntel.rnNumber && (
                        <span className="px-2 py-0.5 rounded-md bg-white border border-[#E6CFA3] font-mono text-[11px] text-[#111111]">
                          RN# {scanResult.tagIntel.rnNumber}
                          {scanResult.tagIntel.rnBrand ? ` (${scanResult.tagIntel.rnBrand})` : ''}
                        </span>
                      )}
                    </div>
                    {scanResult.tagIntel.ftcLookupUrl && (
                      <a
                        href={scanResult.tagIntel.ftcLookupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[11px] font-semibold text-[#B84A27] hover:underline flex items-center gap-1 shrink-0"
                      >
                        Verify on FTC RN DB
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}

                {/* 4-Column Tabular Valuation Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2D9] border-b border-[#E5E2D9]">
                  <div className="p-4">
                    <p className="text-xs text-[#5F5D57]">Fair Market Value</p>
                    <p className="font-mono text-lg font-bold text-[#111111] tabular-nums mt-0.5">
                      ${metrics.compMedian.toFixed(2)}
                    </p>
                    <p className="font-mono text-[11px] text-[#5F5D57] tabular-nums">
                      ${metrics.fmvLow.toFixed(0)}–${metrics.fmvHigh.toFixed(0)} range
                    </p>
                  </div>

                  <div className="p-4">
                    <p className="text-xs text-[#5F5D57]">Max to Pay</p>
                    <p className="font-mono text-lg font-bold text-[#B84A27] tabular-nums mt-0.5">
                      ${metrics.maxToPay.toFixed(2)}
                    </p>
                    <p className="font-mono text-[11px] text-[#5F5D57]">Target 2.5x margin</p>
                  </div>

                  <div className="p-4">
                    <p className="text-xs text-[#5F5D57]">Est. Net Profit</p>
                    <p
                      className={`font-mono text-lg font-bold tabular-nums mt-0.5 ${
                        metrics.netProfit >= 0 ? 'text-[#146C43]' : 'text-[#B42318]'
                      }`}
                    >
                      {metrics.netProfit >= 0 ? '+' : '-'}${Math.abs(metrics.netProfit).toFixed(2)}
                    </p>
                    <p className="font-mono text-[11px] text-[#5F5D57] tabular-nums">
                      {metrics.roi}% ROI after {targetPlatform}
                    </p>
                  </div>

                  <div className="p-4">
                    <p className="text-xs text-[#5F5D57]">Sell-Through (STR)</p>
                    <p
                      className={`font-mono text-lg font-bold tabular-nums mt-0.5 ${
                        metrics.isStrTrap
                          ? 'text-[#B42318]'
                          : metrics.str >= 60
                          ? 'text-[#146C43]'
                          : 'text-[#9A5B13]'
                      }`}
                    >
                      {metrics.str}%
                    </p>
                    <p className="font-mono text-[11px] text-[#5F5D57] tabular-nums">
                      {scanResult.estimatedSoldCount.toLocaleString()} sold /{' '}
                      {scanResult.estimatedActiveCount.toLocaleString()} active
                    </p>
                  </div>
                </div>

                {/* Category-Adaptive Pricing Controls (Game Loose/CIB/New OR Apparel/Glass Condition + Ship) */}
                <div className="px-5 py-3.5 border-b border-[#E5E2D9] bg-white space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {hasGameTiers && scanResult.gameTiers ? (
                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#F6F5F1] border border-[#E5E2D9]">
                        {(
                          [
                            { id: 'loose' as const, label: 'Loose', price: scanResult.gameTiers.loose },
                            { id: 'cib' as const, label: 'CIB', price: scanResult.gameTiers.cib },
                            { id: 'newSealed' as const, label: 'New', price: scanResult.gameTiers.newSealed },
                          ]
                        )
                          .filter((t) => Boolean(t.price))
                          .map((tier) => (
                            <button
                              key={tier.id}
                              type="button"
                              onClick={() => setGameTierMode(tier.id)}
                              className={`min-h-[34px] px-2.5 py-1 rounded-md font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                                gameTierMode === tier.id
                                  ? 'bg-[#111111] text-[#F6F5F1]'
                                  : 'text-[#5F5D57] hover:text-[#111111]'
                              }`}
                            >
                              {tier.label} ${tier.price?.toFixed(0)}
                            </button>
                          ))}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#F6F5F1] border border-[#E5E2D9]">
                        {(['mint', 'good', 'flawed'] as const).map((tier) => (
                          <button
                            key={tier}
                            type="button"
                            onClick={() => setConditionTier(tier)}
                            className={`min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                              conditionTier === tier
                                ? 'bg-[#111111] text-[#F6F5F1]'
                                : 'text-[#5F5D57] hover:text-[#111111]'
                            }`}
                          >
                            {conditionConfig[tier].label}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-1 text-[11px] text-[#5F5D57]">
                      <span>Ship:</span>
                      {[0, 5, 9, 15].map((cost) => (
                        <button
                          key={cost}
                          type="button"
                          onClick={() => setSellerShipCost(cost)}
                          className={`min-h-[34px] px-2 py-1 rounded-md font-mono text-[11px] tabular-nums transition-colors ${
                            sellerShipCost === cost
                              ? 'bg-[#111111] text-[#F6F5F1] font-semibold'
                              : 'bg-[#F6F5F1] text-[#5F5D57] border border-[#E5E2D9] hover:text-[#111111]'
                          }`}
                        >
                          {cost === 0 ? 'Buyer' : `$${cost}`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="font-mono text-[11px] text-[#5F5D57] tabular-nums truncate">
                    Best net payout:{' '}
                    {metrics.platformPayouts.slice(0, 3).map((p, idx) => (
                      <span key={p.platform}>
                        {idx > 0 ? ' · ' : ''}
                        <strong className={idx === 0 ? 'text-[#146C43]' : 'text-[#111111]'}>
                          {p.platform} {p.net >= 0 ? '+' : '-'}${Math.abs(p.net).toFixed(0)}
                        </strong>
                      </span>
                    ))}
                  </p>
                </div>

                {/* STR Meter & STR Trap Warning Badge (<40%) */}
                <div className="px-5 py-4 bg-[#F6F5F1]/60 border-b border-[#E5E2D9] space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#5F5D57]">Liquidity Velocity</span>
                    <span
                      className={`font-mono font-semibold ${
                        metrics.isStrTrap
                          ? 'text-[#B42318]'
                          : metrics.str >= 60
                          ? 'text-[#146C43]'
                          : 'text-[#9A5B13]'
                      }`}
                    >
                      {metrics.isStrTrap
                        ? 'STR Trap (<40%)'
                        : metrics.str >= 60
                        ? 'Fast Mover'
                        : 'Steady Demand'}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#E5E2D9] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        metrics.isStrTrap
                          ? 'bg-[#B42318]'
                          : metrics.str >= 60
                          ? 'bg-[#146C43]'
                          : 'bg-[#9A5B13]'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(4, metrics.str))}%` }}
                    />
                  </div>

                  {metrics.isStrTrap && (
                    <div className="mt-2 rounded-xl bg-[#FEF0EE] border border-[#F3B9B3] px-3.5 py-2.5 flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-[#B42318] shrink-0 mt-0.5" />
                      <div className="text-xs text-[#7A1B14] leading-relaxed">
                        <strong className="font-semibold">STR Trap Warning ({metrics.str}% &lt; 40%):</strong>{' '}
                        Slow-moving inventory. High asking prices hide low sell-through—pass or sharply cap buy cost.
                      </div>
                    </div>
                  )}

                  {scanResult.verdictReasoning && (
                    <p className="text-xs text-[#5F5D57] leading-relaxed pt-0.5">
                      {scanResult.verdictReasoning}
                    </p>
                  )}
                </div>

                {/* Web-Scale Verification Strip & Marketplace Queries */}
                <div className="p-5 sm:p-6 border-b border-[#E5E2D9] space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#111111] flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-[#B84A27]" />
                      Verify Across Live Marketplaces
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeQuery);
                        showToast('Search query copied');
                      }}
                      className="text-xs font-medium text-[#5F5D57] hover:text-[#111111] flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Query
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {scanResult.searchQueries.map((q, idx) => {
                      const selected = idx === activeQueryIdx;
                      return (
                        <button
                          key={`${q}-${idx}`}
                          type="button"
                          onClick={() => void handleSelectQuery(idx)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-lg font-mono text-[11px] transition-colors text-left ${
                            selected
                              ? 'bg-[#111111] text-[#F6F5F1]'
                              : 'bg-[#F6F5F1] text-[#5F5D57] border border-[#E5E2D9] hover:text-[#111111]'
                          }`}
                        >
                          {q}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {[
                      { label: 'eBay Sold', url: activeDeepLinks.ebaySold },
                      { label: 'Poshmark Sold', url: activeDeepLinks.poshmark },
                      {
                        label: 'PriceCharting',
                        url:
                          activeDeepLinks.priceCharting ||
                          `https://www.pricecharting.com/search-products?q=${encodeURIComponent(activeQuery)}&type=prices`,
                      },
                      {
                        label: 'WorthPoint',
                        url:
                          activeDeepLinks.worthPoint ||
                          `https://www.worthpoint.com/inventory/search?query=${encodeURIComponent(activeQuery)}`,
                      },
                      { label: 'Mercari Sold', url: activeDeepLinks.mercari },
                      {
                        label: 'Visual Web Search',
                        url:
                          activeDeepLinks.googleLens ||
                          `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(activeQuery)}`,
                      },
                    ].map((mp) => (
                      <a
                        key={mp.label}
                        href={mp.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] text-xs font-semibold text-[#111111] flex items-center justify-between gap-1.5 hover:border-[#111111] hover:bg-white transition-colors whitespace-nowrap"
                      >
                        <span className="truncate">{mp.label}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#B84A27] shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>

                {/* Authenticity Red Flags */}
                <div className="p-5 sm:p-6 border-b border-[#E5E2D9] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#111111]">
                      Inspection Checkpoints &amp; Red Flags
                    </h3>
                    <span className="font-mono text-[11px] text-[#5F5D57]">
                      {noTag ? 'Tagless Inspection' : scanResult.category}
                    </span>
                  </div>
                  <ul className="space-y-2 text-xs sm:text-sm text-[#33322E] leading-relaxed">
                    {metrics.effectiveRedFlags.map((flag, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="font-mono text-[11px] font-semibold text-[#B84A27] mt-0.5 shrink-0">
                          0{idx + 1}.
                        </span>
                        <span>{flag}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Mandatory Needs Human Verification Disclaimer */}
                <div className="px-5 py-3.5 bg-[#EFECE5] border-b border-[#E5E2D9] flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-[#5F5D57] shrink-0 mt-0.5" />
                  <p className="text-xs text-[#3D3B36] leading-relaxed">
                    <strong className="font-semibold text-[#111111]">Needs human verification:</strong>{' '}
                    {scanResult.disclaimer.replace(/^Needs human verification\s*[—:-]?\s*/i, '')}
                  </p>
                </div>

                {/* Action Bar */}
                <div className="p-4 sm:px-6 grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={handleSaveToVault}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#111111] text-[#F6F5F1] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#2A2A2A] transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    Save to Vault
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyDraft}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] text-[#111111] text-xs font-semibold flex items-center justify-center gap-1.5 hover:border-[#111111] transition-colors whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('comps')}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] text-[#B84A27] text-xs font-semibold flex items-center justify-center gap-1.5 hover:border-[#B84A27] transition-colors whitespace-nowrap"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    All Matches
                  </button>
                </div>
              </article>

              {/* StockX-Style Interactive SVG Price Chart */}
              <PriceHistoryChart
                comps={scanResult.soldComps}
                medianPrice={metrics.compMedian}
                fmvLow={metrics.fmvLow}
                fmvHigh={metrics.fmvHigh}
                stripOutliers={stripOutliers}
              />
            </div>
          </div>
        )}

        {activeTab === 'comps' && (
          <SoldCompsGrid
            title={scanResult.title}
            comps={scanResult.soldComps}
            medianPrice={metrics.compMedian}
            mpFilter={mpFilter}
            onMpFilterChange={setMpFilter}
            stripOutliers={stripOutliers}
            onToggleOutliers={() => {
              setStripOutliers((prev) => !prev);
              showToast(!stripOutliers ? 'Damaged outliers stripped' : 'All comps included');
            }}
            searchQueries={scanResult.searchQueries}
            activeQueryIdx={activeQueryIdx}
            onSelectQueryIdx={(idx) => void handleSelectQuery(idx)}
            deepLinks={activeDeepLinks}
            isLiveVision={
              scanResult.source === 'cloud-vision-hybrid' ||
              scanResult.source === 'photo-to-photo-visual' ||
              scanResult.source === 'on-device-lens-web'
            }
          />
        )}

        {activeTab === 'vault' && (
          <VaultTracker
            items={vault}
            defaultStore={defaultStore}
            onDefaultStoreChange={setDefaultStore}
            tripGasCost={tripGasCost}
            onTripGasCostChange={setTripGasCost}
            onUpdateItem={(uid, patch) => {
              setVault((prev) => prev.map((it) => (it.uid === uid ? { ...it, ...patch } : it)));
            }}
            onDeleteItem={(uid) => {
              setVault((prev) => prev.filter((it) => it.uid !== uid));
              showToast('Removed from Vault');
            }}
            onClearAll={() => {
              setVault([]);
              showToast('Vault cleared');
            }}
            onExportCsv={handleExportCsv}
          />
        )}
      </main>

      {/* Quiet Editorial Footer (Desktop) */}
      <footer className="hidden md:block border-t border-[#E5E2D9] py-6">
        <div className="max-w-6xl mx-auto px-6 flex items-center justify-between text-xs text-[#5F5D57]">
          <span>chez.games · Chez Thrift Scanner (Photo-to-Photo Visual Match &amp; Multi-Category Comps)</span>
          <div className="flex items-center gap-5">
            <a href="/studio.html" className="hover:text-[#111111] transition-colors">
              Chez Games Studio
            </a>
            <a href="/bots/" className="hover:text-[#111111] transition-colors">
              High Desert Permits
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#F6F5F1]/95 backdrop-blur-md border-t border-[#E5E2D9] safe-bottom"
      >
        <div className="grid grid-cols-3 h-14">
          {(
            [
              { id: 'scan', label: 'Scan', Icon: ScanLine },
              { id: 'comps', label: 'Matches', Icon: BarChart3 },
              { id: 'vault', label: `Vault (${vault.length})`, Icon: Archive },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors ${
                  active ? 'text-[#111111] font-semibold' : 'text-[#5F5D57]'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-[#B84A27]' : ''}`} />
                <span className="text-[11px] leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Fullscreen Rapid Aisle & Same-Item Multi-Angle Camera Modal */}
      <RapidCameraModal
        open={rapidModeOpen}
        initialStyle={rapidInitialStyle}
        shots={rapidShots}
        categoryHint={categoryHint}
        onCategoryHintChange={setCategoryHint}
        rackPrice={rackPrice}
        onRackPriceChange={setRackPrice}
        onSnapShot={handleRapidSnapShot}
        onSelectShotFull={handleOpenRapidShotFull}
        onSaveShotToVault={handleSaveRapidShotToVault}
        onSaveAllBuys={handleSaveAllRapidBuys}
        onDeleteShot={(id) => {
          setRapidShots((prev) => prev.filter((s) => s.id !== id));
        }}
        onClose={() => setRapidModeOpen(false)}
      />

      {/* Standalone PWA Install Modal */}
      <InstallSheet
        open={showInstallSheet}
        onClose={() => setShowInstallSheet(false)}
        isInstallable={isInstallable}
        isIOS={isIOS}
        onInstall={install}
      />

      {/* Ephemeral Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#111111] text-[#F6F5F1] text-xs font-medium shadow-lg whitespace-nowrap"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
