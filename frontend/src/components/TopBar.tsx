import React, { useState } from 'react';
import {
  Activity,
  ChevronDown,
  Download,
  FolderPlus,
  Plus,
  Settings,
  Trash2,
  Workflow,
} from 'lucide-react';
import { useGraphStore } from '../store/useGraphStore';

export const TopBar: React.FC = () => {
  const {
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    selectWorkspace,
    createWorkspace,
    startLiveDemoPlayback,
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
    <header className="h-12 shrink-0 bg-panel border-b border-white/[0.07] px-3.5 flex items-center justify-between gap-3 z-30">
      {/* Left: Minimal Brand & Workspace Breadcrumb */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 shrink-0 pr-1">
          <div className="w-6 h-6 rounded-md bg-zinc-100 text-zinc-950 flex items-center justify-center">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="5" r="2.5" />
              <circle cx="6" cy="18" r="2.5" />
              <circle cx="18" cy="18" r="2.5" />
              <path d="M10.7 7.2 7.2 15.7" />
              <path d="M13.3 7.2 16.8 15.7" />
              <path d="M8.5 18h7" />
            </svg>
          </div>
          <span className="text-[13px] font-semibold tracking-tight text-zinc-100">FofaGraph</span>
          <span className="text-[11px] font-mono text-zinc-500">0.4</span>
        </div>

        <span className="text-zinc-700 select-none">/</span>

        {/* Workspace Switcher */}
        <div className="relative">
          <button
            onClick={() => setWsDropdownOpen((v) => !v)}
            className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-white/[0.06] text-[13px] text-zinc-200 max-w-[240px] transition"
          >
            <span className="truncate font-medium">
              {activeWorkspace ? activeWorkspace.name : '选择项目'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          </button>

          {wsDropdownOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setWsDropdownOpen(false)} />
              <div className="absolute left-0 mt-1.5 w-72 bg-[#121216] border border-white/[0.1] rounded-xl shadow-2xl z-50 overflow-hidden">
                <div className="px-3 py-2 border-b border-white/[0.07] flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-400">项目空间 ({workspaces.length})</span>
                  <button
                    onClick={() => setCreatingWs((v) => !v)}
                    className="text-[11px] text-zinc-200 hover:text-white flex items-center gap-1"
                  >
                    <FolderPlus className="w-3 h-3" />
                    新建
                  </button>
                </div>

                {creatingWs && (
                  <form onSubmit={handleCreateWs} className="p-2 border-b border-white/[0.07] bg-white/[0.02] flex gap-1.5">
                    <input
                      autoFocus
                      value={newWsName}
                      onChange={(e) => setNewWsName(e.target.value)}
                      placeholder="输入项目名称…"
                      className="flex-1 bg-zinc-950 border border-white/[0.1] rounded-md px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs"
                    >
                      创建
                    </button>
                  </form>
                )}

                <div className="max-h-64 overflow-y-auto py-1">
                  {workspaces.map((ws) => (
                    <div
                      key={ws.id}
                      className={`mx-1 px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 cursor-pointer transition ${
                        ws.id === activeWorkspaceId ? 'bg-white/[0.08] text-white' : 'text-zinc-300 hover:bg-white/[0.04]'
                      }`}
                      onClick={() => {
                        selectWorkspace(ws.id);
                        setWsDropdownOpen(false);
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{ws.name}</div>
                        <div className="text-[11px] text-zinc-500 tabular-nums">
                          {ws.node_count} 实体 · {ws.edge_count} 关联
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteWorkspace(ws.id);
                        }}
                        className="p-1 text-zinc-600 hover:text-rose-400 rounded transition"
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

      {/* Center: Clean Primary & Secondary Actions */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => openAutoPivotModal(null)}
          disabled={!activeWorkspaceId}
          className="flex items-center gap-1.5 h-7 px-3 rounded-md bg-zinc-100 hover:bg-white disabled:opacity-40 text-zinc-950 font-medium text-xs transition"
          title="输入一个目标或基于当前画布，自动多跳防爆扩线"
        >
          <Workflow className="w-3.5 h-3.5" />
          <span>自动溯源</span>
        </button>

        <button
          onClick={() => setSeedModalOpen(true)}
          disabled={!activeWorkspaceId}
          className="flex items-center gap-1 h-7 px-2.5 rounded-md bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] disabled:opacity-40 text-zinc-200 font-medium text-xs transition"
        >
          <Plus className="w-3.5 h-3.5 text-zinc-400" />
          <span>新增种子</span>
        </button>

        <button
          onClick={startLiveDemoPlayback}
          className="h-7 px-2.5 rounded-md hover:bg-white/[0.06] text-xs text-zinc-400 hover:text-zinc-200 transition hidden md:inline-flex items-center"
          title="实时回放 6 阶段全自动多跳溯源过程（无需 FOFA API Key）"
        >
          演示案例
        </button>
      </div>

      {/* Right: Subtle Status & Utility Icons */}
      <div className="flex items-center gap-1">
        <button
          onClick={() => setSettingsModalOpen(true)}
          className="hidden lg:flex items-center gap-2 h-7 px-2.5 rounded-md hover:bg-white/[0.05] text-xs text-zinc-400 hover:text-zinc-200 transition mr-1"
          title="点击配置 FOFA API"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              account ? 'bg-emerald-400' : settings?.fofa_api_key_configured ? 'bg-amber-400' : 'bg-zinc-600'
            }`}
          />
          <span className="tabular-nums">
            {account
              ? `${account.username || 'FOFA'}${typeof account.fofa_point === 'number' ? ` · ${account.fofa_point} F` : ''}`
              : settings?.fofa_api_key_configured
              ? 'API 已配置'
              : '未连接 API'}
          </span>
        </button>

        <button
          onClick={() => setAuditModalOpen(true)}
          className="h-7 w-7 rounded-md hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition"
          title="API 审计日志与缓存"
        >
          <Activity className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => setExportModalOpen(true)}
          disabled={!activeWorkspaceId}
          className="h-7 px-2.5 rounded-md hover:bg-white/[0.06] disabled:opacity-40 text-xs text-zinc-300 hover:text-white flex items-center gap-1.5 transition"
          title="导出 PNG / GraphML / Markdown 报告"
        >
          <Download className="w-3.5 h-3.5 text-zinc-400" />
          <span className="hidden sm:inline">导出</span>
        </button>

        <button
          onClick={() => setSettingsModalOpen(true)}
          className="h-7 w-7 rounded-md hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition"
          title="设置"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
