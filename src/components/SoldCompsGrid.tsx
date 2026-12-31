import React from 'react';
import { ExternalLink, Filter } from 'lucide-react';
import { DeepLinks, PLATFORM_FEES, PlatformName, SoldComp } from '../types';

interface SoldCompsGridProps {
  title: string;
  comps: SoldComp[];
  medianPrice: number;
  mpFilter: 'All' | PlatformName;
  onMpFilterChange: (mp: 'All' | PlatformName) => void;
  stripOutliers: boolean;
  onToggleOutliers: () => void;
  searchQueries: string[];
  activeQueryIdx: number;
  onSelectQueryIdx: (idx: number) => void;
  deepLinks: DeepLinks;
  isLiveVision: boolean;
}

const MARKETPLACES: Array<'All' | PlatformName> = [
  'All',
  'eBay',
  'Depop',
  'Poshmark',
  'Mercari',
  'Grailed',
];

export const SoldCompsGrid: React.FC<SoldCompsGridProps> = ({
  title,
  comps,
  medianPrice,
  mpFilter,
  onMpFilterChange,
  stripOutliers,
  onToggleOutliers,
  searchQueries,
  activeQueryIdx,
  onSelectQueryIdx,
  deepLinks,
  isLiveVision,
}) => {
  const filtered = comps.filter((c) => {
    if (stripOutliers && c.outlier) return false;
    if (mpFilter !== 'All' && c.platform !== mpFilter) return false;
    return true;
  });

  const deepLinkCards = [
    { label: 'eBay Sold', detail: 'LH_Sold=1 · Completed', url: deepLinks.ebaySold },
    { label: 'Depop', detail: 'Live & vintage comps', url: deepLinks.depop },
    { label: 'Poshmark', detail: 'Sold-out filter', url: deepLinks.poshmark },
    { label: 'Mercari', detail: 'Sold listings', url: deepLinks.mercari },
    { label: 'Grailed', detail: 'Menswear & archival', url: deepLinks.grailed },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#5F5D57]">
            Sold Comps Collective · {isLiveVision ? 'Gemini Vision Benchmarks' : 'Sample Comps Dataset'}
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl text-[#111111] leading-tight mt-0.5 truncate">
            {title}
          </h2>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <p className="font-mono text-2xl font-bold text-[#111111] tabular-nums">
            ${medianPrice.toFixed(2)}
          </p>
          <p className="font-mono text-xs text-[#5F5D57] tabular-nums">
            Median across {filtered.length} shown comp{filtered.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Verified Deep Links driven by selected query */}
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#111111]">Verified Marketplace Deep Links</h3>
            <p className="text-xs text-[#5F5D57] mt-0.5">
              Select a query below to open live sold listings directly on each marketplace.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {searchQueries.map((q, idx) => {
            const active = idx === activeQueryIdx;
            return (
              <button
                key={`${q}-${idx}`}
                type="button"
                onClick={() => onSelectQueryIdx(idx)}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-mono transition-colors text-left ${
                  active
                    ? 'bg-[#111111] text-[#F6F5F1] font-medium'
                    : 'bg-[#F6F5F1] text-[#111111] border border-[#E5E2D9] hover:border-[#111111]'
                }`}
              >
                {idx + 1}. {q}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {deepLinkCards.map((link) => (
            <a
              key={link.label}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group min-h-[54px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] hover:border-[#111111] hover:bg-white transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111111] whitespace-nowrap">{link.label}</p>
                <p className="font-mono text-[11px] text-[#5F5D57] truncate">{link.detail}</p>
              </div>
              <ExternalLink className="w-4 h-4 text-[#5F5D57] group-hover:text-[#B84A27] shrink-0 transition-colors" />
            </a>
          ))}
        </div>
      </div>

      {/* Filter Bar + Outlier Stripper */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          <Filter className="w-4 h-4 text-[#5F5D57] shrink-0 mr-1" aria-hidden="true" />
          {MARKETPLACES.map((mp) => {
            const active = mpFilter === mp;
            return (
              <button
                key={mp}
                type="button"
                onClick={() => onMpFilterChange(mp)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#111111] text-[#F6F5F1]'
                    : 'bg-white text-[#5F5D57] border border-[#E5E2D9] hover:text-[#111111]'
                }`}
              >
                {mp}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={stripOutliers}
          onClick={onToggleOutliers}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#E5E2D9] flex items-center justify-between sm:justify-start gap-3 hover:border-[#111111] transition-colors shrink-0"
        >
          <span className="text-xs font-medium text-[#111111] whitespace-nowrap">
            Strip Damaged / Outliers
          </span>
          <span
            className={`w-9 h-5 rounded-full relative transition-colors ${
              stripOutliers ? 'bg-[#111111]' : 'bg-[#D6D2C7]'
            }`}
          >
            <span
              className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                stripOutliers ? 'translate-x-4' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>
      </div>

      {/* 2-Column Sold Comps Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-10 text-center">
          <p className="text-sm font-medium text-[#111111]">No sold comps match this filter</p>
          <p className="text-xs text-[#5F5D57] mt-1">
            Switch back to All marketplaces or include flawed outliers to inspect more points.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {filtered.map((comp) => {
            const feeRate = PLATFORM_FEES[comp.platform] ?? 0.1325;
            const netPayout = comp.price * (1 - feeRate);
            return (
              <article
                key={comp.id}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                  comp.outlier
                    ? 'bg-[#FDF6E9] border-[#E6CFA3]'
                    : 'bg-white border-[#E5E2D9]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#5F5D57]">
                    <span className="truncate">
                      <strong className="font-semibold text-[#111111]">{comp.platform}</strong>
                      {' · '}
                      {comp.condition}
                      {comp.outlier ? ' · Outlier / Flawed' : ''}
                    </span>
                    <span className="font-mono text-[11px] shrink-0 tabular-nums">
                      {comp.dateLabel}
                    </span>
                  </div>
                  {comp.url ? (
                    <a
                      href={comp.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex items-start gap-1.5 text-sm font-semibold text-[#111111] hover:text-[#B84A27] leading-snug mt-1.5 transition-colors"
                    >
                      <span>{comp.title}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#5F5D57] group-hover:text-[#B84A27]" />
                    </a>
                  ) : (
                    <h4 className="text-sm font-semibold text-[#111111] leading-snug mt-1.5">
                      {comp.title}
                    </h4>
                  )}
                </div>

                <div className="pt-3 border-t border-[#E5E2D9]/80 flex items-baseline justify-between gap-2 font-mono tabular-nums">
                  <span className="text-xs text-[#5F5D57]">
                    Sold{' '}
                    <strong className="text-sm text-[#111111]">${comp.price.toFixed(2)}</strong>
                    {' + $'}
                    {comp.shipping.toFixed(2)} ship
                  </span>
                  <span className="text-xs font-semibold text-[#146C43]">
                    Net ${netPayout.toFixed(2)}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
