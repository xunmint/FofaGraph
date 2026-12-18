import React, { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { AuditModal } from './components/AuditModal';
import { AutoPivotModal } from './components/AutoPivotModal';
import { ContextMenu } from './components/ContextMenu';
import { DemoPlayerDock } from './components/DemoPlayerDock';
import { ExportModal } from './components/ExportModal';
import { GraphCanvas } from './components/GraphCanvas';
import { InspectorDrawer } from './components/InspectorDrawer';
import { LeftSidebar } from './components/LeftSidebar';
import { PivotGuardModal } from './components/PivotGuardModal';
import { SeedModal } from './components/SeedModal';
import { SettingsModal } from './components/SettingsModal';
import { TopBar } from './components/TopBar';
import { useGraphStore } from './store/useGraphStore';

export const App: React.FC = () => {
  const { initApp, toasts, dismissToast } = useGraphStore();

  useEffect(() => {
    initApp();
  }, [initApp]);

  return (
    <div className="h-screen w-screen flex flex-col bg-canvas text-slate-100 overflow-hidden">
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

      {/* Toast Notifications (top-right so they never overlap bottom-right progress docks) */}
      <div className="fixed top-14 right-4 z-[60] flex flex-col gap-2 max-w-md pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-2xl backdrop-blur-md text-xs ${
              t.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-100'
                : t.type === 'warning'
                ? 'bg-amber-950/90 border-amber-500/50 text-amber-100'
                : t.type === 'error'
                ? 'bg-rose-950/90 border-rose-500/50 text-rose-100'
                : 'bg-slate-900/95 border-cyan-500/40 text-slate-100'
            }`}
          >
            {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
            {t.type === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
            {t.type === 'error' && <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />}
            {t.type === 'info' && <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />}
            <span className="leading-relaxed">{t.message}</span>
            <button
              onClick={() => dismissToast(t.id)}
              className="p-0.5 text-slate-400 hover:text-white shrink-0"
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
