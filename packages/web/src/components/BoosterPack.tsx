import { useEffect, useRef, useState } from 'react';
import {
  AGENT_LABELS,
  COPY,
  PERSONAS,
  normalizeRarity,
  type AgentId,
  type Lang,
  type WrappedReport,
} from '@aideck/shared';
import {
  DEMO_REPORT,
  fetchLocalReport,
  subscribeLocalScanStream,
  type ScanProgressItem,
} from '../lib/api';

export interface LiveScanState {
  totalAgents: number;
  initialCompleted: ScanProgressItem[];
}

interface RipProps {
  report: WrappedReport;
  lang: Lang;
  liveScan?: LiveScanState | null;
  onLiveReportReady?: (rawReport: WrappedReport) => void;
  onRevealCurtain?: () => void;
  onFinish: () => void;
}

const ALL_SCAN_AGENT_IDS: AgentId[] = [
  'antigravity',
  'claude-code',
  'codex',
  'cursor',
  'vscode-copilot',
  'gemini-cli',
  'opencode',
  'pi',
  'hermes',
  'grokbot',
];

const MIN_LIVE_PACING_MS = 1000;

function indexProgressItems(
  items: ScanProgressItem[],
): Partial<Record<AgentId, ScanProgressItem>> {
  const map: Partial<Record<AgentId, ScanProgressItem>> = {};
  for (const item of items) {
    map[item.agent] = item;
  }
  return map;
}

