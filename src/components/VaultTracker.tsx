import React from 'react';
import { Download, Trash2 } from 'lucide-react';
import { STORE_OPTIONS, VaultItem, VaultStatus } from '../types';

interface VaultTrackerProps {
  items: VaultItem[];
  defaultStore: string;
  onDefaultStoreChange: (store: string) => void;
  tripGasCost: number;
  onTripGasCostChange: (cost: number) => void;
  onUpdateItem: (uid: string, patch: Partial<VaultItem>) => void;
  onDeleteItem: (uid: string) => void;
  onClearAll: () => void;
  onExportCsv: () => void;
}

const STATUSES: VaultStatus[] = ['Watching', 'Bought', 'Listed', 'Sold'];

export const VaultTracker: React.FC<VaultTrackerProps> = ({
  items,
  defaultStore,
  onDefaultStoreChange,
  tripGasCost,
  onTripGasCostChange,
  onUpdateItem,
  onDeleteItem,
  onClearAll,
  onExportCsv,
}) => {
  let invested = 0;
  let estActiveValue = 0;
  let realizedGross = 0;

  items.forEach((item) => {
    if (item.status === 'Bought' || item.status === 'Listed' || item.status === 'Sold') {
      invested += Number(item.paid) || 0;
    }
    if (item.status !== 'Sold') {
      estActiveValue += Number(item.estValue) || 0;
    } else {
      realizedGross += (Number(item.soldFor) || 0) - (Number(item.paid) || 0);
    }
  });

  const trueTripRoi = realizedGross - (Number(tripGasCost) || 0);
  const totalOutlay = invested + (Number(tripGasCost) || 0);
  const roiPct = totalOutlay > 0 ? Math.round((trueTripRoi / totalOutlay) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#5F5D57]">Persistent Local Inventory</p>
          <h2 className="font-serif text-3xl text-[#111111] leading-tight mt-0.5">
            Vault &amp; Trip ROI Tracker
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportCsv}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#111111] text-[#F6F5F1] text-xs font-semibold flex items-center gap-2 hover:bg-[#2A2A2A] transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#E5E2D9] text-xs font-medium text-[#5F5D57] hover:text-[#B42318] hover:border-[#B42318] transition-colors whitespace-nowrap"
            >
              Clear Vault
            </button>
          )}
        </div>
      </div>

      {/* 4-Metric Trip ROI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-4">
          <p className="text-xs text-[#5F5D57]">Inventory Invested</p>
          <p className="font-mono text-xl font-bold text-[#111111] tabular-nums mt-1">
            ${invested.toFixed(2)}
          </p>
          <p className="font-mono text-[11px] text-[#5F5D57] mt-0.5">Bought · Listed · Sold</p>
        </div>

        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-4">
          <p className="text-xs text-[#5F5D57]">Unsold Est. Value</p>
          <p className="font-mono text-xl font-bold text-[#111111] tabular-nums mt-1">
            ${estActiveValue.toFixed(2)}
          </p>
          <p className="font-mono text-[11px] text-[#5F5D57] mt-0.5">Active pipeline FMV</p>
        </div>

        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-4">
          <p className="text-xs text-[#5F5D57]">Realized Gross Profit</p>
          <p
            className={`font-mono text-xl font-bold tabular-nums mt-1 ${
              realizedGross >= 0 ? 'text-[#146C43]' : 'text-[#B42318]'
            }`}
          >
            {realizedGross >= 0 ? '+' : '-'}${Math.abs(realizedGross).toFixed(2)}
          </p>
          <p className="font-mono text-[11px] text-[#5F5D57] mt-0.5">Sold minus paid cost</p>
        </div>

        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-4">
          <p className="text-xs text-[#5F5D57]">True Trip ROI</p>
          <p
            className={`font-mono text-xl font-bold tabular-nums mt-1 ${
              trueTripRoi >= 0 ? 'text-[#146C43]' : 'text-[#B42318]'
            }`}
          >
            {trueTripRoi >= 0 ? '+' : '-'}${Math.abs(trueTripRoi).toFixed(2)}
          </p>
          <p className="font-mono text-[11px] text-[#5F5D57] tabular-nums mt-0.5">
            After ${tripGasCost.toFixed(2)} gas · {roiPct}% ROI
          </p>
        </div>
      </div>

      {/* Trip Settings Bar */}
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="vault-default-store"
            className="block text-xs font-medium text-[#5F5D57] mb-1.5"
          >
            Default Store Tag for New Scans
          </label>
          <select
            id="vault-default-store"
            value={defaultStore}
            onChange={(e) => onDefaultStoreChange(e.target.value)}
            className="w-full min-h-[44px] rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] px-3 py-2 text-sm font-medium text-[#111111]"
          >
            {STORE_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="vault-trip-gas"
            className="block text-xs font-medium text-[#5F5D57] mb-1.5"
          >
            Trip Gas / Mileage Deduction ($)
          </label>
          <input
            id="vault-trip-gas"
            type="number"
            min="0"
            step="0.50"
            value={tripGasCost}
            onChange={(e) => onTripGasCostChange(Math.max(0, parseFloat(e.target.value) || 0))}
            className="w-full min-h-[44px] rounded-xl bg-[#F6F5F1] border border-[#E5E2D9] px-3 py-2 font-mono text-sm font-semibold text-[#111111] tabular-nums"
          />
        </div>
      </div>

      {/* Inventory Items */}
      {items.length === 0 ? (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-10 text-center">
          <p className="font-serif text-2xl text-[#111111]">Your Vault is empty</p>
          <p className="text-sm text-[#5F5D57] mt-1.5 max-w-md mx-auto">
            Save finds from the Scan tab to track rack cost, store tags, bin locations, and true
            trip ROI offline on your device.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => {
            const itemNet =
              item.status === 'Sold'
                ? (Number(item.soldFor) || 0) - (Number(item.paid) || 0)
                : (Number(item.estValue) || 0) - (Number(item.paid) || 0);

            return (
              <article
                key={item.uid}
                className="bg-white border border-[#E5E2D9] rounded-2xl p-4 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-[#5F5D57] truncate">
                      {item.store} · {item.category} · {item.createdAt}
                    </p>
                    <h3 className="text-base font-semibold text-[#111111] leading-snug mt-0.5 truncate">
                      {item.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.uid)}
                    aria-label={`Remove ${item.title} from vault`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5F5D57] hover:text-[#B42318] hover:bg-[#FEF0EE] transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Status Segmented Control */}
                <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#F6F5F1]">
                  {STATUSES.map((st) => {
                    const active = item.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => onUpdateItem(item.uid, { status: st })}
                        className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#111111] text-[#F6F5F1]'
                            : 'text-[#5F5D57] hover:text-[#111111]'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>

                {/* Inline Editable Numbers & Store */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="block bg-[#F6F5F1] border border-[#E5E2D9] rounded-xl px-2.5 py-1.5">
                    <span className="block text-[10px] font-medium text-[#5F5D57]">Paid ($)</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={item.paid}
                      onChange={(e) =>
                        onUpdateItem(item.uid, { paid: Math.max(0, parseFloat(e.target.value) || 0) })
                      }
                      className="w-full bg-transparent font-mono text-xs font-semibold text-[#111111] tabular-nums mt-0.5 focus:outline-none"
                    />
                  </label>

                  <label className="block bg-[#F6F5F1] border border-[#E5E2D9] rounded-xl px-2.5 py-1.5">
                    <span className="block text-[10px] font-medium text-[#5F5D57]">Sold ($)</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={item.soldFor}
                      onChange={(e) =>
                        onUpdateItem(item.uid, {
                          soldFor: Math.max(0, parseFloat(e.target.value) || 0),
                        })
                      }
                      className="w-full bg-transparent font-mono text-xs font-semibold text-[#146C43] tabular-nums mt-0.5 focus:outline-none"
                    />
                  </label>

                  <label className="block bg-[#F6F5F1] border border-[#E5E2D9] rounded-xl px-2.5 py-1.5">
                    <span className="block text-[10px] font-medium text-[#5F5D57]">Store</span>
                    <input
                      type="text"
                      value={item.store}
                      onChange={(e) => onUpdateItem(item.uid, { store: e.target.value })}
                      className="w-full bg-transparent text-xs font-medium text-[#111111] mt-0.5 focus:outline-none"
                    />
                  </label>

                  <label className="block bg-[#F6F5F1] border border-[#E5E2D9] rounded-xl px-2.5 py-1.5">
                    <span className="block text-[10px] font-medium text-[#5F5D57]">Bin / SKU</span>
                    <input
                      type="text"
                      placeholder="B-04"
                      value={item.bin}
                      onChange={(e) => onUpdateItem(item.uid, { bin: e.target.value })}
                      className="w-full bg-transparent font-mono text-xs font-medium text-[#111111] placeholder:text-[#9D9A91] mt-0.5 focus:outline-none"
                    />
                  </label>
                </div>

                <div className="pt-2.5 border-t border-[#E5E2D9] flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-[#5F5D57]">
                    Est. FMV ${item.estValue.toFixed(2)} · {item.platform}
                  </span>
                  <span className={itemNet >= 0 ? 'text-[#146C43] font-semibold' : 'text-[#B42318] font-semibold'}>
                    {item.status === 'Sold' ? 'Realized ' : 'Est. Net '}
                    {itemNet >= 0 ? '+' : '-'}${Math.abs(itemNet).toFixed(2)}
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
