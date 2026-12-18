import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  Minus,
  Play,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Square,
  Workflow,
  X,
} from 'lucide-react';
import { IS_STATIC_DEMO, api, getAuthHeaders } from '../api/client';
import { useT } from '../i18n';
import { useGraphStore } from '../store/useGraphStore';
import { ALL_NODE_TYPES, ENTITY_META, type NodeType } from '../types/graph';

interface LogEntry {
  id: number;
  status: 'running' | 'success' | 'skipped' | 'warning' | 'info' | 'error';
  message: string;
  query?: string;
}

const DEFAULT_ALLOWED: NodeType[] = ['Domain', 'IP', 'Icon', 'Cert', 'JARM', 'ICP', 'FID'];

interface NumberStepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  accent?: string;
  onChange: (val: number) => void;
}

const NumberStepper: React.FC<NumberStepperProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  accent = 'text-zinc-100',
  onChange,
}) => {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div>
      <div className="text-[11px] text-zinc-500 mb-1.5">{label}</div>
      <div className="h-8 flex items-center bg-[#09090b] border border-white/[0.08] focus-within:border-white/[0.26] rounded-lg overflow-hidden transition">
        <button
          type="button"
          onClick={() => onChange(clamp(value - step))}
          disabled={value <= min}
          className="h-full w-7 flex items-center justify-center text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.05] disabled:opacity-25 transition shrink-0"
        >
          <Minus className="w-3 h-3" />
        </button>
        <div className="flex-1 flex items-center justify-center gap-0.5 min-w-0 px-1">
          <input
            type="number"
            min={min}
            max={max}
            value={value}
            onChange={(e) => {
              const parsed = parseInt(e.target.value, 10);
              if (!Number.isNaN(parsed)) onChange(clamp(parsed));
            }}
            className={`w-full bg-transparent text-center font-mono text-xs tabular-nums focus:outline-none ${accent}`}
          />
          {unit && <span className="text-[10px] text-zinc-600 shrink-0">{unit}</span>}
        </div>
        <button
          type="button"
          onClick={() => onChange(clamp(value + step))}
          disabled={value >= max}
          className="h-full w-7 flex items-center justify-center text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.05] disabled:opacity-25 transition shrink-0"
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

interface CustomCheckProps {
  checked: boolean;
  onChange: () => void;
  label: string;
  emphasis?: boolean;
}

const CustomCheck: React.FC<CustomCheckProps> = ({ checked, onChange, label, emphasis }) => (
  <button
    type="button"
    onClick={onChange}
    className="flex items-center gap-2 text-left group"
  >
    <span
      className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition ${
        checked
          ? 'bg-zinc-100 border-zinc-100 text-zinc-950'
          : 'bg-zinc-950 border-white/[0.16] group-hover:border-white/[0.3]'
      }`}
    >
      {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
    </span>
    <span className={`text-xs transition ${emphasis ? 'text-zinc-200' : 'text-zinc-400 group-hover:text-zinc-200'}`}>
      {label}
    </span>
  </button>
);

export const AutoPivotModal: React.FC = () => {
  const { t, entityLabel } = useT();
  const {
    autoPivotOpen,
    autoPivotOpenNonce,
    autoPivotStartNode,
    closeAutoPivotModal,
    activeWorkspaceId,
    nodes,
    refreshWorkspaces,
    selectWorkspace,
    startLiveDemoPlayback,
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
  const [dockCollapsed, setDockCollapsed] = useState(false);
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
      setCreateNewWorkspace(nodes.length > 0);
    }
    if (!running) {
      setMinimized(false);
    } else {
      setDockCollapsed(false);
      notify('info', t('dockAlreadyRunningToast'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPivotOpen, autoPivotStartNode, autoPivotOpenNonce]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  if (!autoPivotOpen) return null;

  const pushLog = (status: LogEntry['status'], message: string, query?: string) => {
    logSeqRef.current += 1;
    setLogs((prev) => {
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
    if (IS_STATIC_DEMO) {
      closeAutoPivotModal();
      notify('info', '当前为 GitHub Pages 在线演示站，正在为你播放完整的 6 阶段自动多跳溯源演示。');
      startLiveDemoPlayback();
      return;
    }
    if (!activeWorkspaceId) return;
    if (mode === 'seed' && !seedInput.trim()) {
      notify('warning', '请先输入一个起始目标（如域名、IP 或 URL）');
      return;
    }

    let targetWorkspaceId = activeWorkspaceId;
    if (mode === 'seed' && createNewWorkspace) {
      try {
        const cleanTitle = seedInput.trim().replace(/^https?:\/\//i, '').slice(0, 48);
        const newWs = await api.createWorkspace(`溯源：${cleanTitle}`, `由自动溯源创建，起点：${seedInput.trim()}`);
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
    // Automatically collapse to bottom-right live progress dock so user watches the canvas grow unobstructed
    setMinimized(true);
    setDockCollapsed(false);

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
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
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
            // ignore malformed chunk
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

  // Auto-minimized floating live dock (matching minimalist dark zinc theme)
  if (minimized) {
    const pct = running
      ? Math.min(100, Math.round((currentStep / Math.max(maxSteps, 1)) * 100))
      : 100;
    const latestMsg = logs[logs.length - 1]?.message || t('dockPreparing');

    return (
      <div className="fixed bottom-4 right-4 z-40 w-[410px] max-w-[calc(100vw-2rem)] bg-[#111115]/95 backdrop-blur-md border border-white/[0.1] rounded-xl shadow-2xl overflow-hidden">
        <div className="h-[2px] w-full bg-white/[0.06]">
          <div className="h-full bg-zinc-100 transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>

        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-white/[0.06]">
          <div className="flex items-center gap-2 min-w-0">
            {running ? (
              <Loader2 className="w-3.5 h-3.5 text-zinc-200 animate-spin shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-100 truncate">
                {running
                  ? t('dockAutoRunning', { cur: currentStep, max: maxSteps })
                  : t('dockAutoDone', { cur: currentStep })}
              </div>
              {dockCollapsed && (
                <div className="text-[11px] text-zinc-500 truncate">{latestMsg}</div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {running ? (
              <button
                onClick={handleStop}
                className="h-6 px-2 rounded-md bg-white/[0.06] hover:bg-rose-500/20 text-zinc-300 hover:text-rose-300 text-[11px] flex items-center gap-1 transition"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                {t('stop')}
              </button>
            ) : (
              <button
                onClick={() => setMinimized(false)}
                className="h-6 px-2 rounded-md hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100 text-[11px] flex items-center gap-1 transition"
                title={t('config')}
              >
                <SlidersHorizontal className="w-3 h-3" />
                {t('config')}
              </button>
            )}

            <button
              onClick={() => setDockCollapsed((v) => !v)}
              className="h-6 w-6 rounded-md hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition"
              title={dockCollapsed ? '展开日志' : '折叠日志'}
            >
              {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {!running && (
              <button
                onClick={closeAutoPivotModal}
                className="h-6 w-6 rounded-md hover:bg-white/[0.06] text-zinc-500 hover:text-zinc-100 flex items-center justify-center transition"
                title="关闭"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {!dockCollapsed && (
          <div className="px-3.5 py-2.5 max-h-56 overflow-y-auto space-y-2 font-mono text-[11px]">
            {logs.map((entry) => (
              <div key={entry.id} className="animate-fade-in-up flex items-start gap-2 leading-relaxed">
                {entry.status === 'success' && <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />}
                {entry.status === 'running' && <Loader2 className="w-3 h-3 text-zinc-300 animate-spin shrink-0 mt-0.5" />}
                {entry.status === 'skipped' && <ShieldAlert className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />}
                {entry.status === 'warning' && <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />}
                {entry.status === 'error' && <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0 mt-0.5" />}
                {entry.status === 'info' && <Info className="w-3 h-3 text-zinc-500 shrink-0 mt-0.5" />}
                <div className="min-w-0">
                  <div
                    className={
                      entry.status === 'success'
                        ? 'text-zinc-100'
                        : entry.status === 'skipped' || entry.status === 'warning'
                        ? 'text-amber-300/90'
                        : entry.status === 'error'
                        ? 'text-rose-300'
                        : 'text-zinc-400'
                    }
                  >
                    {entry.message}
                  </div>
                  {entry.query && <div className="text-[10px] text-zinc-500 truncate mt-0.5">{entry.query}</div>}
                </div>
              </div>
            ))}
            <div ref={logEndRef} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl bg-[#111115] border border-white/[0.1] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center">
              <Workflow className="w-4 h-4 text-zinc-100" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">{t('autoPivotTitle')}</h3>
              <p className="text-xs text-zinc-500">{t('autoPivotDesc')}</p>
            </div>
          </div>

          <button
            onClick={closeAutoPivotModal}
            className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.06] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Start Mode Segmented Selector */}
          <div className="grid grid-cols-3 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07] text-xs">
            <button
              type="button"
              onClick={() => setMode('seed')}
              className={`py-1.5 rounded-md font-medium transition ${
                mode === 'seed' ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {t('modeSeed')}
            </button>
            <button
              type="button"
              disabled={nodes.length === 0}
              onClick={() => setMode('canvas')}
              className={`py-1.5 rounded-md font-medium transition disabled:opacity-35 ${
                mode === 'canvas' ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {t('modeCanvas', { count: nodes.length })}
            </button>
            <button
              type="button"
              disabled={!autoPivotStartNode}
              onClick={() => setMode('node')}
              className={`py-1.5 rounded-md font-medium truncate px-2 transition disabled:opacity-35 ${
                mode === 'node' ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {autoPivotStartNode ? t('modeNodeSelected', { val: autoPivotStartNode.value }) : t('modeNode')}
            </button>
          </div>

          {mode === 'seed' && (
            <div className="space-y-2.5">
              <input
                autoFocus
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                placeholder={t('seedInputPlaceholder')}
                className="w-full h-9 bg-zinc-950 border border-white/[0.1] rounded-lg px-3 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
              />
              <div className="space-y-2 pt-0.5">
                {nodes.length > 0 && (
                  <CustomCheck
                    checked={createNewWorkspace}
                    onChange={() => setCreateNewWorkspace(!createNewWorkspace)}
                    label={t('autoNewWs', { count: nodes.length })}
                    emphasis
                  />
                )}
                <CustomCheck
                  checked={enableUrlProbe}
                  onChange={() => setEnableUrlProbe(!enableUrlProbe)}
                  label={t('enableProbe')}
                />
              </div>
            </div>
          )}

          {/* Guardrails Grid - Custom Stepper & Segmented Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white/[0.02] border border-white/[0.06] rounded-xl p-3.5">
            <div>
              <div className="text-[11px] text-zinc-500 mb-1.5">{t('maxDepth')}</div>
              <div className="h-8 grid grid-cols-3 p-0.5 rounded-lg bg-[#09090b] border border-white/[0.08]">
                {[1, 2, 3].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setMaxDepth(d)}
                    className={`rounded-md text-[11px] font-mono whitespace-nowrap transition ${
                      maxDepth === d
                        ? 'bg-zinc-800 text-zinc-100 font-medium shadow-sm'
                        : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    {t('hopUnit', { n: d })}
                  </button>
                ))}
              </div>
            </div>

            <NumberStepper
              label={t('maxSteps')}
              value={maxSteps}
              min={1}
              max={20}
              step={1}
              unit={t('stepUnit') || undefined}
              onChange={setMaxSteps}
            />

            <NumberStepper
              label={t('perStepSize')}
              value={perStepSize}
              min={5}
              max={200}
              step={10}
              unit={t('itemUnit') || undefined}
              onChange={setPerStepSize}
            />

            <NumberStepper
              label={t('maxPivotHits')}
              value={maxPivotHits}
              min={50}
              max={50000}
              step={100}
              accent="text-amber-300"
              onChange={setMaxPivotHits}
            />
          </div>

          {/* Allowed Entity Types */}
          <div>
            <div className="flex items-center justify-between mb-2 text-xs">
              <span className="text-[11px] font-medium text-zinc-500">{t('expandDims')}</span>
              <div className="flex items-center gap-4">
                <CustomCheck
                  checked={skipNoise}
                  onChange={() => setSkipNoise(!skipNoise)}
                  label={t('skipNoise')}
                />
                <CustomCheck
                  checked={excludeHoneypot}
                  onChange={() => setExcludeHoneypot(!excludeHoneypot)}
                  label={t('excludeHoneypot')}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_NODE_TYPES.map((tp) => {
                const meta = ENTITY_META[tp];
                const active = allowedTypes.includes(tp);
                return (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => toggleAllowedType(tp)}
                    className={`px-2.5 py-1 rounded-md text-[11px] border flex items-center gap-1.5 transition ${
                      active
                        ? 'bg-white/[0.08] border-white/[0.16] text-zinc-100'
                        : 'bg-transparent border-white/[0.06] text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${active ? 'opacity-100' : 'opacity-30'}`}
                      style={{ backgroundColor: meta.stroke }}
                    />
                    {entityLabel(tp)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/[0.07] flex items-center justify-between">
          <span className="text-[11px] text-zinc-500">{t('autoCollapseHint')}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={closeAutoPivotModal}
              className="h-8 px-3.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.06] whitespace-nowrap transition"
            >
              {t('cancel')}
            </button>
            <button
              onClick={handleStart}
              className="h-8 px-4 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-medium text-xs flex items-center gap-1.5 whitespace-nowrap transition"
            >
              <Play className="w-3 h-3 fill-current shrink-0" />
              {t('startAutoPivot')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