export function PackRipReveal({
  report,
  lang,
  liveScan,
  onLiveReportReady,
  onRevealCurtain,
  onFinish,
}: RipProps) {
  const t = COPY[lang];
  const isLiveMode = Boolean(liveScan);
  const totalLiveAgents = Math.max(
    1,
    liveScan?.totalAgents ?? ALL_SCAN_AGENT_IDS.length,
  );
  const persona = PERSONAS[report.primaryModel];

  const replayAgents =
    report.agents.length > 0
      ? report.agents
      : [
          {
            id: 'antigravity' as const,
            name: 'Antigravity',
            sessions: 0,
            turns: 0,
            toolCalls: 0,
            topModel: report.primaryModel,
          },
        ];

  // Replay / timed mode state
  const [hitCount, setHitCount] = useState(0);

  // Live SSE mode state
  const [liveItems, setLiveItems] = useState<
    Partial<Record<AgentId, ScanProgressItem>>
  >(() => (liveScan ? indexProgressItems(liveScan.initialCompleted) : {}));
  const [liveCompletedCount, setLiveCompletedCount] = useState<number>(() =>
    liveScan ? liveScan.initialCompleted.length : 0,
  );
  const [liveReady, setLiveReady] = useState(false);
  const [liveRevealed, setLiveRevealed] = useState(false);
  const [skipWaiting, setSkipWaiting] = useState(false);

  // Shared reveal choreography state
  const [clear, setClear] = useState(false);
  const [bursting, setBursting] = useState(false);

  // Stable refs for live SSE callbacks & timers
  const onLiveReportReadyRef = useRef(onLiveReportReady);
  const onRevealCurtainRef = useRef(onRevealCurtain);
  const onFinishRef = useRef(onFinish);
  onLiveReportReadyRef.current = onLiveReportReady;
  onRevealCurtainRef.current = onRevealCurtain;
  onFinishRef.current = onFinish;

  const mountTimeRef = useRef<number>(Date.now());
  const skipRequestedRef = useRef(false);
  const finishedRef = useRef(false);
  const resolvedReportRef = useRef<WrappedReport | null>(null);
  const finaleTimersRef = useRef<number[]>([]);

  // Replay / Demo / Ready timed choreography
  useEffect(() => {
    if (isLiveMode) return;

    setHitCount(0);
    setClear(false);
    setBursting(false);

    const timers: number[] = [];
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isNarrow =
      typeof window !== 'undefined' && window.innerWidth <= 980;

    let idx = 0;
    const interval = window.setInterval(() => {
      idx += 1;
      setHitCount(idx);
      if (idx >= replayAgents.length) {
        window.clearInterval(interval);
        timers.push(window.setTimeout(() => setClear(true), 180));
        if (prefersReduced) {
          timers.push(window.setTimeout(() => onFinishRef.current(), 560));
        } else {
          timers.push(window.setTimeout(() => setBursting(true), 240));
          timers.push(
            window.setTimeout(() => onRevealCurtainRef.current?.(), 540),
          );
          // Swap cleanly behind the peak-velocity main ribbon (~320ms mobile / ~380ms desktop)
          timers.push(
            window.setTimeout(
              () => onFinishRef.current(),
              540 + (isNarrow ? 290 : 370),
            ),
          );
        }
      }
    }, Math.max(170, Math.min(280, Math.floor(1020 / Math.max(1, replayAgents.length)))));

    return () => {
      window.clearInterval(interval);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [isLiveMode, replayAgents.length]);

  // Live SSE mode: connect to /api/scan-stream, update agent rows in real time, then reveal
  useEffect(() => {
    if (!isLiveMode) return;

    mountTimeRef.current = Date.now();
    skipRequestedRef.current = false;
    finishedRef.current = false;
    resolvedReportRef.current = null;
    finaleTimersRef.current = [];

    setLiveItems(liveScan ? indexProgressItems(liveScan.initialCompleted) : {});
    setLiveCompletedCount(liveScan ? liveScan.initialCompleted.length : 0);
    setLiveReady(false);
    setLiveRevealed(false);
    setSkipWaiting(false);
    setClear(false);
    setBursting(false);

    let alive = true;
    let pollTimer: number | null = null;

    const clearFinaleTimers = () => {
      finaleTimersRef.current.forEach((id) => window.clearTimeout(id));
      finaleTimersRef.current = [];
    };

    const completeImmediately = (rawReport: WrappedReport) => {
      if (!alive || finishedRef.current) return;
      finishedRef.current = true;
      clearFinaleTimers();
      onLiveReportReadyRef.current?.(rawReport);
      onFinishRef.current();
    };

    const handleLiveDone = (rawReport: WrappedReport) => {
      if (!alive || resolvedReportRef.current || finishedRef.current) return;
      resolvedReportRef.current = rawReport;
      onLiveReportReadyRef.current?.(rawReport);
      setLiveCompletedCount(totalLiveAgents);
      setLiveReady(true);

      if (skipRequestedRef.current) {
        completeImmediately(rawReport);
        return;
      }

      const elapsed = Date.now() - mountTimeRef.current;
      const waitMs = Math.max(0, MIN_LIVE_PACING_MS - elapsed);

      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const isNarrow =
        typeof window !== 'undefined' && window.innerWidth <= 980;

      const startFinale = () => {
        if (!alive || finishedRef.current) return;
        setLiveRevealed(true);
        finaleTimersRef.current.push(
          window.setTimeout(() => setClear(true), 180),
        );
        if (prefersReduced) {
          finaleTimersRef.current.push(
            window.setTimeout(() => {
              if (!alive || finishedRef.current) return;
              finishedRef.current = true;
              onFinishRef.current();
            }, 560),
          );
        } else {
          finaleTimersRef.current.push(
            window.setTimeout(() => setBursting(true), 240),
          );
          finaleTimersRef.current.push(
            window.setTimeout(() => onRevealCurtainRef.current?.(), 540),
          );
          finaleTimersRef.current.push(
            window.setTimeout(() => {
              if (!alive || finishedRef.current) return;
              finishedRef.current = true;
              onFinishRef.current();
            }, 540 + (isNarrow ? 290 : 370)),
          );
        }
      };

      if (waitMs > 0) {
        finaleTimersRef.current.push(window.setTimeout(startFinale, waitMs));
      } else {
        startFinale();
      }
    };

    const startFallbackPoll = () => {
      let attempts = 0;
      const poll = async () => {
        if (!alive || resolvedReportRef.current || finishedRef.current) return;
        attempts += 1;
        const local = await fetchLocalReport();
        if (!alive || resolvedReportRef.current || finishedRef.current) return;
        if (local?.completedAgents && local.completedAgents.length > 0) {
          const nextMap = indexProgressItems(local.completedAgents);
          setLiveItems((prev) => ({ ...prev, ...nextMap }));
          setLiveCompletedCount((prev) =>
            Math.min(
              totalLiveAgents,
              Math.max(prev, local.completedAgents?.length ?? 0),
            ),
          );
        }
        if (local?.status === 'ready' && local.report) {
          handleLiveDone(local.report);
          return;
        }
        if (!local || attempts >= 60) {
          handleLiveDone(DEMO_REPORT);
          return;
        }
        pollTimer = window.setTimeout(() => {
          void poll();
        }, 300);
      };
      pollTimer = window.setTimeout(() => {
        void poll();
      }, 250);
    };

    const unsubscribe = subscribeLocalScanStream({
      onAgent: (item) => {
        if (!alive || finishedRef.current) return;
        setLiveItems((prev) => {
          const next = { ...prev, [item.agent]: item };
          const count = Math.min(
            totalLiveAgents,
            Math.max(Object.keys(next).length, item.completed),
          );
          setLiveCompletedCount((cur) => Math.max(cur, count));
          return next;
        });
      },
      onDone: ({ report: finalReport }) => {
        handleLiveDone(finalReport);
      },
      onError: () => {
        startFallbackPoll();
      },
    });

    return () => {
      alive = false;
      unsubscribe();
      clearFinaleTimers();
      if (pollTimer !== null) window.clearTimeout(pollTimer);
    };
  }, [isLiveMode, liveScan, totalLiveAgents]);

  const handleSkip = () => {
    if (!isLiveMode) {
      onFinish();
      return;
    }
    if (resolvedReportRef.current) {
      if (finishedRef.current) return;
      finishedRef.current = true;
      finaleTimersRef.current.forEach((id) => window.clearTimeout(id));
      finaleTimersRef.current = [];
      onLiveReportReadyRef.current?.(resolvedReportRef.current);
      onFinishRef.current();
      return;
    }
    skipRequestedRef.current = true;
    setSkipWaiting(true);
  };

  const pct = isLiveMode
    ? liveReady
      ? 100
      : Math.min(
          99,
          Math.round((liveCompletedCount / Math.max(1, totalLiveAgents)) * 100),
        )
    : Math.min(100, Math.round((hitCount / Math.max(1, replayAgents.length)) * 100));

  const isOpen = isLiveMode
    ? liveRevealed
    : hitCount >= Math.max(1, Math.ceil(replayAgents.length / 2));

  const showRealPortrait = !isLiveMode || liveRevealed;

  return (
    <section className="rip-panel anim-pop" aria-label={t.scanningTitle}>
      <div
        className={`rip-pack-col ${!isOpen ? 'is-wiggling' : 'is-open'} ${bursting ? 'is-bursting' : ''}`}
      >
        <div className="rip-rays" aria-hidden="true" />
        <div className="rip-pack-stack">
          <div className={`pack-tear-cap ${isOpen ? 'is-open' : ''}`}>✂ UNPACKING SSR...</div>
          <div className="pack-body-open">
            <div
              className={`peeking-card ${isOpen ? 'is-rising' : ''} ${clear ? 'is-clear' : ''} ${!showRealPortrait ? 'peeking-card--mystery' : ''}`}
            >
              {showRealPortrait ? (
                <img src={persona.portraitPath} alt={persona.name} />
              ) : (
                <div className="peeking-mystery-inner" aria-hidden="true">
                  <span>✦ SSR ✦</span>
                </div>
              )}
            </div>
            <div className="pack-rarity-tag">
              {showRealPortrait
                ? `★ ${normalizeRarity(report.rarity)} · ${persona.name}`
                : `✦ ${t.packScanningTag} · ${liveCompletedCount}/${totalLiveAgents}`}
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', minInlineSize: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '26px' }}>
            {t.scanningTitle}
          </h1>
          <div className="rip-header-badges">
            {isLiveMode && (
              <span className={`rip-live-badge ${liveReady ? 'is-done' : ''}`}>
                <span className="rip-live-dot" aria-hidden="true" />
                {t.liveScanBadge} {liveCompletedCount}/{totalLiveAgents}
              </span>
            )}
            <span className="rip-pct-badge">{pct}%</span>
          </div>
        </div>

        <div className="bar-track">
          <div className="bar-fill" style={{ inlineSize: `${pct}%` }} />
        </div>

        {isLiveMode ? (
          <div className="scan-agent-grid">
            {ALL_SCAN_AGENT_IDS.map((agentId) => {
              const item = liveItems[agentId];
              const isHit = Boolean(item && item.sessions > 0);
              const isDetectedEmpty = Boolean(item && item.detected && item.sessions === 0);
              const isAbsent = Boolean(item && !item.detected && item.sessions === 0);
              const isPending = !item;

              const rowClass = isHit
                ? 'is-hit'
                : isDetectedEmpty
                  ? 'is-empty'
                  : isAbsent
                    ? 'is-absent'
                    : 'is-pending';

              return (
                <div key={agentId} className={`scan-agent-row ${rowClass}`}>
                  <strong style={{ fontSize: '13px' }}>✦ {AGENT_LABELS[agentId]}</strong>
                  <span
                    className={`scan-agent-pill ${!isHit ? 'scan-agent-pill--muted' : ''}`}
                  >
                    {isPending
                      ? '···'
                      : isHit
                        ? `${item!.sessions} ${t.sessionsUnit}`
                        : isDetectedEmpty
                          ? `0 ${t.sessionsUnit}`
                          : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="scan-agent-grid">
            {replayAgents.map((ag, idx) => (
              <div key={ag.id} className={`scan-agent-row ${idx < hitCount ? 'is-hit' : ''}`}>
                <strong style={{ fontSize: '13px' }}>✦ {AGENT_LABELS[ag.id]}</strong>
                <span className="scan-agent-pill">
                  {ag.sessions} {t.sessionsUnit}
                </span>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-soft)' }}>
            {t.scanningSub}
          </span>
          <button
            className="cel-btn cel-btn--sky cel-btn--sm"
            type="button"
            disabled={isLiveMode && skipWaiting && !liveReady}
            onClick={handleSkip}
          >
            {isLiveMode && skipWaiting && !liveReady ? t.skipWaiting : 'Skip →'}
          </button>
        </div>
      </div>
    </section>
  );
}
