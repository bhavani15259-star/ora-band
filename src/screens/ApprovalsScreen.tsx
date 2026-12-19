import React, { useState } from 'react';
import { Approval, UserProfile } from '../types';
import { decideApprovalTransaction } from '../lib/firestoreService';
import { formatDateTime, formatINR } from '../utils/format';
import { Icon } from '../components/Icon';

interface ApprovalsScreenProps {
  approvals: Approval[];
  currentUser: UserProfile;
  ownerEmail: string;
}

type ApprovalFilter = 'pending' | 'approved' | 'rejected' | 'all';

export const ApprovalsScreen: React.FC<ApprovalsScreenProps> = ({
  approvals,
  currentUser,
  ownerEmail,
}) => {
  const [filter, setFilter] = useState<ApprovalFilter>('pending');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const pendingCount = approvals.filter((a) => a.status === 'pending').length;

  const filtered = approvals
    .filter((a) => (filter === 'all' ? true : a.status === filter))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const handleDecision = async (approval: Approval, decision: 'approved' | 'rejected') => {
    setBusyId(approval.id);
    setFeedback(null);
    try {
      await decideApprovalTransaction(
        approval.id,
        decision,
        notes[approval.id] || '',
        currentUser
      );
      setFeedback({
        type: 'ok',
        text: `${approval.type === 'order' ? 'Order' : 'Stock'} request ${approval.summaryTitle || approval.refId} marked ${decision}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to process approval.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-section min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
        <div className="min-w-0">
          <h1 className="font-headline text-headline-lg text-on-surface">Approvals Queue</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Review high-value orders and stock additions atomically before stock updates.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-surface-container-low border border-outline-variant self-start sm:self-auto">
          {(
            [
              { id: 'pending', label: `Pending (${pendingCount})` },
              { id: 'approved', label: 'Approved' },
              { id: 'rejected', label: 'Rejected' },
              { id: 'all', label: 'All' },
            ] as { id: ApprovalFilter; label: string }[]
          ).map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                aria-pressed={active}
                className={`min-h-[36px] px-3 py-1 rounded font-label text-label-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 border font-body text-body-sm ${
            feedback.type === 'ok'
              ? 'bg-success-container border-success text-on-success-container'
              : 'bg-error-container border-error text-on-error-container'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-8 text-center">
          <Icon name="task_alt" className="text-[36px] text-on-surface-variant mx-auto" />
          <p className="font-headline text-title-md text-on-surface mt-2">
            No {filter === 'all' ? '' : filter} requests
          </p>
          <p className="font-body text-body-sm text-on-surface-variant mt-1">
            Requests requiring Admin sign-off appear here in real time.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 min-w-0">
          {filtered.map((apr) => {
            const isPending = apr.status === 'pending';
            const isBusy = busyId === apr.id;

            return (
              <article
                key={apr.id}
                className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-4 min-w-0"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                        apr.type === 'order'
                          ? 'bg-info-container text-on-info-container'
                          : 'bg-primary-soft text-on-primary-soft'
                      }`}
                    >
                      <Icon
                        name={apr.type === 'order' ? 'receipt_long' : 'inventory_2'}
                        className="text-[20px]"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-headline text-title-md text-on-surface">
                          {apr.summaryTitle || apr.refId}
                        </h2>
                        <span className="px-2 py-0.5 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface-variant capitalize">
                          {apr.type}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-label-sm capitalize ${
                            apr.status === 'approved'
                              ? 'bg-success-container text-on-success-container'
                              : apr.status === 'pending'
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-error-container text-on-error-container'
                          }`}
                        >
                          {apr.status}
                        </span>
                      </div>
                      <p className="font-body text-body-md text-on-surface-variant mt-1">
                        {apr.summaryDetail || `Reference ID: ${apr.refId}`}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant mt-1">
                        Requested by <strong className="text-on-surface">{apr.requestedByName || apr.requestedBy}</strong>
                        {apr.createdAt ? ` · ${formatDateTime(apr.createdAt)}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <p className="font-label text-label-sm text-on-surface-variant">Amount / Value</p>
                    <p className="font-headline text-kpi-sm text-on-surface tabular-nums">
                      {formatINR(apr.amount)}
                    </p>
                  </div>
                </div>

                {isPending ? (
                  <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center pt-3 border-t border-outline-variant">
                    <input
                      type="text"
                      value={notes[apr.id] || ''}
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [apr.id]: e.target.value }))
                      }
                      placeholder="Optional decision note (recorded in ActivityLog)"
                      aria-label={`Decision note for ${apr.summaryTitle || apr.refId}`}
                      className="flex-1 min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDecision(apr, 'approved')}
                        className="flex-1 md:flex-none min-h-[44px] px-4 py-2 rounded bg-success text-on-success hover:opacity-90 disabled:opacity-60 font-label text-label-md inline-flex items-center justify-center gap-1.5"
                      >
                        <Icon name="check" className="text-[18px]" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDecision(apr, 'rejected')}
                        className="flex-1 md:flex-none min-h-[44px] px-4 py-2 rounded bg-error text-on-error hover:opacity-90 disabled:opacity-60 font-label text-label-md inline-flex items-center justify-center gap-1.5"
                      >
                        <Icon name="close" className="text-[18px]" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-outline-variant font-body text-body-sm text-on-surface-variant flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>
                      Decided <strong className="text-on-surface">{apr.status}</strong>
                      {apr.decidedAt ? ` on ${formatDateTime(apr.decidedAt)}` : ''}
                    </span>
                    {apr.decisionNote && <span>Note: &ldquo;{apr.decisionNote}&rdquo;</span>}
                  </div>
                )}

                {/* Expandable Notification Preview (Explicit simulation label) */}
                <details className="rounded-lg bg-surface-container-low border border-outline-variant px-3.5 py-2.5">
                  <summary className="cursor-pointer font-label text-label-md text-on-surface-variant hover:text-on-surface">
                    Notification Preview — Simulation, no email sent
                  </summary>
                  <div className="mt-2.5 pt-2.5 border-t border-outline-variant font-body text-body-sm text-on-surface-variant flex flex-col gap-1">
                    <p>
                      <strong className="text-on-surface">To:</strong> {ownerEmail}
                    </p>
                    <p>
                      <strong className="text-on-surface">Subject:</strong> [ORA BAND] {apr.type === 'order' ? 'Order' : 'Stock'} Approval {apr.status.toUpperCase()}: {apr.summaryTitle || apr.refId}
                    </p>
                    <p className="mt-1">
                      Request for <strong>{apr.summaryTitle || apr.refId}</strong> valued at{' '}
                      <strong>{formatINR(apr.amount)}</strong> submitted by{' '}
                      {apr.requestedByName || apr.requestedBy} is currently{' '}
                      <strong>{apr.status}</strong>. This preview is a simulation — no external email is sent.
                    </p>
                  </div>
                </details>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
