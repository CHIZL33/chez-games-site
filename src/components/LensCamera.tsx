import React, { useEffect, useRef, useState } from 'react';
import { Barcode, Camera, Loader2, RefreshCw, Upload, X, Zap } from 'lucide-react';
import {
  attachStreamToVideo,
  openBestCameraStream,
  stopMediaStream,
} from '../utils/cameraStream';
import { compressImageFile } from '../utils/imageCompress';

interface LensCameraProps {
  capturedImage: string | null;
  isScanning: boolean;
  scanStatusText: string;
  onCaptureDataUrl: (dataUrl: string) => void;
  onBarcodeDetected?: (code: string) => void;
  onUploadClick: () => void;
  onOpenRapidMode?: () => void;
  onClearImage: () => void;
}

interface NativeBarcodeDetector {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

export const LensCamera: React.FC<LensCameraProps> = ({
  capturedImage,
  isScanning,
  scanStatusText,
  onCaptureDataUrl,
  onBarcodeDetected,
  onUploadClick,
  onOpenRapidMode,
  onClearImage,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraRef = useRef<HTMLInputElement>(null);
  const barcodeTimerRef = useRef<number | null>(null);
  const startSeqRef = useRef(0);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [barcodeSupported, setBarcodeSupported] = useState(false);
  const [barcodeListening, setBarcodeListening] = useState(false);

  useEffect(() => {
    setBarcodeSupported(typeof window !== 'undefined' && 'BarcodeDetector' in window);
  }, []);

  const stopBarcodeLoop = () => {
    if (barcodeTimerRef.current) {
      window.clearInterval(barcodeTimerRef.current);
      barcodeTimerRef.current = null;
    }
    setBarcodeListening(false);
  };

  const stopCamera = () => {
    startSeqRef.current += 1;
    stopBarcodeLoop();
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStarting(false);
  };

  useEffect(() => {
    return () => {
      if (barcodeTimerRef.current) window.clearInterval(barcodeTimerRef.current);
      stopMediaStream(streamRef.current);
    };
  }, []);

  const startBarcodeLoop = () => {
    if (!onBarcodeDetected || typeof window === 'undefined' || !('BarcodeDetector' in window)) {
      return;
    }
    stopBarcodeLoop();
    try {
      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector: new (opts?: { formats: string[] }) => NativeBarcodeDetector;
        }
      ).BarcodeDetector;
      const detector = new DetectorCtor({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
      });
      setBarcodeListening(true);
      barcodeTimerRef.current = window.setInterval(async () => {
        const video = videoRef.current;
        if (!video || video.readyState < 2) return;
        try {
          const hits = await detector.detect(video);
          const code = hits.find((h) => h.rawValue && h.rawValue.length >= 8)?.rawValue;
          if (code) {
            stopCamera();
            onBarcodeDetected(code);
          }
        } catch {
          // Ignore single-frame detection errors
        }
      }, 450);
    } catch {
      setBarcodeListening(false);
    }
  };

  const startCamera = async (mode: 'environment' | 'user' = facingMode, autoBarcode = false) => {
    const seq = startSeqRef.current + 1;
    startSeqRef.current = seq;
    setCameraError(null);
    setCameraActive(false);
    setCameraStarting(true);
    stopBarcodeLoop();

    if (streamRef.current) {
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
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
      setCameraActive(false);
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
      if (playing && (autoBarcode || barcodeSupported)) {
        startBarcodeLoop();
      }
    }

    setCameraStarting(false);
    setCameraActive(true);
  };

