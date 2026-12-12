import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Globe, KeyRound, Lock } from 'lucide-react';
import type { Language } from '../types/game.ts';
import type { AdminAuthStatus } from '../lib/apiClient.ts';
import {
  loginAdminWithPassword,
  setupAdminPassword,
} from '../lib/apiClient.ts';
import { UI_COPY } from '../lib/i18n.ts';

interface AdminAuthGateProps {
  lang: Language;
  authStatus: AdminAuthStatus;
  onToggleLang: () => void;
  onBackHome: () => void;
  onAuthenticated: () => void;
}

export function AdminAuthGate({
  lang,
  authStatus,
  onToggleLang,
  onBackHome,
  onAuthenticated,
}: AdminAuthGateProps) {
  const t = UI_COPY[lang];
  const isSetupMode = authStatus.mode === 'unconfigured';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;

  const handleSubmit = async (e: React.FormEvent) => {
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
        lang === 'ar'
          ? 'كلمتا المرور غير متطابقتين.'
          : 'Passwords do not match.'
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
    <div className="min-h-screen bg-[#090C12] text-slate-100 flex flex-col">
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
        <div className="max-w-md w-full rounded-2xl bg-[#111722] border border-white/10 p-6 sm:p-8 space-y-6">
          <div className="space-y-2 text-center">
            <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/25 text-amber-400 flex items-center justify-center mx-auto">
              {isSetupMode ? (
                <KeyRound className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Lock className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <h1 className="text-xl font-bold text-slate-50">
              {isSetupMode ? t.adminSetupTitle : t.adminAuthTitle}
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              {isSetupMode ? t.adminSetupDesc : t.adminLoginDesc}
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

          <form onSubmit={handleSubmit} className="space-y-4">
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
              className="w-full min-h-[44px] px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
            >
              {submitting
                ? t.loading
                : isSetupMode
                  ? t.setupSubmit
                  : t.loginSubmit}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
