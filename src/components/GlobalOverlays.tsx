import React, { useState } from 'react';
import QRCode from 'qrcode';
import { Icon } from './Icon';
import { QrCodeDisplay } from './QrCodeDisplay';

interface ShareAppModalProps {
  open: boolean;
  onClose: () => void;
  appUrl: string;
}

export const ShareAppModal: React.FC<ShareAppModalProps> = ({ open, onClose, appUrl }) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadPng = async () => {
    try {
      const dataUrl = await QRCode.toDataURL(appUrl, {
        width: 512,
        margin: 2,
        color: { dark: '#171C22', light: '#FFFFFF' },
      });
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = 'ora-band-qr.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // Ignore if canvas export fails
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-qr-heading"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col items-center text-center gap-4 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex items-center justify-between gap-2">
          <h2 id="share-qr-heading" className="font-headline text-headline-md text-on-surface">
            Share ORA BAND
          </h2>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm">
              All roles
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share dialog"
              className="w-9 h-9 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low"
            >
              <Icon name="close" className="text-[20px]" />
            </button>
          </div>
        </div>

        <div
          className="w-44 h-44 rounded-xl border border-outline-variant bg-surface-container-lowest p-3 flex items-center justify-center"
          aria-label="QR code of current page URL"
        >
          <QrCodeDisplay value={appUrl} size={160} label="ORA BAND QR Code" />
        </div>

        <input
          type="text"
          readOnly
          value={appUrl}
          aria-label="Current app URL"
          className="w-full min-h-[44px] rounded bg-surface-container-low border border-outline-variant px-3 text-body-sm text-on-surface text-center"
        />

        <div className="w-full grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="min-h-[44px] px-3 py-2 rounded bg-primary text-on-primary hover:bg-primary-dark font-label text-label-md transition-colors"
          >
            Download QR (PNG)
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[44px] px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-md transition-colors"
          >
            {copied ? 'Link copied' : 'Copy link'}
          </button>
        </div>

        <p className="font-body text-body-sm text-on-surface-variant">
          Generated securely in your browser.
        </p>
      </div>
    </div>
  );
};

interface InstallAppModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isIOS: boolean;
  onTriggerNativeInstall: () => Promise<boolean>;
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({
  open,
  onClose,
  isInstallable,
  isIOS,
  onTriggerNativeInstall,
}) => {
  const [installStatus, setInstallStatus] = useState<string | null>(null);

  if (!open) return null;

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await onTriggerNativeInstall();
      setInstallStatus(accepted ? 'Installed! Check your home screen.' : 'Prompt dismissed — you can install anytime from the browser menu.');
      if (accepted) {
        onClose();
      }
    } else {
      setInstallStatus('Use your browser menu ("Install app" or "Add to Home Screen") to finish installing.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-app-heading"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary text-on-primary flex items-center justify-center font-headline text-label-lg shrink-0">
              OB
            </div>
            <div>
              <h2 id="install-app-heading" className="font-headline text-headline-md text-on-surface">
                Install ORA BAND
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Add to your home screen for offline shell access.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install dialog"
            className="w-9 h-9 rounded flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low shrink-0"
          >
            <Icon name="close" className="text-[20px]" />
          </button>
        </div>

        {!isIOS && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="w-full min-h-[44px] px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-primary-dark font-label text-label-lg inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Icon name="install_desktop" className="text-[20px]" />
            <span>{isInstallable ? 'Install app' : 'Show install steps'}</span>
          </button>
        )}

        {installStatus && (
          <p className="font-body text-body-sm text-on-surface-variant text-center">{installStatus}</p>
        )}

        <details open={isIOS || !isInstallable} className="rounded-lg bg-surface-container-low border border-outline-variant p-4">
          <summary className="cursor-pointer font-label text-label-md text-on-surface">
            On iPhone: tap Share, then Add to Home Screen
          </summary>
          <ol className="mt-3 flex flex-col gap-2.5 text-body-sm text-on-surface-variant">
            <li className="flex items-center gap-2.5">
              <Icon name="ios_share" className="text-[18px] text-primary shrink-0" />
              <span>
                1. Tap the <strong className="text-on-surface">Share</strong> button in Safari&apos;s toolbar.
              </span>
            </li>
            <li className="flex items-center gap-2.5">
              <Icon name="add_box" className="text-[18px] text-primary shrink-0" />
              <span>
                2. Scroll down and tap <strong className="text-on-surface">Add to Home Screen</strong>.
              </span>
            </li>
          </ol>
        </details>
      </div>
    </div>
  );
};

interface OfflineBannerProps {
  visible: boolean;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({ visible }) => {
  if (!visible) return null;

  return (
    <div
      role="status"
      className="w-full bg-warning-container border-b border-warning px-4 md:px-6 py-2.5 flex items-center justify-center gap-2 text-on-warning-container"
    >
      <Icon name="wifi_off" className="text-[18px] shrink-0" />
      <p className="font-label text-label-md text-center">
        You are offline — showing cached app shell. Live sign-in and database updates require an internet connection.
      </p>
    </div>
  );
};
