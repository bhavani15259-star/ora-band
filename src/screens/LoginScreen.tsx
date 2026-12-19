import React from 'react';
import { Icon } from '../components/Icon';
import { SafeImage } from '../components/SafeImage';

const HERO_IMAGE =
  'https://lh3.googleusercontent.com/aida/ALJJyrCO6lGPtmH3Edf-0Hn8sNbCmuEXXypuDkhXJgsGR4cjhdKOMQ_oZ0hYDwOvI_pB8O6cGkSMFEzBmCmhNRslPxbDeSuwTHBwiYRR6bgtcjrMztxPSZ7s_pk0ZxHtFsPvhRmjJtuWGAX98Oy2c6XLYk8aoxbuxBT8Aa5xVw-4B5hMG6YGz1eCQwdUG-WRZ1dvgRER4ErICoyWDT_7ZAgBaq9QM8_dTYIwCf8CaELdO5NA58dFaHM5QfK6';

interface LoginScreenProps {
  onGoogleSignIn: () => void;
  isSigningIn: boolean;
  errorMessage: string | null;
  onOpenInstall: () => void;
  showInstallButton: boolean;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onGoogleSignIn,
  isSigningIn,
  errorMessage,
  onOpenInstall,
  showInstallButton,
}) => {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-surface p-page-mobile md:p-page-desktop">
      <main className="flex-1 flex items-center justify-center py-8">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Desktop Brand Context Panel */}
          <section className="hidden lg:flex lg:col-span-6 flex-col gap-6 pr-6">
            <div className="inline-flex items-center gap-3">
              <div className="w-11 h-11 rounded-lg bg-primary text-on-primary flex items-center justify-center font-headline text-headline-md">
                OB
              </div>
              <span className="font-headline text-headline-lg text-on-surface tracking-tight">
                ORA BAND
              </span>
            </div>
            <h1 className="font-headline text-display-md text-on-surface text-balance">
              Electronics retail &amp; B2B shop management
            </h1>
            <p className="font-body text-body-lg text-on-surface-variant text-pretty max-w-md">
              Browse electronics, place retail &amp; GST business orders, track invoices/returns, and manage inventory.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2 max-w-md">
              <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-3.5 flex items-start gap-2.5">
                <Icon name="receipt_long" className="text-[20px] text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="font-label text-label-md text-on-surface">GST Invoicing</p>
                  <p className="font-body text-body-sm text-on-surface-variant">Retail &amp; B2B tax bills</p>
                </div>
              </div>
              <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-3.5 flex items-start gap-2.5">
                <Icon name="inventory_2" className="text-[20px] text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="font-label text-label-md text-on-surface">Live Stock</p>
                  <p className="font-body text-body-sm text-on-surface-variant">Role-safe inventory</p>
                </div>
              </div>
            </div>
            <div className="max-w-md rounded-xl overflow-hidden border border-outline-variant bg-surface-container-lowest">
              <SafeImage
                src={HERO_IMAGE}
                alt="ORA BAND thermal relief wearable"
                fallbackIcon="watch"
                className="w-full h-44 border-0"
              />
            </div>
          </section>

          {/* Centered Login Card */}
          <section className="lg:col-span-6 w-full max-w-md mx-auto">
            <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 sm:p-8 flex flex-col gap-6">
              <div className="flex flex-col items-center text-center gap-3">
                <div className="w-12 h-12 rounded-lg bg-primary text-on-primary flex items-center justify-center font-headline text-headline-md">
                  OB
                </div>
                <div>
                  <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface tracking-tight">
                    ORA BAND
                  </h2>
                  <p className="font-body text-body-md text-on-surface-variant mt-2 text-pretty">
                    Browse electronics, place retail &amp; GST business orders, track invoices/returns, and manage inventory.
                  </p>
                </div>
              </div>

              {/* Single Auth Action: Google Sign-In ONLY */}
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  id="google-signin-btn"
                  disabled={isSigningIn}
                  onClick={onGoogleSignIn}
                  className="w-full min-h-[48px] px-4 py-3 rounded-lg bg-surface-container-lowest border border-outline-variant hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 flex items-center justify-center gap-3 transition-colors disabled:opacity-60"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                  </svg>
                  <span className="font-label text-label-lg text-on-surface">
                    {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
                  </span>
                </button>

                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-lg bg-error-container border border-error p-3.5 flex items-start gap-2.5 text-on-error-container"
                  >
                    <Icon name="error" className="text-[20px] shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="font-label text-label-md">Sign-in failed</p>
                      <p className="font-body text-body-sm mt-0.5 break-words">{errorMessage}</p>
                    </div>
                  </div>
                )}
              </div>

              <p className="font-body text-body-sm text-on-surface-variant text-center border-t border-outline-variant pt-4">
                New Google accounts join as <strong className="font-semibold text-on-surface">User</strong> automatically. Access is managed securely.
              </p>
            </div>

            {showInstallButton && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={onOpenInstall}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors"
                >
                  <Icon name="install_mobile" className="text-[18px] text-primary" />
                  <span className="font-label text-label-md">Install app for quick access</span>
                </button>
              </div>
            )}
          </section>
        </div>
      </main>

      <footer className="text-center py-2">
        <p className="font-body text-body-sm text-on-surface-variant">
          ORA BAND Electronics Retail &amp; B2B Management
        </p>
      </footer>
    </div>
  );
};
