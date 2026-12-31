import React from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

interface InstallSheetProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isIOS: boolean;
  onInstall: () => Promise<boolean>;
}

export const InstallSheet: React.FC<InstallSheetProps> = ({
  open,
  onClose,
  isInstallable,
  isIOS,
  onInstall,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-sheet-title"
    >
      <div className="w-full max-w-md bg-[#F6F5F1] border border-[#E5E2D9] rounded-t-3xl sm:rounded-2xl p-6 space-y-5 safe-bottom shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#B84A27]">Standalone Mobile App</p>
            <h3 id="install-sheet-title" className="font-serif text-2xl text-[#111111] mt-0.5">
              Add ChezScan to Home Screen
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white border border-[#E5E2D9] text-[#111111] hover:border-[#111111]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#5F5D57] leading-relaxed">
          Launch Chez Thrift Scanner full-screen in thrift stores with instant camera intake,
          offline Vault tracking, and automatic sample-data fallback in poor signal aisles.
        </p>

        {isInstallable ? (
          <button
            type="button"
            onClick={async () => {
              const accepted = await onInstall();
              if (accepted) onClose();
            }}
            className="w-full min-h-[48px] rounded-xl bg-[#111111] text-[#F6F5F1] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#2A2A2A] transition-colors"
          >
            <Download className="w-4 h-4" />
            Install ChezScan Now
          </button>
        ) : (
          <div className="space-y-3">
            <div className="bg-white border border-[#E5E2D9] rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#111111]">
                <Share className="w-4 h-4 text-[#B84A27]" />
                <span>iPhone &amp; iPad (Safari)</span>
              </div>
              <ol className="text-xs text-[#5F5D57] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>Open this link in Safari on iOS.</li>
                <li>Tap the Share icon at the bottom of the screen.</li>
                <li>Scroll down and tap <strong className="text-[#111111]">Add to Home Screen</strong>.</li>
                <li>Tap <strong className="text-[#111111]">Add</strong> to launch standalone as ChezScan.</li>
              </ol>
            </div>

            {!isIOS && (
              <div className="bg-white border border-[#E5E2D9] rounded-xl p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111111]">
                  <Smartphone className="w-4 h-4 text-[#B84A27]" />
                  <span>Android Chrome &amp; Desktop</span>
                </div>
                <p className="text-xs text-[#5F5D57] leading-relaxed">
                  Open the browser menu and select <strong className="text-[#111111]">Install App</strong> or{' '}
                  <strong className="text-[#111111]">Add to Home screen</strong>.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
