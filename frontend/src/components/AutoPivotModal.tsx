import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  Play,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useGraphStore } from '../store/useGraphStore';
import { ALL_NODE_TYPES, ENTITY_META, type NodeType } from '../types/graph';

interface LogEntry {
  id: number;
  status: 'running' | 'success' | 'skipped' | 'warning' | 'info' | 'error';
  message: string;
  query?: string;
}

const DEFAULT_ALLOWED: NodeType[] = ['Domain', 'IP', 'Icon', 'Cert', 'JARM', 'ICP', 'FID'];

export const AutoPivotModal: React.FC = () => {
  const {
    autoPivotOpen,
    autoPivotStartNode,
    closeAutoPivotModal,
    activeWorkspaceId,
    nodes,
    refreshWorkspaces,
    selectWorkspace,
    reloadGraph,
    notify,
  } = useGraphStore();

  const [mode, setMode] = useState<'seed' | 'canvas' | 'node'>('seed');
  const [seedInput, setSeedInput] = useState('');
  const [createNewWorkspace, setCreateNewWorkspace] = useState(true);
  const [enableUrlProbe, setEnableUrlProbe] = useState(true);
  const [maxDepth, setMaxDepth] = useState(2);
  const [maxSteps, setMaxSteps] = useState(6);
  const [perStepSize, setPerStepSize] = useState(30);
  const [maxPivotHits, setMaxPivotHits] = useState(500);
  const [skipNoise, setSkipNoise] = useState(true);
  const [excludeHoneypot, setExcludeHoneypot] = useState(true);
  const [allowedTypes, setAllowedTypes] = useState<NodeType[]>(DEFAULT_ALLOWED);

  const [running, setRunning] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const logSeqRef = useRef(0);

  useEffect(() => {
    if (!autoPivotOpen) return;
    if (autoPivotStartNode) {
      setMode('node');
    } else {
      setMode('seed');
      // Default to creating a clean new workspace when current canvas already has nodes
      setCreateNewWorkspace(nodes.length > 0);
    }
    setMinimized(false);
  }, [autoPivotOpen, autoPivotStartNode]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  if (!autoPivotOpen) return null;

  const pushLog = (status: LogEntry['status'], message: string, query?: string) => {
    logSeqRef.current += 1;
    setLogs((prev) => {
      // Mark any previous "running" entries as settled ("info") so historical lines stop spinning
      const settled = prev.map((item) => (item.status === 'running' ? { ...item, status: 'info' as const } : item));
      return [...settled.slice(-120), { id: logSeqRef.current, status, message, query }];
    });
  };

  const toggleAllowedType = (t: NodeType) => {
    setAllowedTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
    pushLog('warning', '已手动中止自动溯源任务。');
    notify('info', '已停止自动溯源');
  };

  const handleStart = async () => {
    if (!activeWorkspaceId) return;
    if (mode === 'seed' && !seedInput.trim()) {
      notify('warning', '请先输入一个起始目标（如域名、IP 或 URL）');
      return;
    }

    let targetWorkspaceId = activeWorkspaceId;
    if (mode === 'seed' && createNewWorkspace) {
      try {
        const cleanTitle = seedInput.trim().replace(/^https?:\/\//i, '').slice(0, 48);
        const newWs = await api.createWorkspace(`溯源：${cleanTitle}`, `由一键自动溯源创建，起点：${seedInput.trim()}`);
        await refreshWorkspaces();
        await selectWorkspace(newWs.id);
        targetWorkspaceId = newWs.id;
      } catch (err: any) {
        notify('error', err?.message || '自动创建独立项目失败');
        return;
      }
    }

    if (!targetWorkspaceId) return;

    setLogs([]);
    setCurrentStep(0);
    setRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const payload: Record<string, any> = {
      enable_url_probe: enableUrlProbe,
      max_depth: maxDepth,
      max_steps: maxSteps,
      per_step_size: perStepSize,
      max_pivot_hits: maxPivotHits,
      skip_noise: skipNoise,
      exclude_honeypot: excludeHoneypot,
      allowed_types: allowedTypes,
    };

    if (mode === 'seed') {
      payload.seed_input = seedInput.trim();
    } else if (mode === 'node' && autoPivotStartNode) {
      payload.start_node_id = autoPivotStartNode.id;
    }

    try {
      const resp = await fetch(`/api/workspaces/${targetWorkspaceId}/auto-pivot/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!resp.ok || !resp.body) {
        const text = await resp.text();
        throw new Error(text || `启动失败 (${resp.status})`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';

        for (const frame of frames) {
          const lines = frame.split('\n');
          let eventName = 'message';
          let dataStr = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            if (line.startsWith('data:')) dataStr += line.slice(5).trim();
          }
          if (!dataStr) continue;
          try {
            const evt = JSON.parse(dataStr);
            if (typeof evt.step === 'number') setCurrentStep(evt.step);

            if (eventName === 'start') {
              pushLog('info', evt.message);
            } else if (eventName === 'log') {
              pushLog(evt.status || 'info', evt.message);
            } else if (eventName === 'step_done') {
              pushLog(evt.status || 'success', evt.message, evt.query);
              if (evt.refresh_graph) {
                await reloadGraph();
              }
            } else if (eventName === 'complete') {
              pushLog('success', evt.message);
              await reloadGraph();
              notify('success', evt.message);
            } else if (eventName === 'error') {
              pushLog('error', evt.message || '自动溯源异常');
              notify('error', evt.message || '自动溯源异常');
            }
          } catch {
            // ignore malformed SSE chunk
          }
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        const msg = err?.message || '自动溯源连接中断';
        pushLog('error', msg);
        notify('error', msg);
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
      setLogs((prev) => prev.map((item) => (item.status === 'running' ? { ...item, status: 'info' as const } : item)));
    }
  };

  // Minimized floating dock so user can watch the graph grow live!
  if (minimized) {
    const lastLog = logs[logs.length - 1];
    return (
      <div className="fixed bottom-16 right-5 z-50 w-96 bg-panel/95 backdrop-blur-md border border-cyan-500/50 rounded-2xl shadow-2xl p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
            {running ? (
              <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            )}
            <span>
              自动溯源引擎 {running ? `运行中 (${currentStep}/${maxSteps})` : '已结束'}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {running && (
              <button
                onClick={handleStop}
                className="px-2 py-1 rounded-md bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[11px] flex items-center gap-1"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                停止
              </button>
            )}
            <button
              onClick={() => setMinimized(false)}
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
              title="展开面板"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            {!running && (
              <button
                onClick={closeAutoPivotModal}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        {lastLog && (
          <div className="text-[11px] text-slate-300 bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-2 truncate">
            {lastLog.message}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl bg-panel border border-cyan-500/40 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-cyan-500/10 via-blue-500/5 to-transparent flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Bot className="w-5 h-5 text-slate-950" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span>一键自动多跳溯源（Auto-Pivot）</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                  智能防爆
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                按信号纯度自动编排 FOFA 多轮拓线，自动跳过 CDN/噪音与超高命中爆图节点
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {(running || logs.length > 0) && (
              <button
                onClick={() => setMinimized(true)}
                className="px-2.5 py-1.5 rounded-lg text-xs text-cyan-300 hover:bg-slate-800 flex items-center gap-1"
                title="收起到右下角，实时观看画布生长"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                收起看画布
              </button>
            )}
            <button
              onClick={() => {
                if (running) {
                  setMinimized(true);
                } else {
                  closeAutoPivotModal();
                }
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Start Mode Selector */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <button
              type="button"
              disabled={running}
              onClick={() => setMode('seed')}
              className={`px-3 py-2 rounded-xl border text-left transition ${
                mode === 'seed'
                  ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-200'
                  : 'bg-surface/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="font-semibold">输入新起点</div>
              <div className="text-[10px] opacity-80">域名 / URL / IP / 证书</div>
            </button>

            <button
              type="button"
              disabled={running || nodes.length === 0}
              onClick={() => setMode('canvas')}
              className={`px-3 py-2 rounded-xl border text-left transition disabled:opacity-40 ${
                mode === 'canvas'
                  ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-200'
                  : 'bg-surface/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="font-semibold">从当前画布继续</div>
              <div className="text-[10px] opacity-80">基于现有 {nodes.length} 个实体扩线</div>
            </button>

            <button
              type="button"
              disabled={running || !autoPivotStartNode}
              onClick={() => setMode('node')}
              className={`px-3 py-2 rounded-xl border text-left transition disabled:opacity-40 ${
                mode === 'node'
                  ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-200'
                  : 'bg-surface/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="font-semibold">从指定节点扩散</div>
              <div className="text-[10px] opacity-80 truncate">
                {autoPivotStartNode ? autoPivotStartNode.value : '右键节点可选'}
              </div>
            </button>
          </div>

          {mode === 'seed' && (
            <div className="space-y-2">
              <input
                disabled={running}
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                placeholder="输入起始目标，例如：https://www.example.com 或 example.com 或 1.2.3.4"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
              />
              <div className="space-y-1.5 pt-0.5">
                {nodes.length > 0 && (
                  <label className="flex items-center gap-2 text-xs text-cyan-300 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      disabled={running}
                      checked={createNewWorkspace}
                      onChange={(e) => setCreateNewWorkspace(e.target.checked)}
                      className="accent-cyan-500"
                    />
                    自动新建独立项目空间（推荐，避免与当前画布已有 {nodes.length} 个实体混叠）
                  </label>
                )}
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={running}
                    checked={enableUrlProbe}
                    onChange={(e) => setEnableUrlProbe(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  若起点是 URL/域名，先执行主动指纹探针（自动提取 Favicon icon_hash 与 TLS 证书再扩线）
                </label>
              </div>
            </div>
          )}

          {/* Guardrails Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">最大跳数 (Depth)</label>
              <select
                disabled={running}
                value={maxDepth}
                onChange={(e) => setMaxDepth(Number(e.target.value))}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 font-mono"
              >
                <option value={1}>1 跳（精准）</option>
                <option value={2}>2 跳（推荐）</option>
                <option value={3}>3 跳（深度）</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">最多拓线步数</label>
              <input
                type="number"
                disabled={running}
                min={1}
                max={20}
                value={maxSteps}
                onChange={(e) => setMaxSteps(Number(e.target.value))}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">单步最多拉取</label>
              <input
                type="number"
                disabled={running}
                min={5}
                max={200}
                value={perStepSize}
                onChange={(e) => setPerStepSize(Number(e.target.value))}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-100 font-mono"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">防爆跳过阈值</label>
              <input
                type="number"
                disabled={running}
                min={10}
                max={50000}
                step={50}
                value={maxPivotHits}
                onChange={(e) => setMaxPivotHits(Number(e.target.value))}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-amber-300 font-mono"
              />
            </div>
          </div>

          {/* Allowed Entity Types */}
          <div>
            <div className="flex items-center justify-between mb-1.5 text-xs">
              <span className="text-slate-300 font-medium">允许自动展开的实体维度（高信号优先）</span>
              <div className="flex items-center gap-4 text-slate-400">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={running}
                    checked={skipNoise}
                    onChange={(e) => setSkipNoise(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  跳过 CDN/噪音
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={running}
                    checked={excludeHoneypot}
                    onChange={(e) => setExcludeHoneypot(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  排除蜜罐
                </label>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_NODE_TYPES.map((t) => {
                const meta = ENTITY_META[t];
                const active = allowedTypes.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={running}
                    onClick={() => toggleAllowedType(t)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] border transition ${
                      active
                        ? `${meta.badgeBg} font-medium`
                        : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Execution Timeline */}
          {logs.length > 0 && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden">
              <div className="px-3 py-2 border-b border-slate-800 bg-slate-900/70 flex items-center justify-between text-[11px]">
                <span className="text-slate-300 font-semibold">实时溯源进度日志</span>
                <span className="font-mono text-cyan-400">
                  已执行 {currentStep} / {maxSteps} 步
                </span>
              </div>
              <div className="p-3 max-h-52 overflow-y-auto space-y-1.5 font-mono text-[11px]">
                {logs.map((entry) => (
                  <div key={entry.id} className="flex items-start gap-2 leading-relaxed">
                    {entry.status === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />}
                    {entry.status === 'running' && <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0 mt-0.5" />}
                    {entry.status === 'skipped' && <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />}
                    {entry.status === 'warning' && <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />}
                    {entry.status === 'error' && <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />}
                    {entry.status === 'info' && <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />}
                    <div className="min-w-0">
                      <div
                        className={
                          entry.status === 'success'
                            ? 'text-emerald-200'
                            : entry.status === 'skipped' || entry.status === 'warning'
                            ? 'text-amber-200'
                            : entry.status === 'error'
                            ? 'text-rose-300'
                            : 'text-slate-300'
                        }
                      >
                        {entry.message}
                      </div>
                      {entry.query && <div className="text-[10px] text-slate-500 truncate">FOFA: {entry.query}</div>}
                    </div>
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-900/60 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            提示：开始后可点击右上角「收起看画布」，边跑边看图谱实时生长。
          </span>
          <div className="flex items-center gap-2">
            {running ? (
              <button
                onClick={handleStop}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-semibold text-xs"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                立即停止
              </button>
            ) : (
              <>
                <button
                  onClick={closeAutoPivotModal}
                  className="px-4 py-2 rounded-lg text-xs text-slate-300 hover:bg-slate-800"
                >
                  关闭
                </button>
                <button
                  onClick={handleStart}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/25"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  开始一键自动溯源
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
