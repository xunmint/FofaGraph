import React, { useState } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import { useT } from '../i18n';
import { useAuthStore } from '../store/useAuthStore';
import { useGraphStore } from '../store/useGraphStore';

export const ChangePasswordModal: React.FC = () => {
  const { t } = useT();
  const { passwordModalOpen, setPasswordModalOpen, changePassword } = useAuthStore();
  const { notify } = useGraphStore();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!passwordModalOpen) return null;

  const handleClose = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
    setPasswordModalOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError(t('errNewPassShort'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('errNewPassMismatch'));
      return;
    }
    setSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      notify('success', t('passUpdatedToast'));
      handleClose();
    } catch (err: any) {
      setError(err?.message || t('errLoginFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm bg-[#111115] border border-white/[0.1] rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-zinc-300" />
            <h3 className="text-sm font-semibold text-zinc-100">{t('changePassTitle')}</h3>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1.5">{t('currentPass')}</label>
            <input
              type="password"
              autoFocus
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-9 bg-zinc-950 border border-white/[0.1] focus:border-white/[0.28] rounded-lg px-3 text-xs text-zinc-100 focus:outline-none transition"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 mb-1.5">{t('newPass')}</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-9 bg-zinc-950 border border-white/[0.1] focus:border-white/[0.28] rounded-lg px-3 text-xs text-zinc-100 focus:outline-none transition"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 mb-1.5">{t('confirmNewPass')}</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-9 bg-zinc-950 border border-white/[0.1] focus:border-white/[0.28] rounded-lg px-3 text-xs text-zinc-100 focus:outline-none transition"
            />
          </div>

          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="h-8 px-3.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06] transition"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-8 px-4 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs flex items-center gap-1.5 transition"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {t('updatePass')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