  const handleNativeCameraFile = async (file?: File) => {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      stopCamera();
      setCameraError(null);
      onCaptureDataUrl(compressed);
    } catch {
      setCameraError('Could not read that photo — please try again.');
    }
  };

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.max(1, Math.round(video.videoWidth * scale));
    const h = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    stopCamera();
    onCaptureDataUrl(dataUrl);
  };

  return (
    <div className="space-y-2.5">
      {/* Native iOS / Android Camera Fallback Input */}
      <input
        ref={nativeCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleNativeCameraFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="relative aspect-[4/3] sm:aspect-[16/10] w-full rounded-xl bg-[#111111] border border-[#E5E2D9] overflow-hidden flex items-center justify-center">
        {/* Always mounted video element so srcObject binds reliably on iOS Safari */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${
            cameraActive ? 'block' : 'opacity-0 pointer-events-none absolute inset-0'
          }`}
        />

        {/* Live Camera Stream Controls */}
        {cameraActive ? (
          <>
            {/* Minimalist Lens Reticle Corners */}
            <div className="pointer-events-none absolute inset-5">
              <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-white/85 rounded-tl-md" />
              <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-white/85 rounded-tr-md" />
              <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-white/85 rounded-bl-md" />
              <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-white/85 rounded-br-md" />
            </div>

            {barcodeListening && (
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-xs text-white font-mono text-[10px] flex items-center gap-1.5 z-10">
                <Barcode className="w-3.5 h-3.5" />
                Auto-reading UPC / ISBN
              </div>
            )}

            {/* Camera Controls Overlay */}
            <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'environment' ? 'user' : 'environment';
                  setFacingMode(next);
                  void startCamera(next);
                }}
                aria-label="Flip camera"
                className="min-h-[44px] min-w-[44px] rounded-full bg-black/65 backdrop-blur-xs text-white flex items-center justify-center hover:bg-black/85"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={stopCamera}
                aria-label="Close camera"
                className="min-h-[44px] min-w-[44px] rounded-full bg-black/65 backdrop-blur-xs text-white flex items-center justify-center hover:bg-black/85"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Primary Tap-to-Scan Shutter + Rapid Mode Switch */}
            <div className="absolute bottom-3.5 inset-x-3 flex items-center justify-center gap-2 z-10">
              <button
                type="button"
                onClick={handleSnap}
                className="min-h-[48px] px-5 py-2.5 rounded-full bg-white text-[#111111] font-semibold text-sm shadow-lg flex items-center gap-2 hover:bg-[#F6F5F1] active:scale-95 transition-transform whitespace-nowrap"
              >
                <Camera className="w-4 h-4 text-[#B84A27]" />
                Snap &amp; Crop
              </button>
              {onOpenRapidMode && (
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    onOpenRapidMode();
                  }}
                  className="min-h-[48px] px-4 py-2.5 rounded-full bg-[#B84A27] text-white font-semibold text-xs shadow-lg flex items-center gap-1.5 hover:bg-[#9E3C1D] active:scale-95 transition-transform whitespace-nowrap"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Rapid Mode
                </button>
              )}
            </div>
          </>
        ) : capturedImage ? (
          <>
            <img
              src={capturedImage}
              alt="Scanned thrift item"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-10">
              <button
                type="button"
                onClick={() => void startCamera()}
                className="min-h-[40px] px-3 rounded-lg bg-black/75 text-white text-xs font-medium flex items-center gap-1.5 hover:bg-black whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" />
                Rescan
              </button>
              <button
                type="button"
                onClick={onClearImage}
                aria-label="Clear photo"
                className="min-h-[40px] min-w-[40px] rounded-lg bg-black/75 text-white flex items-center justify-center hover:bg-black"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </>
        ) : (
          <div className="w-full h-full bg-[#F6F5F1] flex flex-col items-center justify-center gap-3 p-5 text-center">
            <div className="w-12 h-12 rounded-full bg-white border border-[#E5E2D9] flex items-center justify-center text-[#111111]">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#111111]">Point, Snap &amp; See Resale Value</p>
              <p className="text-xs text-[#5F5D57] mt-0.5 max-w-[270px]">
                Identifies clothes, shoes, cameras, games &amp; barcodes on-device and pulls real sold comps.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => void startCamera()}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#111111] text-[#F6F5F1] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#2A2A2A] transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                Single Crop
              </button>
              {onOpenRapidMode && (
                <button
                  type="button"
                  onClick={onOpenRapidMode}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#B84A27] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#9E3C1D] transition-colors whitespace-nowrap"
                >
                  <Zap className="w-4 h-4" />
                  Rapid Aisle
                </button>
              )}
              <button
                type="button"
                onClick={onUploadClick}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#E5E2D9] text-[#111111] text-xs font-semibold flex items-center gap-1.5 hover:border-[#111111] transition-colors whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                Upload
              </button>
            </div>
          </div>
        )}

        {/* Starting Camera Spinner Overlay */}
        {cameraStarting && (
          <div className="absolute inset-0 bg-[#111111]/75 flex flex-col items-center justify-center gap-2 text-[#F6F5F1] px-4 text-center z-20">
            <Loader2 className="w-6 h-6 animate-spin" />
            <p className="font-mono text-xs tracking-wide">Opening rear camera…</p>
          </div>
        )}

        {/* Active Scanning Overlay */}
        {isScanning && (
          <div className="absolute inset-0 bg-[#111111]/65 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-[#F6F5F1] px-4 text-center z-20">
            <Loader2 className="w-6 h-6 animate-spin" />
            <p className="font-mono text-xs tracking-wide animate-scan-pulse">{scanStatusText}</p>
          </div>
        )}
      </div>

      {cameraError && (
        <div className="text-xs text-[#9A5B13] bg-[#FDF6E9] border border-[#EED3A1] rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="flex-1 min-w-[180px]">{cameraError}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => nativeCameraRef.current?.click()}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#111111] text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <Camera className="w-3 h-3" />
              Phone Camera
            </button>
            <button
              type="button"
              onClick={() => void startCamera()}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-[#E5E2D9] text-[#111111] text-[11px] font-semibold whitespace-nowrap"
            >
              Retry
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
