import React, { useState } from 'react';
import { Eye, EyeOff, Globe, Loader2, Lock, User } from 'lucide-react';
import { useT } from '../i18n';
import { useAuthStore } from '../store/useAuthStore';

export const LoginPage: React.FC = () => {
  const { locale, toggleLocale, t } = useT();
  const { initialized, setupAdmin, login } = useAuthStore();

  const [username, setUsername] = useState(initialized ? '' : 'admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmedUser = username.trim();
    if (trimmedUser.length < 2) {
      setError(t('errUserShort'));
      return;
    }
    if (password.length < 6) {
      setError(t('errPassShort'));
      return;
    }
    if (!initialized && password !== confirmPassword) {
      setError(t('errPassMismatch'));
      return;
    }

    setSubmitting(true);
    try {
      if (!initialized) {
        await setupAdmin(trimmedUser, password);
      } else {
        await login(trimmedUser, password);
      }
    } catch (err: any) {
      setError(err?.message || (initialized ? t('errLoginFailed') : t('errSetupFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-screen w-screen graph-dot-grid flex flex-col items-center justify-center p-6 relative overflow-hidden">
      {/* Top-right Language Switcher */}
      <button
        onClick={toggleLocale}
        className="absolute top-4 right-5 h-7 px-2.5 rounded-md bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-zinc-300 hover:text-white flex items-center gap-1.5 transition"
      >
        <Globe className="w-3.5 h-3.5 text-zinc-400" />
        <span className="font-mono text-[11px]">{locale === 'zh' ? 'EN' : '中文'}</span>
      </button>

      <div className="w-full max-w-[360px]">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-7">
          <div className="w-10 h-10 rounded-xl bg-zinc-100 text-zinc-950 flex items-center justify-center mb-3.5 shadow-lg shadow-white/5">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="5" r="2.5" />
              <circle cx="6" cy="18" r="2.5" />
              <circle cx="18" cy="18" r="2.5" />
              <path d="M10.7 7.2 7.2 15.7" />
              <path d="M13.3 7.2 16.8 15.7" />
              <path d="M8.5 18h7" />
            </svg>
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            {initialized ? t('loginTitle') : t('setupTitle')}
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            {initialized ? t('loginSubtitle') : t('setupSubtitle')}
          </p>
        </div>

        {/* Auth Card */}
        <form
          onSubmit={handleSubmit}
          className="bg-[#0e0e11]/95 backdrop-blur-md border border-white/[0.08] rounded-2xl p-6 shadow-2xl space-y-4"
        >
          <div>
            <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">{t('username')}</label>
            <div className="relative">
              <User className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full h-9 bg-zinc-950 border border-white/[0.1] focus:border-white/[0.28] rounded-lg pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">{t('password')}</label>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={initialized ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={initialized ? t('passwordPlaceholderLogin') : t('passwordPlaceholderSetup')}
                className="w-full h-9 bg-zinc-950 border border-white/[0.1] focus:border-white/[0.28] rounded-lg pl-9 pr-9 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {!initialized && (
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1.5">{t('confirmPassword')}</label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t('confirmPasswordPlaceholder')}
                  className="w-full h-9 bg-zinc-950 border border-white/[0.1] focus:border-white/[0.28] rounded-lg pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none transition"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-9 rounded-lg bg-zinc-100 hover:bg-white disabled:opacity-50 text-zinc-950 font-medium text-xs flex items-center justify-center gap-2 transition mt-1"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{initialized ? t('loginSubmit') : t('setupSubmit')}</span>
          </button>
        </form>

        <p className="text-center text-[11px] text-zinc-600 mt-5">{t('loginFooter')}</p>
      </div>
    </div>
  );
};
