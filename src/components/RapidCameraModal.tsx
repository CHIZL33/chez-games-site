import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crop,
  Images,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Shirt,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { RapidShotItem, ThriftCategoryHint, VerdictType } from '../types';
import {
  attachStreamToVideo,
  openBestCameraStream,
  stopMediaStream,
} from '../utils/cameraStream';
import { compressImageFile } from '../utils/imageCompress';

type RapidCaptureStyle = 'same-item' | 'shelf-sweep';

interface PendingAngle {
  id: string;
  imageDataUrl: string;
  fullImageDataUrl: string;
}

interface RapidCameraModalProps {
  open: boolean;
  initialStyle?: RapidCaptureStyle;
  shots: RapidShotItem[];
  categoryHint: ThriftCategoryHint;
  onCategoryHintChange: (hint: ThriftCategoryHint) => void;
  rackPrice: number;
  onRackPriceChange: (price: number) => void;
  onSnapShot: (payload: {
    imageDataUrl: string;
    fullImageDataUrl: string;
    extraImages?: string[];
  }) => void;
  onSelectShotFull: (shot: RapidShotItem) => void;
  onSaveShotToVault: (shot: RapidShotItem) => void;
  onSaveAllBuys: () => void;
  onDeleteShot: (id: string) => void;
  onClose: () => void;
}

const RAPID_CATEGORIES: Array<{ id: ThriftCategoryHint; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'apparel', label: 'Apparel' },
  { id: 'shoes_bags', label: 'Shoes' },
  { id: 'games_tech', label: 'Games' },
  { id: 'glass_antiques', label: 'Glass' },
];

const QUICK_PRICES = [3, 5, 8, 12, 20];
const ANGLE_LABELS = ['Front', 'Tag / RN#', 'Back / Hem', 'Detail', 'Extra'];

function getVerdictChip(verdict?: VerdictType) {
  if (verdict === 'BUY') return 'bg-[#1E6B45] text-white';
  if (verdict === 'MAYBE') return 'bg-[#B56E12] text-white';
  return 'bg-[#B3261E] text-white';
}

