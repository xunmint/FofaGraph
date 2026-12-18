import React, { useState } from 'react';
import {
  Activity,
  ChevronDown,
  Download,
  FolderPlus,
  Globe,
  Lock,
  LogOut,
  Plus,
  Settings,
  Trash2,
  User,
  Workflow,
} from 'lucide-react';
import { IS_STATIC_DEMO } from '../api/client';
import { useT } from '../i18n';
import { useAuthStore } from '../store/useAuthStore';
import { useGraphStore } from '../store/useGraphStore';

export const TopBar: React.FC = () => {
  const { locale, toggleLocale, t } = useT();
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

  const { user, logout, setPasswordModalOpen } = useAuthStore();
  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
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
              {activeWorkspace ? activeWorkspace.name : t('selectProject')}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          </button>

          {wsDropdownOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setWsDropdownOpen(false)} />
              <div className="absolute left-0 mt-1.5 w-72 bg-[#121216] border border-white/[0.1] rounded-xl shadow-2xl z-50 overflow-hidden">
                <div className="px-3 py-2 border-b border-white/[0.07] flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-400">
                    {t('projectsCount', { count: workspaces.length })}
                  </span>
                  <button
                    onClick={() => setCreatingWs((v) => !v)}
                    className="text-[11px] text-zinc-200 hover:text-white flex items-center gap-1"
                  >
                    <FolderPlus className="w-3 h-3" />
                    {t('newProject')}
                  </button>
                </div>

                {creatingWs && (
                  <form onSubmit={handleCreateWs} className="p-2 border-b border-white/[0.07] bg-white/[0.02] flex gap-1.5">
                    <input
                      autoFocus
                      value={newWsName}
                      onChange={(e) => setNewWsName(e.target.value)}
                      placeholder={t('projectNamePlaceholder')}
                      className="flex-1 bg-zinc-950 border border-white/[0.1] rounded-md px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs"
                    >
                      {t('create')}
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
                          {t('entitiesEdges', { nodes: ws.node_count, edges: ws.edge_count })}
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteWorkspace(ws.id);
                        }}
                        className="p-1 text-zinc-600 hover:text-rose-400 rounded transition"
                        title={t('deleteProject')}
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
          title={t('autoPivotTip')}
        >
          <Workflow className="w-3.5 h-3.5" />
          <span>{t('autoPivotBtn')}</span>
        </button>

        <button
          onClick={() => setSeedModalOpen(true)}
          disabled={!activeWorkspaceId}
          className="flex items-center gap-1 h-7 px-2.5 rounded-md bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] disabled:opacity-40 text-zinc-200 font-medium text-xs transition"
        >
          <Plus className="w-3.5 h-3.5 text-zinc-400" />
          <span>{t('addSeedBtn')}</span>
        </button>

        <button
          onClick={startLiveDemoPlayback}
          className="h-7 px-2.5 rounded-md hover:bg-white/[0.06] text-xs text-zinc-400 hover:text-zinc-200 transition hidden md:inline-flex items-center"
          title={t('demoTip')}
        >
          {t('demoBtn')}
        </button>
      </div>

      {/* Right: Subtle Status, Language Toggle, Utility Icons & Account */}
      <div className="flex items-center gap-1">
        <button
          onClick={() => setSettingsModalOpen(true)}
          className="hidden lg:flex items-center gap-2 h-7 px-2.5 rounded-md hover:bg-white/[0.05] text-xs text-zinc-400 hover:text-zinc-200 transition mr-0.5"
          title={t('settingsTip')}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              account ? 'bg-emerald-400' : settings?.fofa_api_key_configured ? 'bg-amber-400' : 'bg-zinc-600'
            }`}
          />
          <span className="tabular-nums">
            {IS_STATIC_DEMO
              ? 'Online Demo'
              : account
              ? `${account.username || 'FOFA'}${typeof account.fofa_point === 'number' ? ` · ${account.fofa_point} F` : ''}`
              : settings?.fofa_api_key_configured
              ? t('apiConfigured')
              : t('apiDisconnected')}
          </span>
        </button>

        {/* Language Toggle */}
        <button
          onClick={toggleLocale}
          className="h-7 px-2 rounded-md hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100 flex items-center gap-1 transition"
          title={locale === 'zh' ? 'Switch to English' : '切换为中文'}
        >
          <Globe className="w-3.5 h-3.5" />
          <span className="font-mono text-[11px]">{locale === 'zh' ? 'EN' : '中'}</span>
        </button>

        <button
          onClick={() => setAuditModalOpen(true)}
          className="h-7 w-7 rounded-md hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition"
          title={t('auditTip')}
        >
          <Activity className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={() => setExportModalOpen(true)}
          disabled={!activeWorkspaceId}
          className="h-7 px-2.5 rounded-md hover:bg-white/[0.06] disabled:opacity-40 text-xs text-zinc-300 hover:text-white flex items-center gap-1.5 transition"
          title={t('exportTip')}
        >
          <Download className="w-3.5 h-3.5 text-zinc-400" />
          <span className="hidden sm:inline">{t('exportBtn')}</span>
        </button>

        <button
          onClick={() => setSettingsModalOpen(true)}
          className="h-7 w-7 rounded-md hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition"
          title={t('settingsTip')}
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        {/* User Account Menu */}
        {user && !IS_STATIC_DEMO && (
          <div className="relative ml-0.5">
            <button
              onClick={() => setUserMenuOpen((v) => !v)}
              className="h-7 px-2 rounded-md hover:bg-white/[0.06] text-xs text-zinc-300 hover:text-white flex items-center gap-1.5 transition"
              title={user.username}
            >
              <span className="w-5 h-5 rounded-full bg-white/[0.1] border border-white/[0.12] text-[10px] font-semibold text-zinc-100 flex items-center justify-center uppercase">
                {user.username.slice(0, 1)}
              </span>
              <span className="hidden xl:inline max-w-[80px] truncate">{user.username}</span>
            </button>

            {userMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
                <div className="absolute right-0 mt-1.5 w-44 bg-[#121216] border border-white/[0.1] rounded-xl shadow-2xl z-50 overflow-hidden py-1">
                  <div className="px-3 py-2 border-b border-white/[0.07]">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100 truncate">
                      <User className="w-3 h-3 text-zinc-400 shrink-0" />
                      <span className="truncate">{user.username}</span>
                    </div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">{t('adminAccount')}</div>
                  </div>
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      setPasswordModalOpen(true);
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs text-zinc-300 hover:text-white hover:bg-white/[0.06] flex items-center gap-2 transition"
                  >
                    <Lock className="w-3.5 h-3.5 text-zinc-400" />
                    {t('changePassword')}
                  </button>
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 flex items-center gap-2 transition"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {t('logout')}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
