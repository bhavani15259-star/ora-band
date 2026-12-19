import React from 'react';
import { Icon } from '../components/Icon';

interface DisabledAccountScreenProps {
  email: string;
  onSignOut: () => void;
}

export const DisabledAccountScreen: React.FC<DisabledAccountScreenProps> = ({
  email,
  onSignOut,
}) => (
  <div className="min-h-screen flex items-center justify-center bg-surface p-page-mobile md:p-page-desktop">
    <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-xl p-6 sm:p-8 flex flex-col items-center text-center gap-4">
      <div className="w-12 h-12 rounded-full bg-error-container text-on-error-container flex items-center justify-center">
        <Icon name="block" className="text-[28px]" />
      </div>
      <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
        Account Disabled
      </h1>
      <p className="font-body text-body-md text-on-surface-variant">
        Access for <strong className="text-on-surface">{email}</strong> has been disabled by an administrator. Please contact your shop admin if you believe this is a mistake.
      </p>
      <button
        type="button"
        onClick={onSignOut}
        className="w-full min-h-[44px] px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-primary-dark font-label text-label-lg transition-colors"
      >
        Sign out
      </button>
    </div>
  </div>
);
