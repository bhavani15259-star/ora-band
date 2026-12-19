import React, { useState } from 'react';
import {
  displayRoleLabel,
  PreAuthorizedWorker,
  PRIMARY_ADMIN_EMAIL,
  UserProfile,
  UserRole,
} from '../types';
import {
  addPreAuthorizedWorker,
  removePreAuthorizedWorker,
  updateUserAccount,
} from '../lib/firestoreService';
import { formatDisplayDate } from '../utils/format';
import { Icon } from '../components/Icon';

interface UsersScreenProps {
  users: UserProfile[];
  preAuthorizedWorkers: PreAuthorizedWorker[];
  currentUser: UserProfile;
}

export const UsersScreen: React.FC<UsersScreenProps> = ({
  users,
  preAuthorizedWorkers,
  currentUser,
}) => {
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRegion, setInviteRegion] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const handleAddInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteLoading(true);
    setFeedback(null);
    try {
      const created = await addPreAuthorizedWorker(inviteEmail, inviteRegion, currentUser);
      setFeedback({
        type: 'ok',
        text: `Pre-authorized ${created.email} as Worker. They will receive the Worker role on their first Google sign-in.`,
      });
      setInviteEmail('');
      setInviteRegion('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to pre-authorize worker.',
      });
    } finally {
      setInviteLoading(false);
    }
  };

  const handleRemoveInvite = async (email: string) => {
    setFeedback(null);
    try {
      await removePreAuthorizedWorker(email, currentUser);
      setFeedback({ type: 'ok', text: `Removed pre-authorized invite for ${email}.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not remove invite.',
      });
    }
  };

  const handleRoleChange = async (user: UserProfile, newRole: UserRole) => {
    setBusyUid(user.uid);
    setFeedback(null);
    try {
      await updateUserAccount(user, { role: newRole }, currentUser);
      setFeedback({
        type: 'ok',
        text: `Updated ${user.email} role to ${displayRoleLabel(newRole)}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to change role.',
      });
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleStatus = async (user: UserProfile) => {
    const nextStatus = user.status === 'active' ? 'disabled' : 'active';
    setBusyUid(user.uid);
    setFeedback(null);
    try {
      await updateUserAccount(user, { status: nextStatus }, currentUser);
      setFeedback({
        type: 'ok',
        text: `${user.email} is now ${nextStatus}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update account status.',
      });
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="flex flex-col gap-section min-w-0">
      <div className="min-w-0">
        <h1 className="font-headline text-headline-lg text-on-surface">Users Management</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          Manage access levels (Admin, Worker, User) and pre-authorize staff Gmail accounts.
        </p>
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

      {/* Pre-authorize Worker by Gmail */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-4 min-w-0">
        <div>
          <h2 className="font-headline text-title-md text-on-surface">Add Worker by Gmail</h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Saved in <code className="font-mono text-xs bg-surface-container-low px-1 py-0.5 rounded">preAuthorizedWorkers</code>. When this Google account signs in for the first time, it automatically receives the Worker role.
          </p>
        </div>

        <form onSubmit={handleAddInvite} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5 flex flex-col gap-1.5">
            <label htmlFor="invite-email" className="font-label text-label-md text-on-surface">
              Google email address
            </label>
            <input
              id="invite-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="worker@gmail.com"
              className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="md:col-span-4 flex flex-col gap-1.5">
            <label htmlFor="invite-region" className="font-label text-label-md text-on-surface">
              Assigned region (optional)
            </label>
            <input
              id="invite-region"
              type="text"
              value={inviteRegion}
              onChange={(e) => setInviteRegion(e.target.value)}
              placeholder="e.g. Bengaluru South"
              className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={inviteLoading}
              className="w-full min-h-[44px] px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-dark disabled:opacity-60 font-label text-label-md inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Icon name="person_add" className="text-[18px]" />
              <span>{inviteLoading ? 'Adding...' : 'Pre-authorize Worker'}</span>
            </button>
          </div>
        </form>

        {preAuthorizedWorkers.length > 0 && (
          <div className="pt-3 border-t border-outline-variant flex flex-col gap-2">
            <h3 className="font-label text-label-md text-on-surface-variant">
              Pending Pre-Authorized Workers ({preAuthorizedWorkers.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {preAuthorizedWorkers.map((inv) => (
                <div
                  key={inv.email}
                  className="rounded-lg bg-surface-container-low border border-outline-variant px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0"
                >
                  <div className="min-w-0">
                    <p className="font-label text-label-md text-on-surface truncate">{inv.email}</p>
                    <p className="font-body text-body-sm text-on-surface-variant truncate">
                      Worker{inv.assignedRegion ? ` · ${inv.assignedRegion}` : ''} · Added {formatDisplayDate(inv.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveInvite(inv.email)}
                    className="min-h-[36px] px-2.5 rounded border border-outline-variant text-error hover:bg-error-container font-label text-label-sm shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Active Accounts */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-3 min-w-0">
        <h2 className="font-headline text-title-md text-on-surface">Registered Accounts ({users.length})</h2>

        {/* Mobile Cards (<768px) */}
        <div className="flex flex-col gap-3 md:hidden">
          {users.map((u) => {
            const isPrimary = u.email.toLowerCase() === PRIMARY_ADMIN_EMAIL;
            const isSelf = u.uid === currentUser.uid;
            const roleLocked = isPrimary || isSelf || busyUid === u.uid;
            const statusLocked = isPrimary || busyUid === u.uid;

            return (
              <div
                key={u.uid}
                className="rounded-lg bg-surface-container-low border border-outline-variant p-3.5 flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="font-label text-label-lg text-on-surface truncate">
                      {u.name} {isSelf ? '(You)' : ''}
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant truncate">{u.email}</p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Joined {formatDisplayDate(u.createdAt)}
                      {u.assignedRegion ? ` · ${u.assignedRegion}` : ''}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full font-label text-label-sm shrink-0 ${
                      u.status === 'active'
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-error-container text-on-error-container'
                    }`}
                  >
                    {u.status}
                  </span>
                </div>

                {isPrimary && (
                  <p className="font-label text-label-sm text-primary inline-flex items-center gap-1">
                    <Icon name="verified_user" className="text-[16px]" />
                    <span>Primary Admin (locked)</span>
                  </p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <select
                    aria-label={`Role for ${u.email}`}
                    value={u.role}
                    disabled={roleLocked}
                    onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                    className="flex-1 min-h-[40px] rounded border border-outline bg-surface-container-lowest px-2.5 font-body text-body-sm text-on-surface disabled:opacity-60"
                  >
                    <option value="client">User</option>
                    <option value="worker">Worker</option>
                    <option value="admin">Admin</option>
                  </select>

                  <button
                    type="button"
                    disabled={statusLocked}
                    onClick={() => handleToggleStatus(u)}
                    className="min-h-[40px] px-3 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container text-on-surface disabled:opacity-50 font-label text-label-sm whitespace-nowrap"
                  >
                    {u.status === 'active' ? 'Disable' : 'Enable'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table (>=768px) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant text-on-surface-variant">
                <th className="py-2.5 pr-4 font-label text-label-sm uppercase tracking-wider">User</th>
                <th className="py-2.5 px-3 font-label text-label-sm uppercase tracking-wider">Region</th>
                <th className="py-2.5 px-3 font-label text-label-sm uppercase tracking-wider">Role</th>
                <th className="py-2.5 px-3 font-label text-label-sm uppercase tracking-wider">Status</th>
                <th className="py-2.5 px-3 font-label text-label-sm uppercase tracking-wider">Joined</th>
                <th className="py-2.5 pl-3 font-label text-label-sm uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {users.map((u) => {
                const isPrimary = u.email.toLowerCase() === PRIMARY_ADMIN_EMAIL;
                const isSelf = u.uid === currentUser.uid;
                const roleLocked = isPrimary || isSelf || busyUid === u.uid;
                const statusLocked = isPrimary || busyUid === u.uid;

                return (
                  <tr key={u.uid}>
                    <td className="py-3 pr-4 min-w-0">
                      <p className="font-label text-label-md text-on-surface">
                        {u.name} {isSelf && <span className="text-on-surface-variant">(You)</span>}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {u.email}{' '}
                        {isPrimary && (
                          <span className="ml-1 inline-flex items-center px-1.5 py-0.5 rounded-full bg-primary-soft text-on-primary-soft font-label text-[11px]">
                            Primary Admin
                          </span>
                        )}
                      </p>
                    </td>
                    <td className="py-3 px-3 font-body text-body-sm text-on-surface-variant">
                      {u.assignedRegion || '—'}
                    </td>
                    <td className="py-3 px-3">
                      <select
                        aria-label={`Role for ${u.email}`}
                        value={u.role}
                        disabled={roleLocked}
                        onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                        className="min-h-[38px] rounded border border-outline bg-surface-container-lowest px-2.5 font-body text-body-sm text-on-surface disabled:opacity-60"
                      >
                        <option value="client">User</option>
                        <option value="worker">Worker</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full font-label text-label-sm ${
                          u.status === 'active'
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-error-container text-on-error-container'
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-body text-body-sm text-on-surface-variant whitespace-nowrap">
                      {formatDisplayDate(u.createdAt)}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        disabled={statusLocked}
                        onClick={() => handleToggleStatus(u)}
                        className="min-h-[36px] px-3 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low text-on-surface disabled:opacity-50 font-label text-label-sm whitespace-nowrap"
                      >
                        {isPrimary ? 'Locked' : u.status === 'active' ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