export const RapidCameraModal: React.FC<RapidCameraModalProps> = ({
  open,
  initialStyle = 'same-item',
  shots,
  categoryHint,
  onCategoryHintChange,
  rackPrice,
  onRackPriceChange,
  onSnapShot,
  onSelectShotFull,
  onSaveShotToVault,
  onSaveAllBuys,
  onDeleteShot,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const multiUploadRef = useRef<HTMLInputElement>(null);
  const nativeCameraRef = useRef<HTMLInputElement>(null);
  const startSeqRef = useRef(0);

  const [captureStyle, setCaptureStyle] = useState<RapidCaptureStyle>(initialStyle);
  const [bundleAngles, setBundleAngles] = useState<PendingAngle[]>([]);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [shutterFlash, setShutterFlash] = useState(false);
  const [peekShotId, setPeekShotId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCaptureStyle(initialStyle);
    }
  }, [open, initialStyle]);

  const stopStream = () => {
    startSeqRef.current += 1;
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setCameraStarting(false);
  };

  const startStream = async (mode: 'environment' | 'user') => {
    const seq = startSeqRef.current + 1;
    startSeqRef.current = seq;
    setCameraError(null);
    setCameraReady(false);
    setCameraStarting(true);

    if (streamRef.current) {
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      // Give mobile camera hardware a brief moment to release before re-acquiring
      await new Promise((r) => window.setTimeout(r, 120));
    }

    if (startSeqRef.current !== seq) return;

    const { stream, error } = await openBestCameraStream(mode);

    if (startSeqRef.current !== seq) {
      stopMediaStream(stream);
      return;
    }

    if (!stream) {
      setCameraStarting(false);
      setCameraReady(false);
      setCameraError(error || 'Live camera unavailable — tap Phone Camera below.');
      return;
    }

    streamRef.current = stream;
    const video = videoRef.current;
    if (video) {
      const playing = await attachStreamToVideo(video, stream);
      if (startSeqRef.current !== seq) {
        stopMediaStream(stream);
        return;
      }
      if (!playing) {
        setCameraError('Tap Retry Live Camera or use Phone Camera below.');
      }
    }

    setCameraStarting(false);
    setCameraReady(true);
  };

  useEffect(() => {
    if (open) {
      void startStream(facingMode);
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
        stopStream();
      };
    } else {
      stopStream();
      setPeekShotId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const commitActiveBundle = () => {
    if (!bundleAngles.length) return;
    const primary = bundleAngles[0];
    const extras = bundleAngles.slice(1, 5).map((a) => a.imageDataUrl);
    onSnapShot({
      imageDataUrl: primary.imageDataUrl,
      fullImageDataUrl: primary.fullImageDataUrl,
      extraImages: extras.length ? extras : undefined,
    });
    // Immediately clear bundle tray so user can rapid-fire the NEXT t-shirt without leaving the camera!
    setBundleAngles([]);
  };

  const handleCloseCamera = () => {
    // Auto-submit any captured angles in the bundle before closing so nothing is lost
    if (bundleAngles.length > 0) {
      commitActiveBundle();
    }
    onClose();
  };

  const handleContinuousSnap = () => {
    const video = videoRef.current;
    if (!streamRef.current || !cameraReady) {
      // Seamless fallback to native phone camera whenever live viewfinder is unavailable
      nativeCameraRef.current?.click();
      return;
    }
    if (!video || !video.videoWidth || !video.videoHeight) {
      video?.play().catch(() => {});
      return;
    }

    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 120);

    const vw = video.videoWidth;
    const vh = video.videoHeight;

    // 1. Full frame (<= 1100px) so user can still Adjust Crop later
    const fullScale = Math.min(1, 1100 / Math.max(vw, vh));
    const fw = Math.max(64, Math.round(vw * fullScale));
    const fh = Math.max(64, Math.round(vh * fullScale));
    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = fw;
    fullCanvas.height = fh;
    const fCtx = fullCanvas.getContext('2d');
    if (!fCtx) return;
    fCtx.drawImage(video, 0, 0, fw, fh);
    const fullImageDataUrl = fullCanvas.toDataURL('image/jpeg', 0.82);

    // 2. Center auto-crop (76% reticle zone, <= 640px)
    const cropFrac = 0.76;
    const sx = Math.round((vw * (1 - cropFrac)) / 2);
    const sy = Math.round((vh * (1 - cropFrac)) / 2);
    const sw = Math.max(64, Math.round(vw * cropFrac));
    const sh = Math.max(64, Math.round(vh * cropFrac));
    const cropScale = Math.min(1, 640 / Math.max(sw, sh));
    const cw = Math.max(64, Math.round(sw * cropScale));
    const ch = Math.max(64, Math.round(sh * cropScale));

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = cw;
    cropCanvas.height = ch;
    const cCtx = cropCanvas.getContext('2d');
    if (!cCtx) return;
    cCtx.drawImage(video, sx, sy, sw, sh, 0, 0, cw, ch);
    const imageDataUrl = cropCanvas.toDataURL('image/jpeg', 0.84);

    if (captureStyle === 'same-item') {
      setBundleAngles((prev) => {
        const next: PendingAngle[] = [
          ...prev,
          {
            id: `ang-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            imageDataUrl,
            fullImageDataUrl,
          },
        ].slice(0, 5);
        return next;
      });
    } else {
      onSnapShot({ imageDataUrl, fullImageDataUrl });
    }
  };

  const handleMultiFileUpload = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const list = Array.from(files).slice(0, captureStyle === 'same-item' ? 5 : 12);
    const loaded: PendingAngle[] = [];
    for (const file of list) {
      try {
        const compressed = await compressImageFile(file);
        loaded.push({
          id: `up-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          imageDataUrl: compressed,
          fullImageDataUrl: compressed,
        });
      } catch {
        // Skip unreadable files
      }
    }
    if (!loaded.length) return;

    if (captureStyle === 'same-item') {
      setBundleAngles((prev) => [...prev, ...loaded].slice(0, 5));
    } else {
      for (const item of loaded) {
        onSnapShot({ imageDataUrl: item.imageDataUrl, fullImageDataUrl: item.fullImageDataUrl });
      }
    }
  };

  const latestDoneShot = shots.find((s) => s.status === 'done' && s.result);
  const activeCount = shots.filter((s) => s.status === 'queued' || s.status === 'scanning').length;
  const buyCount = shots.filter((s) => s.result?.verdict === 'BUY' && !s.savedToVault).length;
  const peekShot = peekShotId ? shots.find((s) => s.id === peekShotId) || null : null;

  const sameItemPrompt =
    bundleAngles.length === 0
      ? 'Shot 1 · Snap Front Graphic'
      : bundleAngles.length === 1
      ? 'Shot 2 · Flip to Neck Tag / RN# (or Match)'
      : bundleAngles.length === 2
      ? 'Shot 3 · Snap Back / Stitch / Flaw (or Match)'
      : `${bundleAngles.length} angles ready · Tap Match & Next`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rapid Aisle & Same-Item Multi-Angle Camera"
      className="fixed inset-0 z-50 bg-[#0D0D0C] text-white flex flex-col select-none"
    >
      {/* Hidden Multi-Photo Gallery Input */}
      <input
        ref={multiUploadRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleMultiFileUpload(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Hidden Native Phone Camera Input (100% reliable fallback on iOS/Android & iframes) */}
      <input
        ref={nativeCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleMultiFileUpload(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Fullscreen Live Viewfinder Area */}
      <div className="relative flex-1 overflow-hidden bg-black flex items-center justify-center">
        {/* Always mounted so videoRef is immediately ready for iOS Safari & Chrome */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          onClick={handleContinuousSnap}
          className={`w-full h-full object-cover cursor-pointer transition-opacity duration-200 ${
            cameraReady ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0'
          }`}
        />

        {!cameraReady && (
          <div className="relative z-10 px-6 text-center max-w-sm space-y-3.5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
              {cameraStarting ? (
                <Loader2 className="w-6 h-6 text-[#F6F5F1] animate-spin" />
              ) : (
                <Camera className="w-6 h-6 text-[#F6F5F1]" />
              )}
            </div>
            <p className="text-sm font-semibold text-white">
              {cameraStarting
                ? 'Starting live rear camera…'
                : cameraError || 'Live viewfinder paused'}
            </p>
            {!cameraStarting && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => nativeCameraRef.current?.click()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#B84A27] hover:bg-[#9E3C1D] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm"
                >
                  <Camera className="w-4 h-4" />
                  Open Phone Camera
                </button>
                <button
                  type="button"
                  onClick={() => void startStream(facingMode)}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Live View
                </button>
              </div>
            )}
            <p className="text-[11px] text-white/65">
              {captureStyle === 'same-item'
                ? 'Tap the shutter below to snap Front → Tag → Back of the same shirt, then hit Match & Next.'
                : 'Tap the shutter below or Batch Add to queue multiple items rapidly.'}
            </p>
          </div>
        )}

        {/* Shutter Flash Pulse */}
        {shutterFlash && (
          <div className="pointer-events-none absolute inset-0 bg-white/65 z-20 transition-opacity" />
        )}

        {/* Center Auto-Crop Target Reticle */}
        {cameraReady && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-[76%] h-[58%] max-w-[380px] max-h-[360px] relative">
              <div className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-[#F6F5F1] rounded-tl-xl drop-shadow" />
              <div className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-[#F6F5F1] rounded-tr-xl drop-shadow" />
              <div className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-[#F6F5F1] rounded-bl-xl drop-shadow" />
              <div className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-[#F6F5F1] rounded-br-xl drop-shadow" />
              <span className="absolute -bottom-7 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 backdrop-blur-xs font-mono text-[10px] text-white/95 whitespace-nowrap shadow">
                {captureStyle === 'same-item'
                  ? sameItemPrompt
                  : 'Shelf Sweep · Every tap scans a new item'}
              </span>
            </div>
          </div>
        )}

        {/* Top Bar Overlay: Mode Toggle + Flip + Done */}
        <div className="absolute top-0 inset-x-0 p-3.5 sm:p-4 safe-top bg-gradient-to-b from-black/85 via-black/45 to-transparent z-10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            {/* Same-Item Multi-Angle vs Shelf Sweep Switcher */}
            <div className="inline-flex items-center p-1 rounded-xl bg-black/70 backdrop-blur-md border border-white/15">
              <button
                type="button"
                onClick={() => setCaptureStyle('same-item')}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  captureStyle === 'same-item'
                    ? 'bg-[#B84A27] text-white shadow-xs'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                <Shirt className="w-3.5 h-3.5" />
                Same Item
              </button>
              <button
                type="button"
                onClick={() => {
                  if (bundleAngles.length > 0) commitActiveBundle();
                  setCaptureStyle('shelf-sweep');
                }}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  captureStyle === 'shelf-sweep'
                    ? 'bg-white text-[#111111] shadow-xs'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                Shelf Sweep
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {activeCount > 0 && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-black/65 font-mono text-[11px] text-white/90">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  {activeCount}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'environment' ? 'user' : 'environment';
                  setFacingMode(next);
                  void startStream(next);
                }}
                aria-label="Flip camera"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-black/65 backdrop-blur-xs border border-white/15 text-white flex items-center justify-center hover:bg-black/85"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleCloseCamera}
                className="min-h-[40px] px-3 rounded-xl bg-white text-[#111111] text-xs font-semibold flex items-center gap-1 shadow-sm hover:bg-[#F6F5F1]"
              >
                Done{shots.length > 0 ? ` (${shots.length})` : ''}
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Live Floating Result Banner for the Most Recent Background Match */}
          {latestDoneShot?.result && !peekShot && (
            <button
              type="button"
              onClick={() => setPeekShotId(latestDoneShot.id)}
              className="w-full max-w-md mx-auto flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#181715]/92 backdrop-blur-md border border-white/15 text-left shadow-lg"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={latestDoneShot.imageDataUrl}
                  alt="Latest scan"
                  className="w-9 h-9 rounded-lg object-cover border border-white/20 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${getVerdictChip(
                        latestDoneShot.result.verdict
                      )}`}
                    >
                      {latestDoneShot.result.verdict}
                    </span>
                    <span className="font-mono text-xs font-bold text-white tabular-nums">
                      ${latestDoneShot.result.fmvMedian.toFixed(0)} FMV
                    </span>
                    {latestDoneShot.result.tagIntel?.tagMaker && (
                      <span className="px-1.5 py-0.5 rounded bg-[#B84A27]/90 text-white font-mono text-[9px] font-semibold">
                        {latestDoneShot.result.tagIntel.tagMaker}
                      </span>
                    )}
                    {latestDoneShot.result.angleCount && latestDoneShot.result.angleCount > 1 && (
                      <span className="font-mono text-[10px] text-white/70">
                        · {latestDoneShot.result.angleCount} angles
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-white/90 font-medium truncate mt-0.5">
                    {latestDoneShot.result.title}
                  </p>
                </div>
              </div>
              <span className="font-mono text-[10px] text-[#F6F5F1]/75 shrink-0">View</span>
            </button>
          )}
        </div>

        {/* Inline Quick-Peek Drawer (Inspect any finished shot WITHOUT leaving camera) */}
        {peekShot && (
          <div className="absolute inset-x-3 bottom-3 z-30 max-w-lg mx-auto rounded-2xl bg-[#F6F5F1] text-[#111111] border border-[#E5E2D9] shadow-2xl overflow-hidden">
            <div className="p-3.5 flex items-start gap-3 border-b border-[#E5E2D9] bg-white">
              <img
                src={peekShot.imageDataUrl}
                alt="Selected shot"
                className="w-16 h-16 rounded-xl object-cover border border-[#E5E2D9] shrink-0"
              />
              <div className="min-w-0 flex-1">
                {peekShot.status === 'done' && peekShot.result ? (
                  <>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold ${getVerdictChip(
                          peekShot.result.verdict
                        )}`}
                      >
                        {peekShot.result.verdict}
                      </span>
                      <span className="font-mono text-sm font-bold text-[#111111] tabular-nums">
                        ${peekShot.result.fmvMedian.toFixed(0)} FMV
                      </span>
                      <span className="font-mono text-[11px] text-[#5F5D57] tabular-nums">
                        STR {peekShot.result.estimatedStr}%
                      </span>
                      {peekShot.result.angleCount && peekShot.result.angleCount > 1 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#F6F5F1] border border-[#E5E2D9] font-mono text-[10px] text-[#111111]">
                          {peekShot.result.angleCount} angles
                        </span>
                      )}
                    </div>
                    <h4 className="font-serif text-lg text-[#111111] leading-snug line-clamp-2 mt-1">
                      {peekShot.result.title}
                    </h4>
                    {peekShot.result.tagIntel?.eraEstimate && (
                      <p className="font-mono text-[11px] text-[#B84A27] font-semibold mt-0.5">
                        {peekShot.result.tagIntel.tagMaker ? `${peekShot.result.tagIntel.tagMaker} · ` : ''}
                        {peekShot.result.tagIntel.eraEstimate}
                        {peekShot.result.tagIntel.rnBrand ? ` · RN# ${peekShot.result.tagIntel.rnBrand}` : ''}
                      </p>
                    )}
                  </>
                ) : peekShot.status === 'error' ? (
                  <p className="text-xs text-[#B42318] font-medium mt-1">
                    {peekShot.error || 'Could not match this shot — try cropping tighter.'}
                  </p>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-[#5F5D57] mt-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#B84A27]" />
                    <span>
                      Fusing {(peekShot.extraImages?.length || 0) + 1}{' '}
                      {(peekShot.extraImages?.length || 0) > 0 ? 'angles & tag OCR…' : 'photo…'}
                    </span>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPeekShotId(null)}
                aria-label="Close preview"
                className="min-h-[36px] min-w-[36px] rounded-lg bg-[#F6F5F1] text-[#5F5D57] flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {peekShot.result?.visualCandidates && peekShot.result.visualCandidates.length > 0 && (
              <div className="px-3.5 py-2.5 bg-[#F6F5F1] flex gap-2 overflow-x-auto no-scrollbar">
                {peekShot.result.visualCandidates.slice(0, 4).map((cand) => (
                  <div
                    key={cand.id}
                    className="w-24 shrink-0 rounded-lg bg-white border border-[#E5E2D9] overflow-hidden"
                  >
                    {cand.imageUrl && (
                      <img
                        src={cand.imageUrl}
                        alt={cand.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-16 object-cover"
                      />
                    )}
                    <div className="p-1.5 font-mono text-[10px] flex items-center justify-between">
                      <span className="font-bold text-[#111111]">${cand.price.toFixed(0)}</span>
                      <span className="text-[#146C43] font-semibold">{cand.visualSimilarity}%</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="p-3 bg-white border-t border-[#E5E2D9] flex items-center gap-2">
              {peekShot.status === 'done' && peekShot.result && (
                <button
                  type="button"
                  disabled={peekShot.savedToVault}
                  onClick={() => onSaveShotToVault(peekShot)}
                  className={`flex-1 min-h-[42px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    peekShot.savedToVault
                      ? 'bg-[#ECF7F1] text-[#146C43] border border-[#B7E1CA]'
                      : 'bg-[#111111] text-[#F6F5F1]'
                  }`}
                >
                  {peekShot.savedToVault ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Saved
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      Save to Vault
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onSelectShotFull(peekShot);
                  handleCloseCamera();
                }}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] text-[#111111] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Crop className="w-3.5 h-3.5 text-[#B84A27]" />
                Full Comps / Crop
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteShot(peekShot.id);
                  setPeekShotId(null);
                }}
                aria-label="Delete shot"
                className="min-h-[42px] min-w-[42px] rounded-xl bg-[#FEF0EE] text-[#B42318] flex items-center justify-center"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Dock: Same-Item Bundle Tray + Quick Controls + Filmstrip + Big Shutter */}
      <div className="bg-[#121110] border-t border-white/10 px-3.5 pt-2.5 pb-4 safe-bottom space-y-2.5">
        {/* ACTIVE SAME-ITEM BUNDLE TRAY (When snapping Front -> Tag -> Back on the same item!) */}
        {captureStyle === 'same-item' && bundleAngles.length > 0 && (
          <div className="rounded-xl bg-white/8 border border-white/15 p-2 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {bundleAngles.map((ang, idx) => (
                <div key={ang.id} className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-white/30">
                  <img src={ang.imageDataUrl} alt={`Angle ${idx + 1}`} className="w-full h-full object-cover" />
                  <span className="absolute bottom-0 inset-x-0 bg-black/75 text-white font-mono text-[8px] text-center py-0.5 truncate px-0.5">
                    {ANGLE_LABELS[idx] || `#${idx + 1}`}
                  </span>
                  <button
                    type="button"
                    aria-label="Remove angle"
                    onClick={() => setBundleAngles((prev) => prev.filter((a) => a.id !== ang.id))}
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 text-white flex items-center justify-center"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={commitActiveBundle}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#B84A27] hover:bg-[#9E3C1D] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 shadow-sm active:scale-95 transition-transform whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Match &amp; Next ({bundleAngles.length})
            </button>
          </div>
        )}

        {/* Quick Category & Rack Tag Strip */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 shrink-0">
            {RAPID_CATEGORIES.map((c) => {
              const active = categoryHint === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onCategoryHintChange(c.id)}
                  className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-white text-[#111111] font-semibold'
                      : 'bg-white/10 text-white/75 hover:text-white'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0 pl-2 border-l border-white/15">
            <span className="font-mono text-[10px] text-white/55">Rack:</span>
            {QUICK_PRICES.map((p) => {
              const active = Math.round(rackPrice) === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => onRackPriceChange(p)}
                  className={`min-h-[30px] px-2 rounded-md font-mono text-[11px] tabular-nums transition-colors ${
                    active
                      ? 'bg-[#B84A27] text-white font-bold'
                      : 'bg-white/10 text-white/75 hover:text-white'
                  }`}
                >
                  ${p}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Background Matched Items Filmstrip */}
        {shots.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {shots.map((shot) => {
              const selected = peekShotId === shot.id;
              const angleTotal = 1 + (shot.extraImages?.length || 0);
              return (
                <button
                  key={shot.id}
                  type="button"
                  onClick={() => setPeekShotId(selected ? null : shot.id)}
                  className={`relative w-14 h-14 rounded-xl overflow-hidden shrink-0 border-2 transition-transform active:scale-95 ${
                    selected
                      ? 'border-[#B84A27] scale-[1.03]'
                      : shot.result?.verdict === 'BUY'
                      ? 'border-[#1E6B45]'
                      : 'border-white/25'
                  }`}
                >
                  <img
                    src={shot.imageDataUrl}
                    alt="Rapid shot thumbnail"
                    className="w-full h-full object-cover"
                  />

                  {angleTotal > 1 && (
                    <span className="absolute top-1 right-1 px-1 rounded bg-black/80 text-white font-mono text-[8px] font-bold">
                      ×{angleTotal}
                    </span>
                  )}

                  {shot.status === 'queued' || shot.status === 'scanning' ? (
                    <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-0.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                    </div>
                  ) : shot.status === 'done' && shot.result ? (
                    <>
                      <span
                        className={`absolute top-1 left-1 px-1 py-0.5 rounded font-mono text-[8px] font-bold leading-none ${getVerdictChip(
                          shot.result.verdict
                        )}`}
                      >
                        {shot.result.verdict}
                      </span>
                      <span className="absolute bottom-0 inset-x-0 bg-black/80 text-white font-mono text-[10px] font-bold py-0.5 text-center tabular-nums">
                        ${shot.result.fmvMedian.toFixed(0)}
                      </span>
                    </>
                  ) : (
                    <span className="absolute inset-x-0 bottom-0 bg-[#B3261E]/90 text-white font-mono text-[9px] py-0.5 text-center">
                      Retry
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Primary Shutter Bar */}
        <div className="flex items-center justify-between gap-4 max-w-md mx-auto pt-0.5">
          {/* Batch Gallery Upload */}
          <button
            type="button"
            onClick={() => multiUploadRef.current?.click()}
            className="min-h-[48px] px-3 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-medium flex flex-col items-center justify-center gap-0.5 hover:bg-white/15 min-w-[82px]"
          >
            <Images className="w-4 h-4" />
            <span className="text-[10px] whitespace-nowrap">
              {captureStyle === 'same-item' ? 'Add Angles' : 'Batch Add'}
            </span>
          </button>

          {/* Big Tactile Continuous Shutter Button (always active: live snap OR native phone camera) */}
          <button
            type="button"
            disabled={cameraStarting}
            onClick={handleContinuousSnap}
            aria-label={
              captureStyle === 'same-item'
                ? 'Snap another angle of this item'
                : 'Snap item and keep scanning'
            }
            className="w-[72px] h-[72px] rounded-full border-[4px] border-white p-1.5 flex items-center justify-center active:scale-90 disabled:opacity-40 transition-transform shadow-lg relative"
          >
            <span className="w-full h-full rounded-full bg-[#F6F5F1] flex items-center justify-center">
              <span className="w-3.5 h-3.5 rounded-full bg-[#B84A27]" />
            </span>
            {captureStyle === 'same-item' && bundleAngles.length > 0 && (
              <span className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-[#B84A27] text-white font-mono text-[11px] font-bold flex items-center justify-center border-2 border-[#121110]">
                {bundleAngles.length}
              </span>
            )}
          </button>

          {/* Save All BUYs OR Review Queue */}
          {buyCount > 0 ? (
            <button
              type="button"
              onClick={onSaveAllBuys}
              className="min-h-[48px] px-3 rounded-xl bg-[#1E6B45] text-white text-xs font-semibold flex flex-col items-center justify-center gap-0.5 min-w-[82px] shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span className="text-[10px] whitespace-nowrap">Save {buyCount} BUY</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCloseCamera}
              className="min-h-[48px] px-3 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-medium flex flex-col items-center justify-center gap-0.5 hover:bg-white/15 min-w-[82px]"
            >
              <Layers className="w-4 h-4" />
              <span className="text-[10px] whitespace-nowrap">
                Review ({shots.length})
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
