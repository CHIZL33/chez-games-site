import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  ScanLine,
  Search,
  ShieldAlert,
  Tag,
  WifiOff,
  X,
} from 'lucide-react';
import { LensCamera } from './components/LensCamera';
import { PriceHistoryChart } from './components/PriceHistoryChart';
import { SoldCompsGrid } from './components/SoldCompsGrid';
import { VaultTracker } from './components/VaultTracker';
import { InstallSheet } from './components/InstallSheet';
import { buildMarketplaceDeepLinks, SAMPLE_PRESETS } from './data/samplePresets';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  PLATFORM_FEES,
  PhotoSlots,
  PlatformName,
  ScanEngineMode,
  ScanResult,
  VaultItem,
  VERIFICATION_DISCLAIMER,
  VerdictType,
} from './types';
import { compressImageFile } from './utils/imageCompress';
import { fetchLiveWebComps, runOnDeviceLensScan } from './utils/freeLocalScanner';

type ActiveTab = 'scan' | 'comps' | 'vault';

const VAULT_STORAGE_KEY = 'chez_thrift_scanner_vault_v3';
const GAS_STORAGE_KEY = 'chez_thrift_scanner_trip_gas_v3';
const STORE_STORAGE_KEY = 'chez_thrift_scanner_default_store_v3';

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

