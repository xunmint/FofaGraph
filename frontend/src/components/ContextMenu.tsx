import React from 'react';
import {
  Loader2,
  Route,
  ShieldAlert,
  Trash2,
  Workflow,
} from 'lucide-react';
import { useT } from '../i18n';
import { useGraphStore } from '../store/useGraphStore';
import { ENTITY_META } from '../types/graph';

export const ContextMenu: React.FC = () => {
  const { t } = useT();
  const {
    contextMenu,
    closeContextMenu,
    openPivotModal,
    openAutoPivotModal,
    handleNodePathClick,
    updateNodeLocalAndRemote,
    deleteNodeRemote,
  } = useGraphStore();

  if (!contextMenu.visible || !contextMenu.node) return null;

  const node = contextMenu.node;
  const meta = ENTITY_META[node.node_type];

  const left = Math.min(contextMenu.x, window.innerWidth - 300);
  const top = Math.min(contextMenu.y, window.innerHeight - 340);

  return (
    <>
      <div
        className="fixed inset-0 z-40"
        onClick={closeContextMenu}
        onContextMenu={(e) => {
          e.preventDefault();
          closeContextMenu();
        }}
      />
      <div
        className="fixed z-50 w-72 bg-[#121216]/95 backdrop-blur-md border border-white/[0.1] rounded-xl shadow-2xl overflow-hidden"
        style={{ left: Math.max(12, left), top: Math.max(12, top) }}
      >
        <div className="px-3 py-2 border-b border-white/[0.07]">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: meta.stroke }} />
            <span className="text-xs font-medium text-zinc-100 truncate">{node.label}</span>
          </div>
          {node.is_noise && (
            <div className="mt-1 text-[10px] text-amber-300 truncate">
              ⚠ {node.noise_reason || t('noiseMarkedDefault')}
            </div>
          )}
        </div>

        <div className="p-1 border-b border-white/[0.07]">
          <div className="px-2 py-1 text-[10px] font-medium text-zinc-500">{t('fofaPivot')}</div>

          {contextMenu.loading ? (
            <div className="px-2 py-3 flex items-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-300" />
              {t('loadingPivots')}
            </div>
          ) : contextMenu.options.length === 0 ? (
            <div className="px-2 py-2 text-xs text-zinc-500">{t('noPivots')}</div>
          ) : (
            <div className="space-y-0.5">
              {contextMenu.options.map((opt) => (
                <button
                  key={opt.action}
                  onClick={() => openPivotModal(node, opt)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] group transition"
                >
                  <div className="text-xs font-medium text-zinc-200 group-hover:text-white">
                    {opt.title}
                  </div>
                  <div className="text-[10px] text-zinc-500 font-mono truncate mt-0.5">{opt.query}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-1 space-y-0.5">
          <button
            onClick={() => openAutoPivotModal(node)}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-100 font-medium hover:bg-white/[0.07] transition"
          >
            <Workflow className="w-3.5 h-3.5 text-zinc-300" />
            <span>{t('autoExpandFromNode')}</span>
          </button>

          <button
            onClick={() => {
              closeContextMenu();
              handleNodePathClick(node.id);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-300 hover:text-white hover:bg-white/[0.06] transition"
          >
            <Route className="w-3.5 h-3.5 text-zinc-400" />
            <span>{t('setPathEndpoint')}</span>
          </button>

          <button
            onClick={() => {
              closeContextMenu();
              updateNodeLocalAndRemote(node.id, {
                is_noise: !node.is_noise,
                noise_reason: !node.is_noise ? t('noiseMarkedDefault') : '',
              });
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-300 hover:text-white hover:bg-white/[0.06] transition"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            <span>{node.is_noise ? t('unmarkNoise') : t('markNoise')}</span>
          </button>

          <button
            onClick={() => {
              closeContextMenu();
              deleteNodeRemote(node.id);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-rose-400 hover:bg-rose-500/10 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('deleteNode')}</span>
          </button>
        </div>
      </div>
    </>
  );
};
