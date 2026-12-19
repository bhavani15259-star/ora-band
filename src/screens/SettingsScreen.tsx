import React, { useEffect, useState } from 'react';
import { ShopSettings, UserProfile } from '../types';
import { saveShopSettings, seedSampleDataIdempotent } from '../lib/firestoreService';
import { SHEETS_SCOPES } from '../lib/firebase';
import { SYNC_TABS } from '../lib/sheetsSync';
import { formatDateTime } from '../utils/format';
import { Icon } from '../components/Icon';

interface SettingsScreenProps {
  settings: ShopSettings;
  currentUser: UserProfile;
  sheetsConnected: boolean;
  sheetsSyncing: boolean;
  sheetsError: string | null;
  onConnectSheets: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onDisconnectSheets: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  currentUser,
  sheetsConnected,
  sheetsSyncing,
  sheetsError,
  onConnectSheets,
  onSyncNow,
  onDisconnectSheets,
}) => {
  const [form, setForm] = useState<ShopSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [seedMsg, setSeedMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    try {
      await saveShopSettings(form, currentUser.email);
      setSaveMsg({ type: 'ok', text: 'Shop settings saved to Firestore.' });
    } catch (err) {
      setSaveMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    setSeedMsg(null);
    try {
      const res = await seedSampleDataIdempotent(currentUser);
      setSeedMsg({ type: 'ok', text: res.message });
    } catch (err) {
      setSeedMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Seed loader failed.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const sheetUrl = settings.spreadsheetId
    ? `https://docs.google.com/spreadsheets/d/${settings.spreadsheetId}`
    : '';

  return (
    <div className="flex flex-col gap-section min-w-0">
      <div className="min-w-0">
        <h1 className="font-headline text-headline-lg text-on-surface">Settings &amp; Sync</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          Configure store invoicing, approval thresholds, sample catalog seeding, and live Google Sheets sync.
        </p>
      </div>

      {/* Shop Configuration */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-4 min-w-0">
        <div className="flex items-center gap-2">
          <Icon name="store" className="text-[22px] text-primary" />
          <h2 className="font-headline text-title-md text-on-surface">Shop Configuration</h2>
        </div>

        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="set-shop-name" className="font-label text-label-md text-on-surface">
              Shop name
            </label>
            <input
              id="set-shop-name"
              type="text"
              required
              value={form.shopName}
              onChange={(e) => setForm((f) => ({ ...f, shopName: e.target.value }))}
              className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="set-owner-name" className="font-label text-label-md text-on-surface">
              Owner name
            </label>
            <input
              id="set-owner-name"
              type="text"
              value={form.ownerName || ''}
              onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))}
              className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="set-owner-email" className="font-label text-label-md text-on-surface">
              Owner email
            </label>
            <input
              id="set-owner-email"
              type="email"
              required
              value={form.ownerEmail}
              onChange={(e) => setForm((f) => ({ ...f, ownerEmail: e.target.value }))}
              className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="set-gstin" className="font-label text-label-md text-on-surface">
              Shop GSTIN
            </label>
            <input
              id="set-gstin"
              type="text"
              value={form.gstin || ''}
              onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
              placeholder="29AABCO1234F1Z2"
              className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="md:col-span-2 flex flex-col gap-1.5">
            <label htmlFor="set-address" className="font-label text-label-md text-on-surface">
              Store address
            </label>
            <input
              id="set-address"
              type="text"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="set-gst-rate" className="font-label text-label-md text-on-surface">
              GST Rate (%)
            </label>
            <input
              id="set-gst-rate"
              type="number"
              min={0}
              max={100}
              required
              value={form.gstRate}
              onChange={(e) => setForm((f) => ({ ...f, gstRate: Number(e.target.value) }))}
              className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="set-threshold" className="font-label text-label-md text-on-surface">
              Approval Threshold (₹)
            </label>
            <input
              id="set-threshold"
              type="number"
              min={0}
              required
              value={form.approvalThreshold}
              onChange={(e) =>
                setForm((f) => ({ ...f, approvalThreshold: Number(e.target.value) }))
              }
              className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            {saveMsg ? (
              <p
                role="status"
                className={`font-body text-body-sm ${
                  saveMsg.type === 'ok' ? 'text-success' : 'text-error'
                }`}
              >
                {saveMsg.text}
              </p>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 rounded bg-primary text-on-primary hover:bg-primary-dark disabled:opacity-60 font-label text-label-md transition-colors self-start sm:self-auto"
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </section>

      {/* Google Sheets & Drive Sync (Admin only) */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon name="table_chart" className="text-[22px] text-primary" />
            <h2 className="font-headline text-title-md text-on-surface">Google Sheets &amp; Drive Sync</h2>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label text-label-sm self-start sm:self-auto ${
              sheetsConnected
                ? 'bg-success-container text-on-success-container'
                : 'bg-surface-container-low border border-outline-variant text-on-surface-variant'
            }`}
          >
            <Icon
              name={sheetsConnected ? 'cloud_done' : 'cloud_off'}
              className="text-[14px]"
            />
            <span>{sheetsConnected ? 'Connected' : 'Disconnected'}</span>
          </span>
        </div>

        <p className="font-body text-body-sm text-on-surface-variant">
          Automatically creates or updates your <strong className="text-on-surface">&ldquo;ORA BAND Data&rdquo;</strong> spreadsheet directly from your browser using your Google session. Changes auto-sync while this app stays open. The access token is held in memory only.
        </p>

        {sheetsError && (
          <div
            role="alert"
            className="rounded-lg bg-warning-container border border-warning p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-on-warning-container"
          >
            <div className="flex items-start gap-2 min-w-0">
              <Icon name="warning" className="text-[18px] shrink-0 mt-0.5" />
              <p className="font-body text-body-sm">{sheetsError}</p>
            </div>
            <button
              type="button"
              onClick={onConnectSheets}
              className="min-h-[38px] px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm whitespace-nowrap self-start sm:self-auto"
            >
              Reconnect Google Sheet
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {!sheetsConnected ? (
            <button
              type="button"
              disabled={sheetsSyncing}
              onClick={onConnectSheets}
              className="min-h-[44px] px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-dark disabled:opacity-60 font-label text-label-md inline-flex items-center gap-2"
            >
              <Icon name="add_link" className="text-[18px]" />
              <span>{sheetsSyncing ? 'Connecting...' : 'Connect Google Sheet'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={sheetsSyncing}
                onClick={onSyncNow}
                className="min-h-[44px] px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-dark disabled:opacity-60 font-label text-label-md inline-flex items-center gap-2"
              >
                <Icon name="sync" className="text-[18px]" />
                <span>{sheetsSyncing ? 'Syncing...' : 'Sync now'}</span>
              </button>
              <button
                type="button"
                onClick={onConnectSheets}
                className="min-h-[44px] px-4 py-2 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low font-label text-label-md text-on-surface"
              >
                Reconnect
              </button>
              <button
                type="button"
                onClick={onDisconnectSheets}
                className="min-h-[44px] px-4 py-2 rounded border border-outline-variant bg-surface-container-lowest hover:bg-error-container font-label text-label-md text-error"
              >
                Disconnect session
              </button>
            </>
          )}

          {sheetUrl && (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container font-label text-label-md text-primary inline-flex items-center gap-1.5"
            >
              <span>Open Sheet</span>
              <Icon name="open_in_new" className="text-[16px]" />
            </a>
          )}
        </div>

        <div className="rounded-lg bg-surface-container-low border border-outline-variant p-3.5 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">
              Spreadsheet ID:{' '}
              <code className="font-mono text-on-surface">
                {settings.spreadsheetId || 'Will be created on first connect'}
              </code>
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              Last synced: {settings.lastSyncedAt ? formatDateTime(settings.lastSyncedAt) : 'Never'}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SYNC_TABS.map((tab) => (
              <span
                key={tab}
                className="px-2 py-0.5 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-on-surface"
              >
                {tab}
              </span>
            ))}
          </div>
        </div>

        <details className="rounded-lg border border-outline-variant px-3.5 py-2.5">
          <summary className="cursor-pointer font-label text-label-md text-on-surface-variant hover:text-on-surface">
            Exact Google OAuth permissions requested
          </summary>
          <ul className="mt-2.5 flex flex-col gap-1.5 font-body text-body-sm text-on-surface-variant list-disc list-inside">
            {SHEETS_SCOPES.map((scope) => (
              <li key={scope}>
                <code className="font-mono text-xs text-on-surface break-all">{scope}</code>
              </li>
            ))}
          </ul>
          <p className="mt-2 font-body text-body-sm text-on-surface-variant">
            No API secrets or Apps Script code are embedded in this app. Users tab always uses headers:{' '}
            <code className="font-mono text-xs text-on-surface">
              Email, Name, Role, Status, Assigned_Region, Created_At
            </code>.
          </p>
        </details>
      </section>

      {/* Sample Seed Data Loader (Idempotent) */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-3 min-w-0">
        <div className="flex items-center gap-2">
          <Icon name="dataset" className="text-[22px] text-primary" />
          <h2 className="font-headline text-title-md text-on-surface">Idempotent Seed Loader</h2>
        </div>
        <p className="font-body text-body-sm text-on-surface-variant">
          Populates sample catalog products (<code className="font-mono text-xs">P1–P6</code>), 2 retail and 2 business customers, 3 sample orders, 1 credit note, and 1 pending approval only if your Products collection is empty.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeed}
            className="min-h-[44px] px-4 py-2 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low disabled:opacity-60 font-label text-label-md text-on-surface inline-flex items-center gap-2"
          >
            <Icon name="download_for_offline" className="text-[18px] text-primary" />
            <span>{seeding ? 'Checking & seeding...' : 'Load sample data'}</span>
          </button>

          {seedMsg && (
            <p
              role="status"
              className={`font-body text-body-sm ${
                seedMsg.type === 'ok' ? 'text-success' : 'text-error'
              }`}
            >
              {seedMsg.text}
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
