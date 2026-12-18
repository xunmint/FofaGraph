import React, { useState } from 'react';
import {
  Activity,
  Bot,
  ChevronDown,
  Download,
  FolderPlus,
  Network,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { useGraphStore } from '../store/useGraphStore';

export const TopBar: React.FC = () => {
  const {
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    selectWorkspace,
    createWorkspace,
    loadDemoWorkspace,
    deleteWorkspace,
    settings,
    account,
    setSeedModalOpen,
    openAutoPivotModal,
    setSettingsModalOpen,
    setExportModalOpen,
    setAuditModalOpen,
  } = useGraphStore();

  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);
  const [creatingWs, setCreatingWs] = useState(false);
  const [newWsName, setNewWsName] = useState('');

  const handleCreateWs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    await createWorkspace(newWsName.trim());
    setNewWsName('');
    setCreatingWs(false);
    setWsDropdownOpen(false);
  };

  return (
    <header className="h-14 shrink-0 bg-panel border-b border-slate-800/90 px-4 flex items-center justify-between gap-3 z-30">
      {/* Left: Brand & Workspace Switcher */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <Network className="w-4.5 h-4.5 text-slate-950" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-wide text-white flex items-center gap-1.5">
              <span>FofaGraph</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                v0.4
              </span>
            </div>
            <div className="text-[10px] text-slate-400 hidden sm:block">FOFA 关联图谱与基础设施溯源</div>
          </div>
        </div>

        <div className="w-px h-6 bg-slate-800" />

        {/* Workspace Dropdown */}
        <div className="relative">
          <button
            onClick={() => setWsDropdownOpen((v) => !v)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface hover:bg-slate-800 border border-slate-700/80 text-xs text-slate-200 max-w-[260px] transition"
          >
            <span className="truncate font-medium">
              {activeWorkspace ? activeWorkspace.name : '选择或新建项目'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          {wsDropdownOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setWsDropdownOpen(false)} />
              <div className="absolute left-0 mt-1.5 w-80 bg-panel border border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden">
                <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">溯源项目空间 ({workspaces.length})</span>
                  <button
                    onClick={() => setCreatingWs((v) => !v)}
                    className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    新建项目
                  </button>
                </div>

                {creatingWs && (
                  <form onSubmit={handleCreateWs} className="p-2.5 border-b border-slate-800 bg-slate-900/60 flex gap-2">
                    <input
                      autoFocus
                      value={newWsName}
                      onChange={(e) => setNewWsName(e.target.value)}
                      placeholder="输入项目名称..."
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs"
                    >
                      创建
                    </button>
                  </form>
                )}

                <div className="max-h-64 overflow-y-auto divide-y divide-slate-800/60">
                  {workspaces.map((ws) => (
                    <div
                      key={ws.id}
                      className={`px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition ${
                        ws.id === activeWorkspaceId ? 'bg-cyan-500/10' : 'hover:bg-slate-800/60'
                      }`}
                      onClick={() => {
                        selectWorkspace(ws.id);
                        setWsDropdownOpen(false);
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-200 truncate">{ws.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {ws.node_count} 实体 · {ws.edge_count} 关联
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteWorkspace(ws.id);
                        }}
                        className="p-1 text-slate-500 hover:text-rose-400 rounded"
                        title="删除项目"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Center: Quick Actions */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => openAutoPivotModal(null)}
          disabled={!activeWorkspaceId}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 disabled:opacity-40 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/25 transition"
          title="输入一个目标或基于当前画布，自动多跳防爆扩线"
        >
          <Bot className="w-4 h-4" />
          <span>一键自动溯源</span>
        </button>

        <button
          onClick={() => setSeedModalOpen(true)}
          disabled={!activeWorkspaceId}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface hover:bg-slate-800 border border-slate-700 disabled:opacity-40 text-slate-100 font-medium text-xs transition"
        >
          <Plus className="w-3.5 h-3.5 text-cyan-400" />
          <span>新增种子</span>
        </button>

        <button
          onClick={loadDemoWorkspace}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface hover:bg-slate-800 border border-slate-700 text-xs text-amber-300 transition"
          title="创建一份离线仿真溯源案例，无需 FOFA API Key"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden md:inline">演示案例</span>
        </button>
      </div>

      {/* Right: FOFA Account Quota, Audit, Export, Settings */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setSettingsModalOpen(true)}
          className={`hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition ${
            account
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : settings?.fofa_api_key_configured
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
          }`}
          title="点击配置 FOFA API Base URL 与 Key"
        >
          <Zap className="w-3.5 h-3.5" />
          {account ? (
            <span>
              {account.username || account.email || 'FOFA 已连接'}
              {typeof account.fofa_point === 'number' ? ` · ${account.fofa_point} F点` : ''}
            </span>
          ) : settings?.fofa_api_key_configured ? (
            <span>Key 已配置</span>
          ) : (
            <span>未配置 FOFA Key</span>
          )}
        </button>

        <button
          onClick={() => setAuditModalOpen(true)}
          className="p-2 rounded-lg bg-surface hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-cyan-300 transition"
          title="API 审计日志与缓存管理"
        >
          <Activity className="w-4 h-4" />
        </button>

        <button
          onClick={() => setExportModalOpen(true)}
          disabled={!activeWorkspaceId}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface hover:bg-slate-800 border border-slate-700/80 text-xs text-slate-200 disabled:opacity-40 transition"
          title="导出 PNG、GraphML、JSON 与 Markdown 溯源报告"
        >
          <Download className="w-3.5 h-3.5 text-cyan-400" />
          <span className="hidden sm:inline">导出报告</span>
        </button>

        <button
          onClick={() => setSettingsModalOpen(true)}
          className="p-2 rounded-lg bg-surface hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-cyan-300 transition"
          title="FOFA API 与缓存设置"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
