import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import type { Language, PublicUserProfile } from '../types/game.ts';
import type { AdminAuthStatus } from '../lib/apiClient.ts';
import {
  loginAdminWithPassword,
  loginWithAccount,
  mergeAccountWithAdminPassword,
  setupAdminPassword,
} from '../lib/apiClient.ts';
import { UI_COPY } from '../lib/i18n.ts';
import { GoogleLogo } from './AuthModal.tsx';

interface AdminAuthGateProps {
  lang: Language;
  authStatus: AdminAuthStatus;
  accountUser?: PublicUserProfile | null;
  googleBusy?: boolean;
  onToggleLang: () => void;
  onBackHome: () => void;
  onGoogleSignIn?: () => Promise<void>;
  onAccountAuthenticated?: (user: PublicUserProfile) => void;
  onLogoutAccount?: () => Promise<void>;
  onAuthenticated: () => void;
}

export function AdminAuthGate({
  lang,
  authStatus,
  accountUser,
  googleBusy = false,
  onToggleLang,
  onBackHome,
  onGoogleSignIn,
  onAccountAuthenticated,
  onLogoutAccount,
  onAuthenticated,
}: AdminAuthGateProps) {
  const t = UI_COPY[lang];
  const isSetupMode = authStatus.mode === 'unconfigured';

  const [identifier, setIdentifier] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showDirectAdminPassword, setShowDirectAdminPassword] = useState(isSetupMode);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;

  const handleAccountLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await loginWithAccount({
        identifier: identifier.trim(),
        password: accountPassword,
      });
      setAccountPassword('');
      onAccountAuthenticated?.(session.user);
      if (session.user.role === 'admin') {
        onAuthenticated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMergeAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError(
        lang === 'ar' ? 'يرجى إدخال كلمة مرور الإدارة.' : 'Admin password is required.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const session = await mergeAccountWithAdminPassword(password);
      setPassword('');
      onAccountAuthenticated?.(session.user);
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Merge failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDirectPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError(
        lang === 'ar'
          ? 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.'
          : 'Password must be at least 6 characters long.'
      );
      return;
    }

    if (isSetupMode && password !== confirmPassword) {
      setError(
        lang === 'ar' ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.'
      );
      return;
    }

    setSubmitting(true);
    try {
      if (isSetupMode) {
        await setupAdminPassword(password);
      } else {
        await loginAdminWithPassword(password);
      }
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="admin-auth-gate"
      className="min-h-screen bg-[#090C12] text-slate-100 flex flex-col"
    >
      <header className="h-16 border-b border-white/8 bg-[#090C12]/90">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#111722] hover:bg-[#171F2E] border border-white/10 text-xs sm:text-sm font-semibold text-slate-100 cursor-pointer"
          >
            <BackIcon className="w-4 h-4" aria-hidden="true" />
            <span>{t.playerBackHome}</span>
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            aria-label={t.switchLangLabel}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#111722] hover:bg-[#171F2E] border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>{t.switchLang}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#111722] border border-white/10 p-6 sm:p-8 space-y-5">
          <div className="space-y-2 text-center">
            <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/25 text-amber-400 flex items-center justify-center mx-auto">
              {isSetupMode ? (
                <KeyRound className="w-6 h-6" aria-hidden="true" />
              ) : accountUser ? (
                <ShieldCheck className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Lock className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <h1 className="text-xl font-bold text-slate-50">
              {isSetupMode
                ? t.adminSetupTitle
                : accountUser
                  ? t.authMergeAdminTitle
                  : t.adminAuthTitle}
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              {isSetupMode
                ? t.adminSetupDesc
                : accountUser
                  ? t.authMergeAdminDesc
                  : t.adminLoginDesc}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-200"
            >
              {error}
            </div>
          )}

          {/* Signed-in non-admin user: merge account or sign in with Google */}
          {!isSetupMode && accountUser && accountUser.role !== 'admin' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#090C12] border border-white/8 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-100 truncate">
                    {accountUser.username ? (
                      <span dir="ltr" className="inline-block">
                        @{accountUser.username}
                      </span>
                    ) : (
                      accountUser.displayName
                    )}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    <span dir="ltr" className="inline-block">
                      {accountUser.email}
                    </span>
                  </p>
                </div>
                {onLogoutAccount && (
                  <button
                    type="button"
                    onClick={() => void onLogoutAccount()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#171F2E] hover:bg-[#1E293B] text-xs font-semibold text-slate-300 cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.logoutBtn}</span>
                  </button>
                )}
              </div>

              {onGoogleSignIn && (
                <button
                  type="button"
                  data-testid="admin-google-signin-btn"
                  disabled={googleBusy || submitting}
                  onClick={() => void onGoogleSignIn()}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold text-sm inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                >
                  <GoogleLogo className="w-4 h-4 shrink-0" />
                  <span>{googleBusy ? t.loading : t.authGoogleBtn}</span>
                </button>
              )}

              <form onSubmit={handleMergeAdminSubmit} className="space-y-3 pt-1">
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-password"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    {t.passwordLabel}
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    required
                    className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                  />
                </div>
                <button
                  type="submit"
                  data-testid="admin-merge-submit-btn"
                  disabled={submitting || googleBusy}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                >
                  {submitting ? t.loading : t.authMergeAdminBtn}
                </button>
              </form>
            </div>
          )}

          {/* Signed-out state: Merged Google + Account Login + Direct Admin Password */}
          {!isSetupMode && !accountUser && (
            <div className="space-y-4">
              {onGoogleSignIn && (
                <button
                  type="button"
                  data-testid="admin-google-signin-btn"
                  disabled={googleBusy || submitting}
                  onClick={() => void onGoogleSignIn()}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold text-sm inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                >
                  <GoogleLogo className="w-4 h-4 shrink-0" />
                  <span>{googleBusy ? t.loading : t.authGoogleBtn}</span>
                </button>
              )}

              <div className="flex items-center gap-3 text-xs text-slate-500">
                <span className="h-px flex-1 bg-white/8" />
                <span>{t.authOrAccountDivider}</span>
                <span className="h-px flex-1 bg-white/8" />
              </div>

              <form onSubmit={handleAccountLogin} className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-account-identifier"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    {t.authIdentifierLabel}
                  </label>
                  <div className="relative">
                    <AtSign
                      className={`w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                        lang === 'ar' ? 'right-3' : 'left-3'
                      }`}
                      aria-hidden="true"
                    />
                    <input
                      id="admin-account-identifier"
                      data-testid="admin-account-identifier"
                      type="text"
                      dir="ltr"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={t.authIdentifierPlaceholder}
                      className={`w-full min-h-[42px] rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100 ${
                        lang === 'ar' ? 'pr-9 pl-3' : 'pl-9 pr-3'
                      }`}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-account-password"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    {t.passwordLabel}
                  </label>
                  <input
                    id="admin-account-password"
                    data-testid="admin-account-password"
                    type="password"
                    required
                    value={accountPassword}
                    onChange={(e) => setAccountPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    className="w-full min-h-[42px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                  />
                </div>
                <button
                  type="submit"
                  data-testid="admin-account-login-submit"
                  disabled={submitting || googleBusy}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                >
                  {submitting ? t.loading : t.loginSubmit}
                </button>
              </form>

              <div className="pt-1 border-t border-white/8">
                <button
                  type="button"
                  data-testid="toggle-direct-admin-password"
                  onClick={() => setShowDirectAdminPassword((prev) => !prev)}
                  className="w-full text-center text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer py-1"
                >
                  {t.authAdminDirectToggle}
                </button>
              </div>
            </div>
          )}

          {/* Direct admin password / first-time setup form */}
          {(isSetupMode || showDirectAdminPassword) && !accountUser && (
            <form onSubmit={handleDirectPasswordSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password"
                  className="block text-sm font-semibold text-slate-200"
                >
                  {t.passwordLabel}
                </label>
                <input
                  id="admin-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.passwordPlaceholder}
                  autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                  required
                  className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                />
              </div>

              {isSetupMode && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-password-confirm"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    {t.confirmPasswordLabel}
                  </label>
                  <input
                    id="admin-password-confirm"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    autoComplete="new-password"
                    required
                    className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] px-5 py-2.5 rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-amber-500/40 text-amber-300 font-bold text-sm transition-colors cursor-pointer"
              >
                {submitting
                  ? t.loading
                  : isSetupMode
                    ? t.setupSubmit
                    : t.loginSubmit}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
