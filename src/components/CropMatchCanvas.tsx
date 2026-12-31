import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crop,
  Loader2,
  Maximize2,
  RotateCw,
  ScanSearch,
  X,
} from 'lucide-react';
import { CropRect, ThriftCategoryHint } from '../types';
import { renderCroppedDataUrl } from '../utils/cropOcr';

interface CropMatchCanvasProps {
  sourceImage: string;
  initialCrop?: CropRect;
  initialRotation?: number;
  categoryHint: ThriftCategoryHint;
  onCategoryHintChange: (hint: ThriftCategoryHint) => void;
  isScanning: boolean;
  scanStatusText: string;
  onConfirmCrop: (payload: {
    croppedDataUrl: string;
    cropRect: CropRect;
    rotation: number;
  }) => void;
  onCancel: () => void;
}

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se' | null;

const DEFAULT_CROP: CropRect = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
const MIN_BOX = 0.16;

const CATEGORY_CHIPS: Array<{ id: ThriftCategoryHint; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'apparel', label: 'Apparel & Tees' },
  { id: 'shoes_bags', label: 'Shoes & Bags' },
  { id: 'games_tech', label: 'Games & Tech' },
  { id: 'glass_antiques', label: 'Glass & Antiques' },
];

export const CropMatchCanvas: React.FC<CropMatchCanvasProps> = ({
  sourceImage,
  initialCrop,
  initialRotation = 0,
  categoryHint,
  onCategoryHintChange,
  isScanning,
  scanStatusText,
  onConfirmCrop,
  onCancel,
}) => {
  const [crop, setCrop] = useState<CropRect>(initialCrop || DEFAULT_CROP);
  const [rotation, setRotation] = useState<number>(initialRotation);
  const [rotatedPreview, setRotatedPreview] = useState<string>(sourceImage);
  const [isExporting, setIsExporting] = useState(false);
  const [activeDrag, setActiveDrag] = useState<DragMode>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragOriginRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    startCrop: CropRect;
  } | null>(null);

  // Re-render rotated base image whenever rotation changes so crop box aligns 1:1 with user view
  useEffect(() => {
    let cancelled = false;
    if (rotation % 360 === 0) {
      setRotatedPreview(sourceImage);
      return;
    }
    renderCroppedDataUrl(sourceImage, { x: 0, y: 0, width: 1, height: 1 }, rotation, 1024)
      .then((url) => {
        if (!cancelled) setRotatedPreview(url);
      })
      .catch(() => {
        if (!cancelled) setRotatedPreview(sourceImage);
      });
    return () => {
      cancelled = true;
    };
  }, [sourceImage, rotation]);

  const startDrag = (mode: DragMode, e: React.PointerEvent) => {
    if (!mode || isScanning || isExporting) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setActiveDrag(mode);
    dragOriginRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const origin = dragOriginRef.current;
    const stage = stageRef.current;
    if (!origin || !stage) return;

    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = (e.clientX - origin.startX) / rect.width;
    const dy = (e.clientY - origin.startY) / rect.height;
    const s = origin.startCrop;

    if (origin.mode === 'move') {
      const nextX = Math.max(0, Math.min(1 - s.width, s.x + dx));
      const nextY = Math.max(0, Math.min(1 - s.height, s.y + dy));
      setCrop({ ...s, x: nextX, y: nextY });
      return;
    }

    let left = s.x;
    let top = s.y;
    let right = s.x + s.width;
    let bottom = s.y + s.height;

    if (origin.mode === 'nw' || origin.mode === 'sw') {
      left = Math.max(0, Math.min(right - MIN_BOX, s.x + dx));
    }
    if (origin.mode === 'ne' || origin.mode === 'se') {
      right = Math.min(1, Math.max(left + MIN_BOX, s.x + s.width + dx));
    }
    if (origin.mode === 'nw' || origin.mode === 'ne') {
      top = Math.max(0, Math.min(bottom - MIN_BOX, s.y + dy));
    }
    if (origin.mode === 'sw' || origin.mode === 'se') {
      bottom = Math.min(1, Math.max(top + MIN_BOX, s.y + s.height + dy));
    }

    setCrop({
      x: left,
      y: top,
      width: Math.max(MIN_BOX, right - left),
      height: Math.max(MIN_BOX, bottom - top),
    });
  };

  const endDrag = () => {
    dragOriginRef.current = null;
    setActiveDrag(null);
  };

  const handleConfirm = async () => {
    if (isScanning || isExporting) return;
    setIsExporting(true);
    try {
      const croppedDataUrl = await renderCroppedDataUrl(sourceImage, crop, rotation, 768);
      onConfirmCrop({ croppedDataUrl, cropRect: crop, rotation });
    } finally {
      setIsExporting(false);
    }
  };

  const busy = isScanning || isExporting;

  return (
    <div className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-xs">
      {/* Header Bar */}
      <div className="px-4 py-3 border-b border-[#E5E2D9] flex items-center justify-between gap-2 bg-[#F6F5F1]/70">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#111111] text-[#F6F5F1] flex items-center justify-center shrink-0">
            <Crop className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#111111] leading-tight">
              Crop to Exact Item or Graphic
            </h3>
            <p className="text-[11px] text-[#5F5D57] truncate">
              Drag corners tightly around the logo, item, pattern, or model plate
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          aria-label="Cancel crop"
          className="min-h-[40px] min-w-[40px] rounded-xl bg-white border border-[#E5E2D9] text-[#5F5D57] hover:text-[#111111] flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Interactive Touch Crop Stage */}
      <div className="p-3 sm:p-4 bg-[#181715]">
        <div
          ref={stageRef}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="relative mx-auto w-full max-w-[420px] select-none touch-none rounded-xl overflow-hidden bg-black flex items-center justify-center"
        >
          <img
            src={rotatedPreview}
            alt="Captured thrift item for visual crop"
            draggable={false}
            className="w-full max-h-[380px] object-contain block pointer-events-none select-none"
          />

          {/* Dimmed Outer Regions (4 crisp bands around the crop frame) */}
          <div
            className="absolute left-0 right-0 top-0 bg-black/58 pointer-events-none"
            style={{ height: `${crop.y * 100}%` }}
          />
          <div
            className="absolute left-0 right-0 bottom-0 bg-black/58 pointer-events-none"
            style={{ height: `${Math.max(0, (1 - (crop.y + crop.height)) * 100)}%` }}
          />
          <div
            className="absolute left-0 bg-black/58 pointer-events-none"
            style={{
              top: `${crop.y * 100}%`,
              height: `${crop.height * 100}%`,
              width: `${crop.x * 100}%`,
            }}
          />
          <div
            className="absolute right-0 bg-black/58 pointer-events-none"
            style={{
              top: `${crop.y * 100}%`,
              height: `${crop.height * 100}%`,
              width: `${Math.max(0, (1 - (crop.x + crop.width)) * 100)}%`,
            }}
          />

          {/* Active Draggable Crop Box */}
          <div
            onPointerDown={(e) => startDrag('move', e)}
            style={{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.width * 100}%`,
              height: `${crop.height * 100}%`,
            }}
            className={`absolute border-2 cursor-move touch-none transition-colors ${
              activeDrag ? 'border-[#F6F5F1]' : 'border-[#B84A27]'
            }`}
          >
            {/* Rule-of-thirds subtle grid lines */}
            <div className="absolute inset-0 pointer-events-none opacity-45">
              <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/60" />
              <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/60" />
              <div className="absolute top-1/3 left-0 right-0 h-px bg-white/60" />
              <div className="absolute top-2/3 left-0 right-0 h-px bg-white/60" />
            </div>

            {/* 4 Large Touch Corner Handles (48px hit zone for easy thumb control) */}
            <button
              type="button"
              aria-label="Resize top-left corner"
              onPointerDown={(e) => startDrag('nw', e)}
              className="absolute -top-5 -left-5 w-12 h-12 flex items-center justify-center touch-none cursor-nwse-resize z-20"
            >
              <span className="w-5 h-5 border-t-[4px] border-l-[4px] border-white rounded-tl-md drop-shadow" />
            </button>

            <button
              type="button"
              aria-label="Resize top-right corner"
              onPointerDown={(e) => startDrag('ne', e)}
              className="absolute -top-5 -right-5 w-12 h-12 flex items-center justify-center touch-none cursor-nesw-resize z-20"
            >
              <span className="w-5 h-5 border-t-[4px] border-r-[4px] border-white rounded-tr-md drop-shadow" />
            </button>

            <button
              type="button"
              aria-label="Resize bottom-left corner"
              onPointerDown={(e) => startDrag('sw', e)}
              className="absolute -bottom-5 -left-5 w-12 h-12 flex items-center justify-center touch-none cursor-nesw-resize z-20"
            >
              <span className="w-5 h-5 border-b-[4px] border-l-[4px] border-white rounded-bl-md drop-shadow" />
            </button>

            <button
              type="button"
              aria-label="Resize bottom-right corner"
              onPointerDown={(e) => startDrag('se', e)}
              className="absolute -bottom-5 -right-5 w-12 h-12 flex items-center justify-center touch-none cursor-nwse-resize z-20"
            >
              <span className="w-5 h-5 border-b-[4px] border-r-[4px] border-white rounded-br-md drop-shadow" />
            </button>
          </div>

          {busy && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2.5 text-white px-6 text-center z-30">
              <Loader2 className="w-7 h-7 animate-spin text-[#F6F5F1]" />
              <p className="font-mono text-xs font-medium tracking-wide">{scanStatusText}</p>
            </div>
          )}
        </div>
      </div>

      {/* Controls: Rotate 90°, Reset Frame, Category Focus & Primary Visual Match CTA */}
      <div className="p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] hover:border-[#111111] text-xs font-semibold text-[#111111] flex items-center gap-1.5 transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5 text-[#B84A27]" />
              Rotate 90°
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setCrop(DEFAULT_CROP)}
              className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] hover:border-[#111111] text-xs font-medium text-[#5F5D57] hover:text-[#111111] flex items-center gap-1.5 transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Center
            </button>
          </div>
          <span className="font-mono text-[11px] text-[#5F5D57] tabular-nums">
            {rotation}° · {Math.round(crop.width * 100)}%×{Math.round(crop.height * 100)}%
          </span>
        </div>

        {/* Category Focus Selector (routes to Poshmark / PriceCharting / eBay appropriately) */}
        <div>
          <p className="text-[11px] font-medium text-[#5F5D57] mb-1.5">Category Focus</p>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {CATEGORY_CHIPS.map((chip) => {
              const active = categoryHint === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  disabled={busy}
                  onClick={() => onCategoryHintChange(chip.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors ${
                    active
                      ? 'bg-[#111111] text-[#F6F5F1] font-semibold'
                      : 'bg-[#F6F5F1] text-[#5F5D57] border border-[#E5E2D9] hover:text-[#111111]'
                  }`}
                >
                  {active && <Check className="w-3 h-3" />}
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleConfirm()}
          className="w-full min-h-[50px] rounded-xl bg-[#B84A27] hover:bg-[#9E3C1D] text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-60 transition-all shadow-xs"
        >
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {scanStatusText}
            </>
          ) : (
            <>
              <ScanSearch className="w-4 h-4" />
              Find Visual Matches
            </>
          )}
        </button>
      </div>
    </div>
  );
};
