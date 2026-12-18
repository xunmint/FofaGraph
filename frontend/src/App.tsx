import React, { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';
import { AuditModal } from './components/AuditModal';
import { AutoPivotModal } from './components/AutoPivotModal';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { ContextMenu } from './components/ContextMenu';
import { DemoPlayerDock } from './components/DemoPlayerDock';
import { ExportModal } from './components/ExportModal';
import { GraphCanvas } from './components/GraphCanvas';
import { InspectorDrawer } from './components/InspectorDrawer';
import { LeftSidebar } from './components/LeftSidebar';
import { LoginPage } from './components/LoginPage';
import { PivotGuardModal } from './components/PivotGuardModal';
import { SeedModal } from './components/SeedModal';
import { SettingsModal } from './components/SettingsModal';
import { TopBar } from './components/TopBar';
import { useT } from './i18n';
import { useAuthStore } from './store/useAuthStore';
import { useGraphStore } from './store/useGraphStore';

export const App: React.FC = () => {
  const { t } = useT();
  const { checking, user, checkAuth } = useAuthStore();
  const { initApp, toasts, dismissToast } = useGraphStore();

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (user) {
      initApp();
    }
  }, [user, initApp]);

  if (checking) {
    return (
      <div className="h-screen w-screen bg-canvas flex items-center justify-center text-zinc-400 gap-2 text-xs">
        <Loader2 className="w-4 h-4 animate-spin text-zinc-300" />
        <span>{t('checkingSession')}</span>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-canvas text-zinc-100 overflow-hidden">
      <TopBar />

      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <LeftSidebar />
        <GraphCanvas />
        <InspectorDrawer />
      </div>

      {/* Overlays & Modals */}
      <ContextMenu />
      <PivotGuardModal />
      <AutoPivotModal />
      <DemoPlayerDock />
      <SeedModal />
      <SettingsModal />
      <ExportModal />
      <AuditModal />
      <ChangePasswordModal />

      {/* Toast Notifications (top-right so they never overlap bottom-right progress docks) */}
      <div className="fixed top-14 right-4 z-[60] flex flex-col gap-2 max-w-md pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-2xl backdrop-blur-md text-xs ${
              t.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
                : t.type === 'warning'
                ? 'bg-amber-950/90 border-amber-500/40 text-amber-100'
                : t.type === 'error'
                ? 'bg-rose-950/90 border-rose-500/40 text-rose-100'
                : 'bg-[#121216]/95 border-white/[0.12] text-zinc-100'
            }`}
          >
            {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
            {t.type === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
            {t.type === 'error' && <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />}
            {t.type === 'info' && <Info className="w-4 h-4 text-zinc-300 shrink-0 mt-0.5" />}
            <span className="leading-relaxed">{t.message}</span>
            <button
              onClick={() => dismissToast(t.id)}
              className="p-0.5 text-zinc-400 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default App;
