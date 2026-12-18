import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FastForward,
  Info,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import { IS_STATIC_DEMO, api, getAuthHeaders } from '../api/client';
import {
  buildStaticDemoStages,
  createStaticWorkspace,
  getStaticKeyIdMap,
  ingestStaticStage,
} from '../api/staticDemo';
import { useT } from '../i18n';
import { useGraphStore } from '../store/useGraphStore';

interface DemoLog {
  id: number;
  status: 'running' | 'success' | 'skipped' | 'info';
  message: string;
  query?: string;
}

export const DemoPlayerDock: React.FC = () => {
  const { t } = useT();
  const {
    demoPlaybackTrigger,
    refreshWorkspaces,
    selectWorkspace,
    reloadGraph,
    applyPathResult,
    notify,
  } = useGraphStore();

  const [visible, setVisible] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState<'normal' | 'fast'>('normal');
  const [stage, setStage] = useState(0);
  const [totalStages, setTotalStages] = useState(6);
  const [stageTitle, setStageTitle] = useState('准备启动演示…');
  const [logs, setLogs] = useState<DemoLog[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const pushLog = (status: DemoLog['status'], message: string, query?: string) => {
    seqRef.current += 1;
    setLogs((prev) => {
      const settled = prev.map((it) => (it.status === 'running' ? { ...it, status: 'info' as const } : it));
      return [...settled.slice(-40), { id: seqRef.current, status, message, query }];
    });
  };

  const stopPlayback = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
    setLogs((prev) => prev.map((it) => (it.status === 'running' ? { ...it, status: 'info' as const } : it)));
  };

  const runPlayback = async (playSpeed: 'normal' | 'fast') => {
    stopPlayback();
    setVisible(true);
    setCollapsed(false);
    setRunning(true);
    setStage(0);
    setStageTitle('初始化演示空间…');
    setLogs([]);

    const controller = new AbortController();
    abortRef.current = controller;

    if (IS_STATIC_DEMO) {
      const wait = (ms: number) =>
        new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(resolve, ms);
          controller.signal.addEventListener('abort', () => {
            window.clearTimeout(timer);
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });

      try {
        const delayPre = playSpeed === 'fast' ? 350 : 800;
        const delayStep = playSpeed === 'fast' ? 650 : 1550;
        const ws = createStaticWorkspace(
          '自动溯源演示：跨境仿冒基础设施',
          '实时回放：从 1 个可疑登录域名出发，3 跳还原跨洲际同源基础设施网络。'
        );
        const stages = buildStaticDemoStages();
        setTotalStages(stages.length);
        await refreshWorkspaces();
        await selectWorkspace(ws.id);
        pushLog('info', '已创建演示工作空间，正在启动 6 阶段全自动多跳溯源演示…');

        for (const st of stages) {
          for (const pre of st.pre_logs) {
            await wait(Math.round(delayPre * 0.55));
            pushLog(pre.status, pre.message);
          }
          setStage(st.stage);
          setStageTitle(st.title);
          pushLog('running', st.running_msg);
          await wait(delayPre);

          const { addedNodes, addedEdges } = ingestStaticStage(ws.id, st);
          pushLog('success', st.done_msg, st.query);
          if (addedNodes > 0 || addedEdges > 0) {
            await reloadGraph();
          }
          if (st.stage < stages.length) {
            await wait(delayStep);
          }
        }

        setStage(stages.length);
        setStageTitle(t('demoDoneTitle'));
        pushLog('success', '演示完成！已自动高亮从初始仿冒域名穿透 CDN 至欧洲备用控制端的完整关联路径。');
        await reloadGraph();
        const keyMap = getStaticKeyIdMap(ws.id);
        if (keyMap.d_seed && keyMap.ip_origin3) {
          const pathRes = await api.findPath(ws.id, keyMap.d_seed, keyMap.ip_origin3, false);
          applyPathResult(keyMap.d_seed, keyMap.ip_origin3, pathRes);
        }
        notify('success', t('demoDoneToast'));
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          notify('error', err?.message || '演示回放中断');
        }
      } finally {
        abortRef.current = null;
        setRunning(false);
        setLogs((prev) => prev.map((it) => (it.status === 'running' ? { ...it, status: 'info' as const } : it)));
      }
      return;
    }

    try {
      const resp = await fetch(`/api/workspaces/demo/stream?speed=${playSpeed}`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      if (!resp.ok || !resp.body) {
        throw new Error(`启动演示流失败 (${resp.status})`);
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
            if (eventName === 'workspace_created') {
              if (evt.total_stages) setTotalStages(evt.total_stages);
              await refreshWorkspaces();
              if (evt.workspace?.id) {
                await selectWorkspace(evt.workspace.id);
              }
              pushLog('info', evt.message);
            } else if (eventName === 'log') {
              if (evt.stage) setStage(evt.stage);
              if (evt.title) setStageTitle(evt.title);
              pushLog(evt.status || 'info', evt.message);
            } else if (eventName === 'step_done') {
              if (evt.stage) setStage(evt.stage);
              if (evt.title) setStageTitle(evt.title);
              pushLog('success', evt.message, evt.query);
              if (evt.refresh_graph) {
                await reloadGraph();
              }
            } else if (eventName === 'complete') {
              setStage(totalStages);
              setStageTitle('溯源回放完成');
              pushLog('success', evt.message);
              await reloadGraph();
              if (evt.workspace_id && evt.highlight_source_id && evt.highlight_target_id) {
                try {
                  const pathRes = await api.findPath(
                    evt.workspace_id,
                    evt.highlight_source_id,
                    evt.highlight_target_id,
                    false
                  );
                  applyPathResult(evt.highlight_source_id, evt.highlight_target_id, pathRes);
                } catch {
                  // ignore path highlight failure
                }
              }
              notify('success', '自动溯源演示完成，已自动高亮完整跨洲际关联证据链');
            }
          } catch {
            // ignore malformed frame
          }
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        notify('error', err?.message || '演示回放中断');
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
      setLogs((prev) => prev.map((it) => (it.status === 'running' ? { ...it, status: 'info' as const } : it)));
    }
  };

  useEffect(() => {
    if (demoPlaybackTrigger > 0) {
      runPlayback(speed);
    }
    return () => {
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoPlaybackTrigger]);

  if (!visible) return null;

  const progressPct = Math.min(100, Math.round((stage / Math.max(totalStages, 1)) * 100));

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[400px] max-w-[calc(100vw-2rem)] bg-[#111115]/95 backdrop-blur-md border border-white/[0.1] rounded-xl shadow-2xl overflow-hidden">
      {/* Top Progress Bar */}
      <div className="h-[2px] w-full bg-white/[0.06]">
        <div
          className="h-full bg-zinc-100 transition-all duration-500"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Header */}
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-white/[0.06]">
        <div className="flex items-center gap-2 min-w-0">
          {running ? (
            <Loader2 className="w-3.5 h-3.5 text-zinc-200 animate-spin shrink-0" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-medium text-zinc-100 truncate">
              {t('demoDockTitle', { stage, total: totalStages })}
            </div>
            <div className="text-[11px] text-zinc-500 truncate">{stageTitle}</div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {running ? (
            <button
              onClick={stopPlayback}
              className="h-6 px-2 rounded-md bg-white/[0.06] hover:bg-rose-500/20 text-zinc-300 hover:text-rose-300 text-[11px] flex items-center gap-1 transition"
              title="停止演示"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              {t('stop')}
            </button>
          ) : (
            <>
              <button
                onClick={() => {
                  const next = speed === 'normal' ? 'fast' : 'normal';
                  setSpeed(next);
                  runPlayback(next);
                }}
                className="h-6 px-2 rounded-md hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100 text-[11px] flex items-center gap-1 transition"
                title="切换速度并重新演示"
              >
                <FastForward className="w-3 h-3" />
                {speed === 'fast' ? '2x' : '1x'}
              </button>
              <button
                onClick={() => runPlayback(speed)}
                className="h-6 w-6 rounded-md hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition"
                title="重新播放完整溯源过程"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </>
          )}

          <button
            onClick={() => setCollapsed((v) => !v)}
            className="h-6 w-6 rounded-md hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition"
            title={collapsed ? '展开日志' : '折叠日志'}
          >
            {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={() => {
              stopPlayback();
              setVisible(false);
            }}
            className="h-6 w-6 rounded-md hover:bg-white/[0.06] text-zinc-500 hover:text-zinc-100 flex items-center justify-center transition"
            title="关闭"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Timeline Log */}
      {!collapsed && (
        <div className="px-3.5 py-2.5 max-h-56 overflow-y-auto space-y-2 font-mono text-[11px]">
          {logs.map((entry) => (
            <div key={entry.id} className="animate-fade-in-up flex items-start gap-2 leading-relaxed">
              {entry.status === 'running' && (
                <Loader2 className="w-3 h-3 text-zinc-300 animate-spin shrink-0 mt-0.5" />
              )}
              {entry.status === 'success' && (
                <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
              )}
              {entry.status === 'skipped' && (
                <ShieldAlert className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
              )}
              {entry.status === 'info' && (
                <Info className="w-3 h-3 text-zinc-500 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div
                  className={
                    entry.status === 'success'
                      ? 'text-zinc-100'
                      : entry.status === 'skipped'
                      ? 'text-amber-300/90'
                      : 'text-zinc-400'
                  }
                >
                  {entry.message}
                </div>
                {entry.query && (
                  <div className="text-[10px] text-zinc-500 truncate mt-0.5">{entry.query}</div>
                )}
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>
      )}
    </div>
  );
};
