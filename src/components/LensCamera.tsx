import React, { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, RefreshCw, Upload, X } from 'lucide-react';

interface LensCameraProps {
  capturedImage: string | null;
  isScanning: boolean;
  scanStatusText: string;
  onCaptureDataUrl: (dataUrl: string) => void;
  onUploadClick: () => void;
  onClearImage: () => void;
}

export const LensCamera: React.FC<LensCameraProps> = ({
  capturedImage,
  isScanning,
  scanStatusText,
  onCaptureDataUrl,
  onUploadClick,
  onClearImage,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera unavailable in this browser — use Photo Upload below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError('Camera permission denied or unavailable — tap Upload Photo instead.');
      setCameraActive(false);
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
      <div className="relative aspect-[4/3] sm:aspect-[16/10] w-full rounded-xl bg-[#111111] border border-[#E5E2D9] overflow-hidden flex items-center justify-center">
        {/* Live Camera Stream */}
        {cameraActive ? (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {/* Minimalist Lens Reticle Corners */}
            <div className="pointer-events-none absolute inset-5">
              <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-white/85 rounded-tl-md" />
              <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-white/85 rounded-tr-md" />
              <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-white/85 rounded-bl-md" />
              <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-white/85 rounded-br-md" />
            </div>

            {/* Camera Controls Overlay */}
            <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'environment' ? 'user' : 'environment';
                  setFacingMode(next);
                  startCamera(next);
                }}
                aria-label="Flip camera"
                className="min-h-[40px] min-w-[40px] rounded-full bg-black/60 backdrop-blur-xs text-white flex items-center justify-center hover:bg-black/80"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={stopCamera}
                aria-label="Close camera"
                className="min-h-[40px] min-w-[40px] rounded-full bg-black/60 backdrop-blur-xs text-white flex items-center justify-center hover:bg-black/80"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Primary Tap-to-Scan Shutter */}
            <div className="absolute bottom-3.5 inset-x-0 flex justify-center z-10">
              <button
                type="button"
                onClick={handleSnap}
                className="min-h-[48px] px-6 py-2.5 rounded-full bg-white text-[#111111] font-semibold text-sm shadow-lg flex items-center gap-2 hover:bg-[#F6F5F1] active:scale-95 transition-transform"
              >
                <span className="w-3 h-3 rounded-full bg-[#B84A27]" />
                Snap &amp; Scan
              </button>
            </div>
          </>
        ) : capturedImage ? (
          <>
            <img
              src={capturedImage}
              alt="Scanned item"
              className="w-full h-full object-cover"
            />
            <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-10">
              <button
                type="button"
                onClick={() => startCamera()}
                className="min-h-[36px] px-3 rounded-lg bg-black/75 text-white text-xs font-medium flex items-center gap-1.5 hover:bg-black"
              >
                <Camera className="w-3.5 h-3.5" />
                Rescan
              </button>
              <button
                type="button"
                onClick={onClearImage}
                aria-label="Clear photo"
                className="min-h-[36px] min-w-[36px] rounded-lg bg-black/75 text-white flex items-center justify-center hover:bg-black"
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
              <p className="text-sm font-semibold text-[#111111]">Point, Snap &amp; See Value</p>
              <p className="text-xs text-[#5F5D57] mt-0.5 max-w-[260px]">
                Auto-scans immediately after capture — identifies the item visually and checks resale comps.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => startCamera()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#111111] text-[#F6F5F1] text-xs font-semibold flex items-center gap-2 hover:bg-[#2A2A2A] transition-colors"
              >
                <Camera className="w-4 h-4" />
                Open Live Camera
              </button>
              <button
                type="button"
                onClick={onUploadClick}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#E5E2D9] text-[#111111] text-xs font-semibold flex items-center gap-2 hover:border-[#111111] transition-colors"
              >
                <Upload className="w-4 h-4" />
                Upload Photo
              </button>
            </div>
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
        <p className="text-xs text-[#9A5B13] bg-[#FDF6E9] border border-[#EED3A1] rounded-xl px-3 py-2">
          {cameraError}
        </p>
      )}
    </div>
  );
};
