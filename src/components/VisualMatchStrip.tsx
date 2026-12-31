import React from 'react';
import {
  AlertCircle,
  Check,
  Crop,
  ExternalLink,
  Lock,
  Sparkles,
} from 'lucide-react';
import { VisualMatchCandidate, WebEntityMatch } from '../types';

interface VisualMatchStripProps {
  croppedImage?: string | null;
  candidates: VisualMatchCandidate[];
  lockedMatchId?: string | null;
  visualConfidence?: number;
  webEntities?: WebEntityMatch[];
  isRefining: boolean;
  onLockMatch: (candidate: VisualMatchCandidate) => void;
  onAdjustCrop: () => void;
  onSelectEntityQuery: (query: string) => void;
}

export const VisualMatchStrip: React.FC<VisualMatchStripProps> = ({
  croppedImage,
  candidates,
  lockedMatchId,
  visualConfidence = 0,
  webEntities = [],
  isRefining,
  onLockMatch,
  onAdjustCrop,
  onSelectEntityQuery,
}) => {
  if (!croppedImage && !candidates.length) return null;

  const lowConfidence = visualConfidence > 0 && visualConfidence < 65;

  const matchBadgeStyle = (pct: number) => {
    if (pct >= 80) return 'bg-[#ECF7F1] text-[#146C43] border-[#B7E1CA]';
    if (pct >= 68) return 'bg-[#FDF6E9] text-[#9A5B13] border-[#EED3A1]';
    return 'bg-[#F6F5F1] text-[#5F5D57] border-[#E5E2D9]';
  };

  return (
    <section className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden">
      {/* Header Row */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#E5E2D9] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {croppedImage && (
            <div className="w-12 h-12 rounded-xl overflow-hidden border-2 border-[#B84A27] bg-[#181715] shrink-0">
              <img
                src={croppedImage}
                alt="Your cropped photo"
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-semibold text-[#111111]">
                Photo-to-Photo Visual Matches
              </h2>
              {visualConfidence > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-md border font-mono text-[11px] font-bold tabular-nums ${matchBadgeStyle(
                    visualConfidence
                  )}`}
                >
                  Top {visualConfidence}%
                </span>
              )}
            </div>
            <p className="text-xs text-[#5F5D57] mt-0.5 truncate">
              Ranked by direct visual similarity against real listing photos — tap the exact match to lock comps
            </p>
          </div>
        </div>

        {croppedImage && (
          <button
            type="button"
            onClick={onAdjustCrop}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] hover:border-[#111111] text-xs font-semibold text-[#111111] flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <Crop className="w-3.5 h-3.5 text-[#B84A27]" />
            Adjust Crop
          </button>
        )}
      </div>

      {/* Low Confidence Guidance */}
      {lowConfidence && (
        <div className="mx-4 mt-3.5 rounded-xl bg-[#FDF6E9] border border-[#EED3A1] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#9A5B13]">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              Low visual similarity ({visualConfidence}%). Tighten the crop box around the logo, graphic, or model plate, or rotate 90°.
            </span>
          </div>
          {croppedImage && (
            <button
              type="button"
              onClick={onAdjustCrop}
              className="px-2.5 py-1 rounded-lg bg-[#9A5B13] text-white font-semibold text-[11px] whitespace-nowrap"
            >
              Re-Crop Now
            </button>
          )}
        </div>
      )}

      {/* Optional Cloud Vision Web Entities Chips */}
      {webEntities.length > 0 && (
        <div className="px-4 sm:px-5 pt-3.5 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5F5D57] mr-1">
            <Sparkles className="w-3 h-3 text-[#B84A27]" />
            Web Lens entities:
          </span>
          {webEntities.slice(0, 5).map((ent) => (
            <button
              key={ent.label}
              type="button"
              disabled={isRefining}
              onClick={() => onSelectEntityQuery(ent.label)}
              className="px-2.5 py-1 rounded-lg bg-[#F6F5F1] border border-[#E5E2D9] hover:border-[#111111] text-[11px] font-mono text-[#111111] transition-colors"
            >
              {ent.label}
            </button>
          ))}
        </div>
      )}

      {/* Ranked Visual Candidate Cards */}
      {candidates.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#5F5D57]">
          No live listing thumbnails returned for this crop yet. Try tightening the crop or typing a quick brand/model note below.
        </div>
      ) : (
        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {candidates.slice(0, 6).map((cand) => {
              const isLocked = lockedMatchId === cand.id;
              return (
                <article
                  key={cand.id}
                  className={`rounded-xl border overflow-hidden flex flex-col justify-between transition-all ${
                    isLocked
                      ? 'border-[#111111] ring-1 ring-[#111111] bg-[#FBF9F4]'
                      : 'border-[#E5E2D9] bg-white hover:border-[#B5B0A4]'
                  }`}
                >
                  <div>
                    <div className="relative aspect-square bg-[#F6F5F1] overflow-hidden">
                      {cand.imageUrl ? (
                        <img
                          src={cand.imageUrl}
                          alt={cand.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[11px] text-[#8E8B82] font-mono">
                          No photo
                        </div>
                      )}

                      {/* True Visual Similarity Badge */}
                      <span
                        className={`absolute top-2 left-2 px-2 py-0.5 rounded-md border font-mono text-[11px] font-bold tabular-nums shadow-xs ${matchBadgeStyle(
                          cand.visualSimilarity
                        )}`}
                      >
                        {cand.visualSimilarity}% match
                      </span>

                      <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-white font-mono text-[10px]">
                        {cand.marketplace}
                        {cand.sold ? ' · Sold' : ''}
                      </span>

                      {cand.listingUrl && (
                        <a
                          href={cand.listingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${cand.title}`}
                          className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-white/90 text-[#111111] hover:text-[#B84A27] flex items-center justify-center shadow-xs"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    <div className="p-2.5">
                      <p className="text-xs font-semibold text-[#111111] leading-snug line-clamp-2 min-h-[32px]">
                        {cand.title}
                      </p>
                      <div className="mt-1.5 flex items-baseline justify-between gap-1 font-mono tabular-nums">
                        <span className="text-sm font-bold text-[#111111]">
                          ${cand.price.toFixed(0)}
                        </span>
                        <span className="text-[10px] text-[#5F5D57] truncate">
                          {cand.gameTiers?.cib
                            ? `CIB $${cand.gameTiers.cib.toFixed(0)}`
                            : cand.size
                            ? `Sz ${cand.size}`
                            : cand.dateLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-2.5 pb-2.5">
                    <button
                      type="button"
                      disabled={isRefining}
                      onClick={() => onLockMatch(cand)}
                      className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                        isLocked
                          ? 'bg-[#111111] text-[#F6F5F1]'
                          : 'bg-[#F6F5F1] text-[#111111] border border-[#E5E2D9] hover:border-[#111111]'
                      }`}
                    >
                      {isLocked ? (
                        <>
                          <Check className="w-3 h-3" />
                          Exact Match Locked
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3 text-[#B84A27]" />
                          Lock Exact Match
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
