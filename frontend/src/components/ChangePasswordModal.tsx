import React, { useState } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { useGraphStore } from '../store/useGraphStore';

export const ChangePasswordModal: React.FC = () => {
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
      setError('新密码长度至少 6 位字符');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致');
      return;
    }
    setSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      notify('success', '账户密码已更新，其余设备会话已自动失效');
      handleClose();
    } catch (err: any) {
      setError(err?.message || '修改密码失败');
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
            <h3 className="text-sm font-semibold text-zinc-100">修改登录密码</h3>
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
            <label className="block text-[11px] text-zinc-400 mb-1.5">当前密码</label>
            <input
              type="password"
              autoFocus
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-9 bg-zinc-950 border border-white/[0.1] focus:border-white/[0.28] rounded-lg px-3 text-xs text-zinc-100 focus:outline-none transition"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 mb-1.5">新密码（至少 6 位）</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-9 bg-zinc-950 border border-white/[0.1] focus:border-white/[0.28] rounded-lg px-3 text-xs text-zinc-100 focus:outline-none transition"
            />
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 mb-1.5">确认新密码</label>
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
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-8 px-4 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs flex items-center gap-1.5 transition"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              更新密码
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
