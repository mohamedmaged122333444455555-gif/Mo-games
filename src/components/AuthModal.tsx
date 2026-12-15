import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AtSign,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  UserPlus,
  X,
} from 'lucide-react';
import type { Language, PublicUserProfile } from '../types/game.ts';
import { USERNAME_LIMITS, validateUsername } from '../lib/accountLogic.ts';
import {
  checkUsernameAvailability,
  loginWithAccount,
  registerAccount,
  updateAccountUsername,
} from '../lib/apiClient.ts';
import { UI_COPY } from '../lib/i18n.ts';

export type AuthModalMode = 'login' | 'register' | 'choose_username';

interface AuthModalProps {
  open: boolean;
  initialMode?: AuthModalMode;
  lang: Language;
  googleBusy?: boolean;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onAuthenticated: (user: PublicUserProfile, options?: { needsUsername?: boolean }) => void;
}

export function GoogleLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
      />
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.1 0 10 0 12s.6 3.9 1.6 5.6l3.7-2.8z"
      />
      <path
        fill="#34A853"
        d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 19.9 7.4 23 12 23z"
      />
    </svg>
  );
}

export function AuthModal({
  open,
  initialMode = 'login',
  lang,
  googleBusy = false,
  onClose,
  onGoogleSignIn,
  onAuthenticated,
}: AuthModalProps) {
  const t = UI_COPY[lang];
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [usernameCheckState, setUsernameCheckState] = useState<{
    status: 'idle' | 'checking' | 'available' | 'taken' | 'invalid';
    message?: string;
  }>({ status: 'idle' });

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
    }
  }, [open, initialMode]);

  // Debounced live username availability & lookalike similarity check
  useEffect(() => {
    if (!open || (mode !== 'register' && mode !== 'choose_username')) {
      return;
    }

    const trimmed = username.trim();
    if (!trimmed) {
      setUsernameCheckState({ status: 'idle' });
      return;
    }

    const local = validateUsername(trimmed);
    if (!local.valid) {
      const msg =
        local.reason === 'reserved' ? t.authUsernameReserved : t.authUsernameInvalid;
      setUsernameCheckState({ status: 'invalid', message: msg });
      return;
    }

    let cancelled = false;
    setUsernameCheckState({ status: 'checking', message: t.authUsernameChecking });
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(local.normalized)
        .then((res) => {
          if (cancelled) return;
          if (!res.valid) {
            setUsernameCheckState({
              status: 'invalid',
              message:
                res.reason === 'reserved'
                  ? t.authUsernameReserved
                  : t.authUsernameInvalid,
            });
            return;
          }
          if (res.available) {
            setUsernameCheckState({
              status: 'available',
              message: `${t.authUsernameAvailable} (@${res.normalized})`,
            });
          } else {
            setUsernameCheckState({
              status: 'taken',
              message:
                res.conflictType === 'similar'
                  ? t.authUsernameTakenSimilar
                  : t.authUsernameTakenExact,
            });
          }
        })
        .catch(() => {
          if (!cancelled) setUsernameCheckState({ status: 'idle' });
        });
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    open,
    mode,
    username,
    t.authUsernameAvailable,
    t.authUsernameChecking,
    t.authUsernameInvalid,
    t.authUsernameReserved,
    t.authUsernameTakenExact,
    t.authUsernameTakenSimilar,
  ]);

  if (!open) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await loginWithAccount({
        identifier: identifier.trim(),
        password,
      });
      onAuthenticated(session.user, { needsUsername: !session.user.username });
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const localCheck = validateUsername(username);
    if (!localCheck.valid) {
      setError(
        localCheck.reason === 'reserved'
          ? t.authUsernameReserved
          : t.authUsernameInvalid
      );
      return;
    }

    if (password.length < USERNAME_LIMITS.MIN_PASSWORD_LENGTH) {
      setError(t.authPasswordMinHint);
      return;
    }

    if (password !== confirmPassword) {
      setError(t.authConfirmPasswordMismatch);
      return;
    }

    setSubmitting(true);
    try {
      const session = await registerAccount({
        username: localCheck.normalized,
        email: email.trim(),
        password,
        displayName: displayName.trim() || undefined,
      });
      onAuthenticated(session.user, { needsUsername: false });
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChooseUsernameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const localCheck = validateUsername(username);
    if (!localCheck.valid) {
      setError(
        localCheck.reason === 'reserved'
          ? t.authUsernameReserved
          : t.authUsernameInvalid
      );
      return;
    }

    setSubmitting(true);
    try {
      const session = await updateAccountUsername(localCheck.normalized);
      onAuthenticated(session.user, { needsUsername: false });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save username');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      data-testid="auth-modal"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="max-w-md w-full rounded-2xl bg-[#111722] border border-white/10 shadow-2xl overflow-hidden my-auto">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 id="auth-modal-title" className="text-base sm:text-lg font-bold text-slate-50 truncate">
              {mode === 'choose_username'
                ? t.authModalUsernameTitle
                : mode === 'register'
                  ? t.authModalRegisterTitle
                  : t.authModalLoginTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closePreview}
            className="p-2 min-h-[38px] min-w-[38px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {mode !== 'choose_username' && (
            <>
              {/* Mode switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#090C12] border border-white/8">
                <button
                  type="button"
                  data-testid="auth-tab-login"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`min-h-[38px] rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t.authTabLogin}
                </button>
                <button
                  type="button"
                  data-testid="auth-tab-register"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`min-h-[38px] rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    mode === 'register'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t.authTabRegister}
                </button>
              </div>

              {/* Google Sign-In */}
              <button
                type="button"
                data-testid="auth-google-btn"
                disabled={googleBusy || submitting}
                onClick={() => void onGoogleSignIn()}
                className="w-full min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold text-sm inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <GoogleLogo className="w-4 h-4 shrink-0" />
                <span>{googleBusy ? t.loading : t.authGoogleBtn}</span>
              </button>

              <div className="flex items-center gap-3 text-xs text-slate-500">
                <span className="h-px flex-1 bg-white/8" />
                <span>{t.authOrAccountDivider}</span>
                <span className="h-px flex-1 bg-white/8" />
              </div>
            </>
          )}

          {error && (
            <div
              role="alert"
              data-testid="auth-error-banner"
              className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs sm:text-sm text-rose-200 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="auth-login-identifier" className="block text-xs font-semibold text-slate-200">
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
                    id="auth-login-identifier"
                    data-testid="auth-login-identifier"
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
                <label htmlFor="auth-login-password" className="block text-xs font-semibold text-slate-200">
                  {t.passwordLabel}
                </label>
                <div className="relative">
                  <Lock
                    className={`w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                      lang === 'ar' ? 'right-3' : 'left-3'
                    }`}
                    aria-hidden="true"
                  />
                  <input
                    id="auth-login-password"
                    data-testid="auth-login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    className={`w-full min-h-[42px] rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100 ${
                      lang === 'ar' ? 'pr-9 pl-3' : 'pl-9 pr-3'
                    }`}
                  />
                </div>
              </div>

              <button
                type="submit"
                data-testid="auth-login-submit"
                disabled={submitting || googleBusy}
                className="w-full min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
              >
                {submitting ? t.loading : t.loginSubmit}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="auth-register-username" className="block text-xs font-semibold text-slate-200">
                  {t.authUsernameLabel}
                </label>
                <div className="relative">
                  <AtSign
                    className={`w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                      lang === 'ar' ? 'right-3' : 'left-3'
                    }`}
                    aria-hidden="true"
                  />
                  <input
                    id="auth-register-username"
                    data-testid="auth-register-username"
                    type="text"
                    dir="ltr"
                    required
                    maxLength={USERNAME_LIMITS.MAX_LENGTH}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={t.authUsernamePlaceholder}
                    className={`w-full min-h-[42px] rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100 ${
                      lang === 'ar' ? 'pr-9 pl-3' : 'pl-9 pr-3'
                    }`}
                  />
                </div>
                {usernameCheckState.status !== 'idle' ? (
                  <p
                    data-testid="username-availability-status"
                    className={`text-[11px] flex items-center gap-1.5 ${
                      usernameCheckState.status === 'available'
                        ? 'text-emerald-400'
                        : usernameCheckState.status === 'checking'
                          ? 'text-slate-400'
                          : 'text-rose-300'
                    }`}
                  >
                    {usernameCheckState.status === 'checking' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : usernameCheckState.status === 'available' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{usernameCheckState.message}</span>
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400">{t.authUsernameHint}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-register-displayname" className="block text-xs font-semibold text-slate-200">
                  {t.authDisplayNameLabel}
                </label>
                <input
                  id="auth-register-displayname"
                  data-testid="auth-register-displayname"
                  type="text"
                  dir="auto"
                  maxLength={USERNAME_LIMITS.MAX_DISPLAY_NAME_LENGTH}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t.authDisplayNamePlaceholder}
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-register-email" className="block text-xs font-semibold text-slate-200">
                  {t.authEmailLabel}
                </label>
                <div className="relative">
                  <Mail
                    className={`w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                      lang === 'ar' ? 'right-3' : 'left-3'
                    }`}
                    aria-hidden="true"
                  />
                  <input
                    id="auth-register-email"
                    data-testid="auth-register-email"
                    type="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.authEmailPlaceholder}
                    className={`w-full min-h-[42px] rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100 ${
                      lang === 'ar' ? 'pr-9 pl-3' : 'pl-9 pr-3'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="auth-register-password" className="block text-xs font-semibold text-slate-200">
                    {t.passwordLabel}
                  </label>
                  <input
                    id="auth-register-password"
                    data-testid="auth-register-password"
                    type="password"
                    required
                    minLength={USERNAME_LIMITS.MIN_PASSWORD_LENGTH}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="auth-register-confirm" className="block text-xs font-semibold text-slate-200">
                    {t.confirmPasswordLabel}
                  </label>
                  <input
                    id="auth-register-confirm"
                    data-testid="auth-register-confirm"
                    type="password"
                    required
                    minLength={USERNAME_LIMITS.MIN_PASSWORD_LENGTH}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                data-testid="auth-register-submit"
                disabled={
                  submitting ||
                  googleBusy ||
                  usernameCheckState.status === 'taken' ||
                  usernameCheckState.status === 'invalid'
                }
                className="w-full min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{submitting ? t.loading : t.authCreateAccountBtn}</span>
              </button>
            </form>
          )}

          {mode === 'choose_username' && (
            <form onSubmit={handleChooseUsernameSubmit} className="space-y-4">
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {t.authModalUsernameDesc}
              </p>
              <div className="space-y-1.5">
                <label htmlFor="auth-choose-username" className="block text-xs font-semibold text-slate-200">
                  {t.authUsernameLabel}
                </label>
                <div className="relative">
                  <AtSign
                    className={`w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                      lang === 'ar' ? 'right-3' : 'left-3'
                    }`}
                    aria-hidden="true"
                  />
                  <input
                    id="auth-choose-username"
                    data-testid="auth-choose-username-input"
                    type="text"
                    dir="ltr"
                    required
                    maxLength={USERNAME_LIMITS.MAX_LENGTH}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={t.authUsernamePlaceholder}
                    className={`w-full min-h-[42px] rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100 ${
                      lang === 'ar' ? 'pr-9 pl-3' : 'pl-9 pr-3'
                    }`}
                  />
                </div>
                {usernameCheckState.status !== 'idle' ? (
                  <p
                    data-testid="username-availability-status"
                    className={`text-[11px] flex items-center gap-1.5 ${
                      usernameCheckState.status === 'available'
                        ? 'text-emerald-400'
                        : usernameCheckState.status === 'checking'
                          ? 'text-slate-400'
                          : 'text-rose-300'
                    }`}
                  >
                    {usernameCheckState.status === 'checking' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : usernameCheckState.status === 'available' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{usernameCheckState.message}</span>
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400">{t.authUsernameHint}</p>
                )}
              </div>

              <button
                type="submit"
                data-testid="auth-choose-username-submit"
                disabled={
                  submitting ||
                  usernameCheckState.status === 'taken' ||
                  usernameCheckState.status === 'invalid'
                }
                className="w-full min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
              >
                {submitting ? t.loading : t.authSaveUsernameBtn}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