function calcMedian(nums: number[]): number {
  if (!nums.length) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export default function App() {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [activeTab, setActiveTab] = useState<ActiveTab>('scan');
  const [scanResult, setScanResult] = useState<ScanResult>(SAMPLE_PRESETS[0]);
  const [photos, setPhotos] = useState<PhotoSlots>({ front: null, tag: null, detail: null });
  const [noTag, setNoTag] = useState(false);
  const [rackPrice, setRackPrice] = useState<number>(SAMPLE_PRESETS[0].defaultRack ?? 18);
  const [targetPlatform, setTargetPlatform] = useState<PlatformName>('eBay');
  const [queryHint, setQueryHint] = useState('');
  const [activeQueryIdx, setActiveQueryIdx] = useState(0);

  const [mpFilter, setMpFilter] = useState<'All' | PlatformName>('All');
  const [stripOutliers, setStripOutliers] = useState(true);
  const [engineMode, setEngineMode] = useState<ScanEngineMode>('free-local');

  const [isScanning, setIsScanning] = useState(false);
  const [scanStatusText, setScanStatusText] = useState('Scanning item…');
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showInstallSheet, setShowInstallSheet] = useState(false);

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

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2400);
  };

  // Live recalculated financial metrics & STR Trap detection
  const metrics = useMemo(() => {
    const cleanComps = stripOutliers
      ? scanResult.soldComps.filter((c) => !c.outlier)
      : scanResult.soldComps;
    const prices = cleanComps.map((c) => c.price);
    const compMedian = prices.length ? calcMedian(prices) : scanResult.fmvMedian;
    const fmvLow = prices.length ? Math.min(...prices) : scanResult.fmvLow;
    const fmvHigh = prices.length ? Math.max(...prices) : scanResult.fmvHigh;

    const str = scanResult.estimatedStr;
    const isStrTrap = str < 40;
    const feeRate = PLATFORM_FEES[targetPlatform] ?? 0.1325;
    const estFee = compMedian * feeRate;
    const netProfit = compMedian - estFee - rackPrice;
    const roi = rackPrice > 0 ? Math.round((netProfit / rackPrice) * 100) : 0;
    const maxToPay = Math.max(0, (compMedian * (1 - feeRate)) / 2.5);

    let liveVerdict: VerdictType = scanResult.verdict;
    if (scanResult.source !== 'gemini-vision' || rackPrice !== (scanResult.defaultRack ?? rackPrice)) {
      if (rackPrice > maxToPay * 1.45 || isStrTrap || netProfit <= 5) {
        liveVerdict = 'PASS';
      } else if (rackPrice > maxToPay || str < 52 || noTag) {
        liveVerdict = 'MAYBE';
      } else {
        liveVerdict = 'BUY';
      }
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
    };
  }, [scanResult, stripOutliers, targetPlatform, rackPrice, noTag]);

  const activeQuery =
    scanResult.searchQueries[activeQueryIdx] || scanResult.searchQueries[0] || scanResult.title;

  const activeDeepLinks = useMemo(() => {
    if (activeQueryIdx === 0 && scanResult.deepLinks) return scanResult.deepLinks;
    return buildMarketplaceDeepLinks(activeQuery);
  }, [activeQuery, activeQueryIdx, scanResult.deepLinks]);

  const uploadedCount = [photos.front, noTag ? null : photos.tag, photos.detail].filter(Boolean).length;
  const maxSlots = noTag ? 2 : 3;

  const activateSampleFallback = (reason: string) => {
    const q = queryHint.toLowerCase();
    const matched =
      SAMPLE_PRESETS.find(
        (p) =>
          q &&
          (p.title.toLowerCase().includes(q) ||
            p.brand.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q))
      ) || (noTag ? SAMPLE_PRESETS[SAMPLE_PRESETS.length - 1] : scanResult);

    setScanResult({
      ...matched,
      source: 'offline-fallback',
      noTag,
      disclaimer: VERIFICATION_DISCLAIMER,
    });
    setActiveQueryIdx(0);
    setFallbackNotice(reason);
    showToast('Using built-in sample dataset');
  };

  // Core Scan Runner (supports explicit photo override for instant auto-scan right after snap!)
  const executeScan = async (overridePhotos?: PhotoSlots, overrideQuery?: string) => {
    const activePhotos = overridePhotos ?? photos;
    const activeHint = (overrideQuery ?? queryHint).trim();
    const hasPhotos = Boolean(activePhotos.front || (!noTag && activePhotos.tag) || activePhotos.detail);
    const hasUserInput = hasPhotos || activeHint.length > 0;

    setIsScanning(true);
    setFallbackNotice(null);

    const runLocalLens = async (notice?: string) => {
      try {
        const result = await runOnDeviceLensScan({
          photos: {
            front: activePhotos.front,
            tag: noTag ? null : activePhotos.tag,
            detail: activePhotos.detail,
          },
          noTag,
          rackPrice,
          queryHint: activeHint,
          platform: targetPlatform,
          onProgress: (msg) => setScanStatusText(msg),
        });
        setScanResult(result);
        setActiveQueryIdx(0);
        setFallbackNotice(notice || null);
        showToast(
          result.source === 'on-device-lens-web'
            ? `Matched live web comps (${result.soldComps.length} sales)`
            : 'On-device visual scan complete'
        );
        verdictRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch {
        activateSampleFallback(notice || 'Switched to built-in sample dataset.');
      } finally {
        setIsScanning(false);
      }
    };

    // 1. On-Device Visual Lens (CLIP + MobileNet + Live Web Sold Comps — $0, no API key!)
    if (engineMode === 'free-local' || !isOnline) {
      if (!isOnline && !hasUserInput) {
        setIsScanning(false);
        activateSampleFallback('Offline detected — showing built-in sample dataset.');
        return;
      }
      await runLocalLens(!isOnline ? 'Offline — ran on-device visual AI without live web lookup.' : undefined);
      return;
    }

    // 2. Server-Side Gemini Vision + Live Google Search Grounding (auto-falls back to On-Device Lens + Live Web!)
    setScanStatusText('Identifying via Gemini Vision + Google Search…');
    try {
      const res = await fetch('/api/comps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photos: {
            front: activePhotos.front,
            tag: noTag ? null : activePhotos.tag,
            detail: activePhotos.detail,
          },
          noTag,
          rackPrice,
          query: activeHint || (!hasPhotos ? scanResult.searchQueries[0] : ''),
          platform: targetPlatform,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Vision route returned HTTP ${res.status}`);
      }

      const nextScan: ScanResult = {
        id: `vision-${Date.now()}`,
        source: 'gemini-vision',
        brand: data.brand,
        title: data.title,
        modelEra: data.modelEra,
        material: data.material,
        category: data.category,
        noTag: Boolean(data.noTag),
        authenticityRedFlags: data.authenticityRedFlags || [],
        searchQueries: data.searchQueries || [data.title],
        fmvLow: Number(data.fmvLow) || 15,
        fmvMedian: Number(data.fmvMedian) || 35,
        fmvHigh: Number(data.fmvHigh) || 55,
        estimatedStr: Number(data.estimatedStr) || 45,
        estimatedSoldCount: Number(data.estimatedSoldCount) || 15,
        estimatedActiveCount: Number(data.estimatedActiveCount) || 20,
        verdict: data.verdict || 'MAYBE',
        verdictReasoning: data.verdictReasoning || '',
        resaleScore: Number(data.resaleScore) || 60,
        soldComps: Array.isArray(data.soldComps) ? data.soldComps : [],
        deepLinks: data.deepLinks || buildMarketplaceDeepLinks(data.searchQueries?.[0] || data.title),
        webSources: Array.isArray(data.webSources) ? data.webSources : [],
        disclaimer: data.disclaimer || VERIFICATION_DISCLAIMER,
        defaultRack: rackPrice,
      };

      setScanResult(nextScan);
      setActiveQueryIdx(0);
      showToast('Gemini Vision + Google Search complete');
      setIsScanning(false);
      verdictRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Server route unavailable';
      await runLocalLens(
        `Switched to On-Device Lens + Live Web Comps (${msg}).`
      );
    }
  };

  // Instant Scan-and-See when capturing from Live Camera or uploading Front photo
  const handleLiveCameraSnap = (dataUrl: string) => {
    const nextPhotos: PhotoSlots = { ...photos, front: dataUrl };
    setPhotos(nextPhotos);
    void executeScan(nextPhotos);
  };

  const handlePhotoUpload = async (slot: keyof PhotoSlots, file?: File) => {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      const nextPhotos: PhotoSlots = { ...photos, [slot]: compressed };
      setPhotos(nextPhotos);
      if (slot === 'front') {
        showToast('Photo captured — scanning now');
        void executeScan(nextPhotos);
      } else {
        showToast(`${slot === 'tag' ? 'Tag' : 'Hardware'} photo added — tap Rescan to refine`);
      }
    } catch {
      showToast('Could not read photo');
    }
  };

  const clearPhotoSlot = (slot: keyof PhotoSlots) => {
    setPhotos((prev) => ({ ...prev, [slot]: null }));
  };

  // Refresh live web comps when user taps one of the 3 search queries!
  const handleSelectQuery = async (idx: number) => {
    setActiveQueryIdx(idx);
    const q = scanResult.searchQueries[idx];
    if (!q || !isOnline) return;
    setScanStatusText(`Checking live sold comps for "${q}"…`);
    const live = await fetchLiveWebComps(q);
    if (live?.found && live.comps?.length) {
      setScanResult((prev) => ({
        ...prev,
        source: prev.source === 'gemini-vision' ? 'gemini-vision' : 'on-device-lens-web',
        fmvLow: live.fmvLow ?? prev.fmvLow,
        fmvMedian: live.fmvMedian ?? prev.fmvMedian,
        fmvHigh: live.fmvHigh ?? prev.fmvHigh,
        estimatedStr: live.estimatedStr ?? prev.estimatedStr,
        estimatedSoldCount: live.soldCount ?? prev.estimatedSoldCount,
        estimatedActiveCount: live.activeCount ?? prev.estimatedActiveCount,
        soldComps: live.comps!,
        webSources: live.webSources || prev.webSources,
      }));
      showToast(`Updated live comps (${live.comps.length} sold)`);
    }
  };

  const handleSelectPreset = (preset: ScanResult) => {
    setScanResult(preset);
    setNoTag(preset.noTag);
    setRackPrice(preset.defaultRack ?? 15);
    setActiveQueryIdx(0);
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
      `Brand: ${scanResult.brand} | Model/Era: ${scanResult.modelEra}`,
      `Material: ${scanResult.material}`,
      `Suggested List Price: $${listPrice} (Est. Median Sold: $${metrics.compMedian.toFixed(2)})`,
      `Search Keywords: ${scanResult.searchQueries.join(' · ')}`,
      `Condition: Pre-owned. Inspect measurements & close-up photos prior to purchase.`,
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
    scanResult.source === 'gemini-vision'
      ? 'Gemini Vision + Google Search'
      : scanResult.source === 'on-device-lens-web'
      ? 'On-Device CLIP Lens + Live Web'
      : scanResult.source === 'free-local-ocr'
      ? 'On-Device Visual Lens'
      : scanResult.source === 'offline-fallback'
      ? 'Offline Sample'
      : 'Sample Preset';

  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#111111] flex flex-col">
      {/* 3-Zone Editorial Top Bar */}
      <header className="sticky top-0 z-30 bg-[#F6F5F1]/92 backdrop-blur-md border-b border-[#E5E2D9] safe-top">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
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
                { id: 'comps', label: 'Comps' },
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
            <span>Offline Mode — On-device visual recognition &amp; Vault remain available.</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12">
        {activeTab === 'scan' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Live Lens Camera, Auto-Scan Intake & Pricing */}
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

              {/* Live Lens Viewfinder Card */}
              <section className="bg-white border border-[#E5E2D9] rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-serif text-2xl text-[#111111] leading-none">
                      Visual Lens
                    </h2>
                    <p className="text-xs text-[#5F5D57] mt-1">
                      Snap or upload any item — auto-detects &amp; pulls live sold comps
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

                {/* Engine Mode Toggle */}
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F6F5F1] border border-[#E5E2D9]">
                  <button
                    type="button"
                    onClick={() => setEngineMode('free-local')}
                    className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap px-2 ${
                      engineMode === 'free-local'
                        ? 'bg-white text-[#111111] shadow-xs font-semibold'
                        : 'text-[#5F5D57] hover:text-[#111111]'
                    }`}
                  >
                    On-Device Lens + Web ($0)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEngineMode('auto')}
                    className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap px-2 ${
                      engineMode === 'auto'
                        ? 'bg-white text-[#111111] shadow-xs font-semibold'
                        : 'text-[#5F5D57] hover:text-[#111111]'
                    }`}
                  >
                    Gemini Vision + Search
                  </button>
                </div>

                {/* Live Camera / Photo Viewfinder */}
                <LensCamera
                  capturedImage={photos.front}
                  isScanning={isScanning}
                  scanStatusText={scanStatusText}
                  onCaptureDataUrl={handleLiveCameraSnap}
                  onUploadClick={() => frontInputRef.current?.click()}
                  onClearImage={() => clearPhotoSlot('front')}
                />

                {/* 3-Slot Refinement Matrix (Front + Optional Tag + Hardware) */}
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: 'front' as const, num: '01', label: 'Front', sub: 'Auto-scans', ref: frontInputRef, disabled: false },
                      { key: 'tag' as const, num: '02', label: 'Brand / Tag', sub: noTag ? 'Skipped' : 'RN# / OCR', ref: tagInputRef, disabled: noTag },
                      { key: 'detail' as const, num: '03', label: 'Hardware', sub: 'Zip / Flaw', ref: detailInputRef, disabled: false },
                    ]
                  ).map((slot) => {
                    const img = photos[slot.key];
                    return (
                      <div key={slot.key} className="relative">
                        <button
                          type="button"
                          disabled={slot.disabled}
                          onClick={() => slot.ref.current?.click()}
                          className={`w-full min-h-[74px] rounded-xl border p-2.5 text-left flex flex-col justify-between relative overflow-hidden transition-colors ${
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

                {/* Quick Live Web Search / Item Refinement Input */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void executeScan();
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label
                      htmlFor="item-query-hint"
                      className="block text-xs font-medium text-[#5F5D57] mb-1.5"
                    >
                      Quick Live Comps Search or Tag / RN# Hint
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="item-query-hint"
                        type="text"
                        value={queryHint}
                        onChange={(e) => setQueryHint(e.target.value)}
                        placeholder="e.g., Carhartt J97, Nike Dunk, RN 51884"
                        className="flex-1 min-h-[44px] rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] px-3.5 py-2 text-sm text-[#111111] placeholder:text-[#8E8B82]"
                      />
                      <button
                        type="submit"
                        disabled={isScanning}
                        aria-label="Search live web comps"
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
                        {(Object.keys(PLATFORM_FEES) as PlatformName[]).map((p) => (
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
                        {uploadedCount > 0 ? 'Rescan Photos & Pull Live Comps' : 'Check Live Web Sold Comps'}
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

              {/* Instant Sample Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#5F5D57]">
                  <span className="font-medium">Offline Sample Presets</span>
                  <span className="font-mono text-[11px]">Demo items ({uploadedCount}/{maxSlots} shots)</span>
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

            {/* RIGHT COLUMN: Instant Verdict Dossier, Live Web Sources, Price Chart & Red Flags */}
            <div ref={verdictRef} className="lg:col-span-7 space-y-5">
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
                    <p className="font-mono text-[11px] text-[#5F5D57] mt-1">
                      Material: {scanResult.material}
                    </p>
                    {scanResult.visualDetections && scanResult.visualDetections.length > 0 && (
                      <p className="font-mono text-[11px] text-[#111111] mt-1.5">
                        Visual matches: {scanResult.visualDetections.join(' · ')}
                      </p>
                    )}
                    {scanResult.ocrExcerpt && (
                      <p className="font-mono text-[11px] text-[#5F5D57] mt-1 truncate">
                        Tag text read: {scanResult.ocrExcerpt}
                      </p>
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

                {/* 4-Column Tabular Telemetry */}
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
                      {scanResult.estimatedSoldCount} sold / {scanResult.estimatedActiveCount} active
                    </p>
                  </div>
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

                {/* Live Web Matches Found (Real Clickable Sold Listings / Grounded Citations) */}
                {scanResult.webSources && scanResult.webSources.length > 0 && (
                  <div className="p-5 sm:p-6 border-b border-[#E5E2D9] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#111111] flex items-center gap-1.5">
                        <Globe className="w-4 h-4 text-[#B84A27]" />
                        Live Web Comps Found
                      </h3>
                      <span className="font-mono text-[11px] text-[#5F5D57]">
                        {scanResult.webSources.length} verified link{scanResult.webSources.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <ul className="divide-y divide-[#E5E2D9]">
                      {scanResult.webSources.map((src, idx) => (
                        <li key={`${src.url}-${idx}`} className="py-2 first:pt-0 last:pb-0">
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-center justify-between gap-3 text-xs sm:text-sm text-[#111111] hover:text-[#B84A27] transition-colors"
                          >
                            <span className="truncate font-medium">{src.title}</span>
                            <ExternalLink className="w-3.5 h-3.5 text-[#5F5D57] group-hover:text-[#B84A27] shrink-0" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 3 Marketplace Queries + Verified Deep Links */}
                <div className="p-5 sm:p-6 border-b border-[#E5E2D9] space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#111111]">
                      Compare Live Across Marketplaces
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

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(
                      [
                        { label: 'eBay Sold', url: activeDeepLinks.ebaySold },
                        { label: 'Depop', url: activeDeepLinks.depop },
                        { label: 'Poshmark', url: activeDeepLinks.poshmark },
                        { label: 'Mercari', url: activeDeepLinks.mercari },
                        { label: 'Grailed', url: activeDeepLinks.grailed },
                      ] as const
                    ).map((mp) => (
                      <a
                        key={mp.label}
                        href={mp.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] text-xs font-semibold text-[#111111] flex items-center justify-between gap-1.5 hover:border-[#111111] hover:bg-white transition-colors whitespace-nowrap"
                      >
                        <span>{mp.label}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#B84A27] shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>

                {/* Authenticity Red Flags */}
                <div className="p-5 sm:p-6 border-b border-[#E5E2D9] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#111111]">
                      Authenticity Red Flags &amp; Checkpoints
                    </h3>
                    <span className="font-mono text-[11px] text-[#5F5D57]">
                      {noTag ? 'Tagless Inspection' : 'Standard Inspection'}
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
                    All Comps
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
              scanResult.source === 'gemini-vision' || scanResult.source === 'on-device-lens-web'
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
          <span>chez.games · Chez Thrift Scanner (On-Device CLIP Lens + Live Sold Comps)</span>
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
              { id: 'comps', label: 'Comps', Icon: BarChart3 },
              { id: 'vault', label: `Vault (${vault.length})`, Icon: Archive },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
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
