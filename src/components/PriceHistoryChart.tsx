import React, { useMemo, useState } from 'react';
import { SoldComp } from '../types';

interface PriceHistoryChartProps {
  comps: SoldComp[];
  medianPrice: number;
  fmvLow: number;
  fmvHigh: number;
  stripOutliers: boolean;
}

export const PriceHistoryChart: React.FC<PriceHistoryChartProps> = ({
  comps,
  medianPrice,
  fmvLow,
  fmvHigh,
  stripOutliers,
}) => {
  const plotted = useMemo(() => {
    const filtered = stripOutliers ? comps.filter((c) => !c.outlier) : comps;
    return filtered.length > 0 ? filtered : comps;
  }, [comps, stripOutliers]);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const selectedIdx =
    activeIndex !== null && activeIndex < plotted.length
      ? activeIndex
      : Math.max(0, plotted.length - 1);

  const activePoint = plotted[selectedIdx];

  const width = 560;
  const height = 196;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 30;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const prices = plotted.map((c) => c.price);
  const rawMin = Math.min(...prices, fmvLow, medianPrice);
  const rawMax = Math.max(...prices, fmvHigh, medianPrice);
  const span = Math.max(10, rawMax - rawMin);
  const minY = Math.max(0, rawMin - span * 0.14);
  const maxY = rawMax + span * 0.14;

  const xFor = (i: number) => {
    if (plotted.length <= 1) return padLeft + innerW / 2;
    return padLeft + (i / (plotted.length - 1)) * innerW;
  };

  const yFor = (val: number) => {
    const ratio = (val - minY) / Math.max(1, maxY - minY);
    return padTop + innerH - ratio * innerH;
  };

  const coords = plotted.map((comp, i) => ({
    comp,
    x: xFor(i),
    y: yFor(comp.price),
  }));

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';

  const medianY = yFor(medianPrice);
  const yTicks = [maxY, (maxY + minY) / 2, minY];

  const handlePointer = (clientX: number, svgEl: SVGSVGElement | null) => {
    if (!svgEl || coords.length === 0) return;
    const rect = svgEl.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * width;
    let nearest = 0;
    let minDist = Infinity;
    coords.forEach((pt, idx) => {
      const dist = Math.abs(pt.x - relX);
      if (dist < minDist) {
        minDist = dist;
        nearest = idx;
      }
    });
    setActiveIndex(nearest);
  };

  const deltaFromMedian = activePoint ? activePoint.price - medianPrice : 0;
  const deltaPct = medianPrice > 0 ? Math.round((deltaFromMedian / medianPrice) * 100) : 0;

  return (
    <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
        <div>
          <p className="text-xs font-medium text-[#5F5D57]">
            Sold Price History · {plotted.length} Comps
          </p>
          {activePoint ? (
            <div className="flex flex-wrap items-baseline gap-2.5 mt-1">
              <span className="font-mono text-2xl font-bold tracking-tight text-[#111111] tabular-nums">
                ${activePoint.price.toFixed(2)}
              </span>
              <span
                className={`font-mono text-xs font-medium tabular-nums ${
                  deltaFromMedian >= 0 ? 'text-[#146C43]' : 'text-[#B42318]'
                }`}
              >
                {deltaFromMedian >= 0 ? '+' : ''}
                {deltaPct}% vs median
              </span>
            </div>
          ) : (
            <p className="font-mono text-2xl font-bold text-[#111111] tabular-nums mt-1">
              ${medianPrice.toFixed(2)}
            </p>
          )}
        </div>

        {activePoint && (
          <div className="text-left sm:text-right">
            <p className="text-xs font-semibold text-[#111111]">
              {activePoint.platform} · {activePoint.condition}
            </p>
            <p className="font-mono text-[11px] text-[#5F5D57] tabular-nums mt-0.5">
              {activePoint.dateLabel} · +${activePoint.shipping.toFixed(2)} ship
            </p>
          </div>
        )}
      </div>

      <div className="relative w-full select-none touch-pan-y">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="Interactive sold price history chart"
          onMouseMove={(e) => handlePointer(e.clientX, e.currentTarget)}
          onMouseLeave={() => setActiveIndex(null)}
          onTouchMove={(e) => {
            if (e.touches[0]) handlePointer(e.touches[0].clientX, e.currentTarget);
          }}
        >
          <defs>
            <linearGradient id="stockxAreaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#111111" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#111111" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Y gridlines */}
          {yTicks.map((tick, idx) => {
            const y = yFor(tick);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="#E5E2D9"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[#5F5D57] font-mono text-[10px]"
                >
                  ${Math.round(tick)}
                </text>
              </g>
            );
          })}

          {/* Median Reference Line */}
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={medianY}
            y2={medianY}
            stroke="#B84A27"
            strokeWidth="1.25"
            strokeDasharray="4 4"
          />
          <text
            x={width - padRight}
            y={medianY - 5}
            textAnchor="end"
            className="fill-[#B84A27] font-mono text-[9.5px] font-semibold"
          >
            Median ${medianPrice.toFixed(0)}
          </text>

          {/* Area & Line */}
          {areaPath && <path d={areaPath} fill="url(#stockxAreaFill)" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#111111"
              strokeWidth="2.25"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Active Vertical Crosshair */}
          {coords[selectedIdx] && (
            <line
              x1={coords[selectedIdx].x}
              x2={coords[selectedIdx].x}
              y1={padTop}
              y2={padTop + innerH}
              stroke="#111111"
              strokeOpacity="0.25"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
          )}

          {/* Data Points & X-axis labels */}
          {coords.map((pt, idx) => {
            const isSelected = idx === selectedIdx;
            return (
              <g key={pt.comp.id}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 6 : 3.75}
                  fill={pt.comp.outlier ? '#9A5B13' : isSelected ? '#B84A27' : '#FFFFFF'}
                  stroke={pt.comp.outlier ? '#9A5B13' : isSelected ? '#FFFFFF' : '#111111'}
                  strokeWidth={isSelected ? 2.25 : 2}
                  className="cursor-pointer transition-all"
                  onClick={() => setActiveIndex(idx)}
                />
                <text
                  x={pt.x}
                  y={height - 8}
                  textAnchor="middle"
                  className={`font-mono text-[9.5px] ${
                    isSelected ? 'fill-[#111111] font-semibold' : 'fill-[#5F5D57]'
                  }`}
                >
                  {pt.comp.dateLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Compact FMV Range Strip */}
      <div className="mt-3 pt-3 border-t border-[#E5E2D9] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5F5D57]">
        <div className="flex items-center gap-4 font-mono tabular-nums">
          <span>
            Low <strong className="text-[#111111]">${fmvLow.toFixed(0)}</strong>
          </span>
          <span>
            Median <strong className="text-[#111111]">${medianPrice.toFixed(0)}</strong>
          </span>
          <span>
            High <strong className="text-[#111111]">${fmvHigh.toFixed(0)}</strong>
          </span>
        </div>
        <span className="text-[11px] text-[#5F5D57]">Hover or scrub points to inspect comps</span>
      </div>
    </div>
  );
};
