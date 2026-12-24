import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { api } from "./api";
import type { AppInfo, Settings, TimerPhase } from "./types";

const MIN_MINUTES = 1;
const MAX_MINUTES = 60;
const DEFAULT_MINUTES = 25;
const RING_RADIUS = 132;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const DEFAULT_SETTINGS: Settings = {
  alwaysOnTop: false,
  soundEnabled: true,
  minimizeToTray: true,
  closeToTray: true,
  globalShortcutEnabled: false,
  lastDurationSeconds: DEFAULT_MINUTES * 60,
};

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function minutesFromSeconds(seconds: number) {
  return clamp(Math.round(seconds / 60), MIN_MINUTES, MAX_MINUTES);
}

function angleFromPointer(clientX: number, clientY: number, rect: DOMRect): number {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = clientX - cx;
  const dy = clientY - cy;
  // 0 degrees at top, clockwise positive.
  const rad = Math.atan2(dx, -dy);
  const deg = (rad * 180) / Math.PI;
  return (deg + 360) % 360;
}

function minutesFromAngle(angleDeg: number): number {
  const raw = (angleDeg / 360) * 60;
  // Snap to whole minutes, but keep 0 -> 60 only when very close to full circle.
  const rounded = Math.round(raw);
  const minutes = rounded === 0 ? 60 : rounded;
  return clamp(minutes, MIN_MINUTES, MAX_MINUTES);
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [phase, setPhase] = useState<TimerPhase>("idle");
  const [durationSeconds, setDurationSeconds] = useState(DEFAULT_MINUTES * 60);
  const [remainingSeconds, setRemainingSeconds] = useState(DEFAULT_MINUTES * 60);
  const [showSettings, setShowSettings] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const phaseRef = useRef<TimerPhase>("idle");
  const durationRef = useRef(durationSeconds);
  const remainingMsRef = useRef(durationSeconds * 1000);
  const endAtRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const lastTickSecondRef = useRef<number>(durationSeconds);
  const reduceMotion = usePrefersReducedMotion();

  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { durationRef.current = durationSeconds; }, [durationSeconds]);

  const persistSettings = useCallback(async (next: Settings) => {
    setSettings(next);
    try {
      const saved = await api.saveSettings(next);
      setSettings(saved);
    } catch (err) {
      console.error(err);
      setNotice("Could not save settings.");
    }
  }, []);

  // Load settings & app info
  useEffect(() => {
    (async () => {
      try {
        const [s, info] = await Promise.all([api.getSettings(), api.getAppInfo()]);
        setSettings(s);
        setAppInfo(info);
        const mins = minutesFromSeconds(s.lastDurationSeconds || DEFAULT_MINUTES * 60);
        const sec = mins * 60;
        setDurationSeconds(sec);
        setRemainingSeconds(sec);
        remainingMsRef.current = sec * 1000;
        durationRef.current = sec;
      } catch (err) {
        console.error(err);
      }
    })();
  }, []);

  const toggleTimerRef = useRef<() => void>(() => {});
  // Tray toggle event
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("tray-toggle-timer", () => {
      toggleTimerRef.current();
    }).then((fn) => { unlisten = fn; }).catch(() => {});
    return () => { if (unlisten) unlisten(); };
  }, []);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const playChime = useCallback(() => {
    if (!settings.soundEnabled) return;
    // A tiny, pleasant chime using Web Audio. No external assets.
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99]; // C5 E5 G5
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const start = now + i * 0.08;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.75);
      });
      // Close context after sound finishes.
      window.setTimeout(() => { void ctx.close(); }, 1200);
    } catch {
      // Sound is optional; ignore failures.
    }
  }, [settings.soundEnabled]);

  const finish = useCallback(() => {
    stopRaf();
    endAtRef.current = null;
    remainingMsRef.current = 0;
    setRemainingSeconds(0);
    setPhase("done");
    phaseRef.current = "done";
    playChime();
  }, [playChime, stopRaf]);

  const tick = useCallback(() => {
    if (phaseRef.current !== "running" || endAtRef.current === null) return;
    const ms = Math.max(0, endAtRef.current - performance.now());
    remainingMsRef.current = ms;
    const sec = Math.ceil(ms / 1000);
    if (sec !== lastTickSecondRef.current) {
      lastTickSecondRef.current = sec;
      setRemainingSeconds(sec);
    }
    if (ms <= 0) {
      finish();
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [finish]);

  const startTimer = useCallback(() => {
    if (phaseRef.current === "running") return;
    const baseMs = remainingMsRef.current > 0 ? remainingMsRef.current : durationRef.current * 1000;
    remainingMsRef.current = baseMs;
    endAtRef.current = performance.now() + baseMs;
    setPhase("running");
    phaseRef.current = "running";
    stopRaf();
    rafRef.current = requestAnimationFrame(tick);
  }, [stopRaf, tick]);

  const pauseTimer = useCallback(() => {
    if (phaseRef.current !== "running") return;
    if (endAtRef.current !== null) {
      remainingMsRef.current = Math.max(0, endAtRef.current - performance.now());
      setRemainingSeconds(Math.ceil(remainingMsRef.current / 1000));
    }
    endAtRef.current = null;
    setPhase("paused");
    phaseRef.current = "paused";
    stopRaf();
  }, [stopRaf]);

  const resetTimer = useCallback((nextDurationSeconds?: number) => {
    stopRaf();
    endAtRef.current = null;
    const dur = clamp(nextDurationSeconds ?? durationRef.current, MIN_MINUTES * 60, MAX_MINUTES * 60);
    durationRef.current = dur;
    remainingMsRef.current = dur * 1000;
    lastTickSecondRef.current = dur;
    setDurationSeconds(dur);
    setRemainingSeconds(dur);
    setPhase("idle");
    phaseRef.current = "idle";
  }, [stopRaf]);

  const toggleTimer = useCallback(() => {
    const p = phaseRef.current;
    if (p === "running") { pauseTimer(); return; }
    if (p === "done") { resetTimer(); startTimer(); return; }
    startTimer();
  }, [pauseTimer, resetTimer, startTimer]);

  useEffect(() => { toggleTimerRef.current = toggleTimer; }, [toggleTimer]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) return;

      if (e.code === "Space") {
        e.preventDefault();
        toggleTimer();
      } else if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        resetTimer();
      } else if (e.key === "Escape") {
        setShowSettings(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleTimer, resetTimer]);

  // Cleanup RAF
  useEffect(() => () => stopRaf(), [stopRaf]);

  const setDurationMinutes = useCallback((minutes: number, persist: boolean) => {
    const mins = clamp(Math.round(minutes), MIN_MINUTES, MAX_MINUTES);
    const sec = mins * 60;
    resetTimer(sec);
    if (persist) {
      const next = { ...settings, lastDurationSeconds: sec };
      void persistSettings(next);
    } else {
      setSettings((s) => ({ ...s, lastDurationSeconds: sec }));
    }
  }, [persistSettings, resetTimer, settings]);

  // Drag to set time (idle/paused/done only)
  const onRingPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phaseRef.current === "running") return;
    if (e.button !== 0) return;
    const el = ringRef.current;
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    setIsDragging(true);
    const rect = el.getBoundingClientRect();
    const mins = minutesFromAngle(angleFromPointer(e.clientX, e.clientY, rect));
    const sec = mins * 60;
    durationRef.current = sec;
    remainingMsRef.current = sec * 1000;
    lastTickSecondRef.current = sec;
    setDurationSeconds(sec);
    setRemainingSeconds(sec);
    setPhase("idle");
    phaseRef.current = "idle";
  };

  const onRingPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const el = ringRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mins = minutesFromAngle(angleFromPointer(e.clientX, e.clientY, rect));
    const sec = mins * 60;
    if (sec !== durationRef.current) {
      durationRef.current = sec;
      remainingMsRef.current = sec * 1000;
      lastTickSecondRef.current = sec;
      setDurationSeconds(sec);
      setRemainingSeconds(sec);
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    const el = ringRef.current;
    if (el && el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    // Persist chosen duration.
    const next = { ...settings, lastDurationSeconds: durationRef.current };
    void persistSettings(next);
  };

  const toggleAlwaysOnTop = async () => {
    const next = { ...settings, alwaysOnTop: !settings.alwaysOnTop };
    setSettings(next);
    try {
      await api.setAlwaysOnTop(next.alwaysOnTop);
      await persistSettings(next);
    } catch (err) {
      console.error(err);
      setNotice("Could not change always-on-top.");
      setSettings(settings);
    }
  };

  const updateSetting = async (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    await persistSettings(next);
  };

  // Ring represents remaining time as a fraction of a 60-minute circle.
  // When done, show the full selected duration as a completed ring.
  const ringFraction = useMemo(() => {
    const seconds = phase === "done" ? durationSeconds : remainingSeconds;
    return clamp(seconds / (MAX_MINUTES * 60), 0, 1);
  }, [phase, remainingSeconds, durationSeconds]);

  const dashOffset = RING_CIRCUMFERENCE * (1 - ringFraction);
  // Handle position follows the end of the remaining arc.
  const handleAngleDeg = ringFraction * 360 - 90;
  const handleAngle = handleAngleDeg * (Math.PI / 180);
  const handleX = 160 + RING_RADIUS * Math.cos(handleAngle);
  const handleY = 160 + RING_RADIUS * Math.sin(handleAngle);

  const statusLabel = phase === "running" ? "Focusing"
    : phase === "paused" ? "Paused"
    : phase === "done" ? "Time’s up"
    : "Ready to drift";

  const primaryLabel = phase === "running" ? "Pause"
    : phase === "paused" ? "Resume"
    : phase === "done" ? "Start again"
    : "Start";

  return (
    <div className={`app ${reduceMotion ? "reduce-motion" : ""}`}>
      <div className="bg-glow bg-glow-a" aria-hidden="true" />
      <div className="bg-glow bg-glow-b" aria-hidden="true" />

      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="7.5" stroke="rgba(125,211,252,0.35)" strokeWidth="2" />
              <path d="M12 4.5a7.5 7.5 0 0 1 7.5 7.5" stroke="#7dd3fc" strokeWidth="2" strokeLinecap="round" />
              <circle cx="12" cy="4.5" r="1.5" fill="#edf5f7" />
            </svg>
          </div>
          <span className="brand-name">Drift</span>
        </div>
        <div className="topbar-actions">
          <button
            className={`icon-btn ${settings.alwaysOnTop ? "active" : ""}`}
            onClick={toggleAlwaysOnTop}
            title={settings.alwaysOnTop ? "Always on top: on" : "Always on top: off"}
            aria-pressed={settings.alwaysOnTop}
            aria-label="Toggle always on top"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M9 4h6l-1 5 3 3v2h-5v5l-1 1-1-1v-5H5v-2l3-3-1-5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            className={`icon-btn ${showSettings ? "active" : ""}`}
            onClick={() => setShowSettings((v) => !v)}
            title="Settings"
            aria-pressed={showSettings}
            aria-label="Open settings"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" stroke="currentColor" strokeWidth="1.6"/>
              <path d="M4.5 12a7.5 7.5 0 0 1 .1-1.2l-2.1-1.6 1.8-3.1 2.5 1a7.6 7.6 0 0 1 2.1-1.2l.4-2.7h3.6l.4 2.7c.8.3 1.5.7 2.1 1.2l2.5-1 1.8 3.1-2.1 1.6a7.5 7.5 0 0 1 0 2.4l2.1 1.6-1.8 3.1-2.5-1a7.6 7.6 0 0 1-2.1 1.2l-.4 2.7H9.3l-.4-2.7a7.6 7.6 0 0 1-2.1-1.2l-2.5 1-1.8-3.1 2.1-1.6A7.5 7.5 0 0 1 4.5 12Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
      </header>

      <main className="main">
        <p className={`status ${phase === "done" ? "status-done" : ""}`} aria-live="polite">
          <span className={`status-dot ${phase === "running" ? "running" : ""} ${phase === "done" ? "done" : ""}`} aria-hidden="true" />
          {statusLabel}
        </p>

        <div
          className={`ring-wrap ${isDragging ? "dragging" : ""} ${phase !== "running" ? "editable" : ""}`}
          ref={ringRef}
          onPointerDown={onRingPointerDown}
          onPointerMove={onRingPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          role="slider"
          aria-label="Focus duration"
          aria-valuemin={MIN_MINUTES}
          aria-valuemax={MAX_MINUTES}
          aria-valuenow={Math.round(durationSeconds / 60)}
          aria-valuetext={`${Math.round(durationSeconds / 60)} minutes`}
          tabIndex={phase === "running" ? -1 : 0}
          onKeyDown={(e) => {
            if (phaseRef.current === "running") return;
            if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); setDurationMinutes(durationSeconds / 60 + 1, true); }
            if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); setDurationMinutes(durationSeconds / 60 - 1, true); }
          }}
        >
          <svg className="ring-svg" width="320" height="320" viewBox="0 0 320 320">
            <defs>
              <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#7dd3fc" />
                <stop offset="100%" stopColor="#6ee7d8" />
              </linearGradient>
              <filter id="glow">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <circle cx="160" cy="160" r={RING_RADIUS} className="ring-track" />
            <circle
              cx="160"
              cy="160"
              r={RING_RADIUS}
              className={`ring-progress ${phase === "done" ? "done" : ""}`}
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              style={{ transition: isDragging || reduceMotion ? "none" : "stroke-dashoffset 220ms cubic-bezier(0.23, 1, 0.32, 1)" }}
            />
            {/* Handle */}
            <g style={{ transition: isDragging || reduceMotion ? "none" : "transform 220ms cubic-bezier(0.23, 1, 0.32, 1)" }}>
              <circle cx={handleX} cy={handleY} r="10" className="ring-handle-outer" />
              <circle cx={handleX} cy={handleY} r="4.5" className="ring-handle-inner" />
            </g>
          </svg>
          <div className="ring-center">
            <div className="time">{formatTime(remainingSeconds)}</div>
            <div className="time-label">{phase === "done" ? "done" : `${Math.round(durationSeconds / 60)} min focus`}</div>
          </div>
        </div>

        <p className="hint">
          {phase === "running" ? "Let it run. You can pause anytime." : "Drag the ring to set time."}
        </p>

        <div className="presets" aria-label="Presets">
          {[5, 15, 25, 45, 60].map((m) => {
            const active = Math.round(durationSeconds / 60) === m;
            return (
              <button
                key={m}
                className={`preset ${active ? "active" : ""}`}
                onClick={() => setDurationMinutes(m, true)}
                disabled={phase === "running"}
                aria-pressed={active}
              >
                {m}m
              </button>
            );
          })}
        </div>

        <div className="controls">
          <button className="btn btn-secondary" onClick={() => resetTimer()} aria-label="Reset timer">
            Reset
          </button>
          <button className={`btn btn-primary ${phase === "running" ? "running" : ""}`} onClick={toggleTimer} aria-label={primaryLabel}>
            {primaryLabel}
          </button>
        </div>

        <p className="shortcut-hint">
          <kbd>Space</kbd> start / pause <span className="sep">·</span> <kbd>R</kbd> reset
        </p>
      </main>

      <footer className="footer">
        <span className="footer-note">drift, gently.</span>
        <span className="footer-version">v{appInfo?.version ?? "0.1.0"}</span>
      </footer>

      {showSettings && (
        <div className="settings-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowSettings(false); }}>
          <div className="settings-panel" role="dialog" aria-modal="true" aria-label="Settings">
            <div className="settings-header">
              <div>
                <h2>Settings</h2>
                <p className="settings-sub">Make Drift feel at home.</p>
              </div>
              <button className="icon-btn" onClick={() => setShowSettings(false)} aria-label="Close settings">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
                </svg>
              </button>
            </div>

            <div className="settings-list">
              <label className="setting-row">
                <div className="setting-text">
                  <span className="setting-title">Always on top</span>
                  <span className="setting-desc">Keep Drift above other windows.</span>
                </div>
                <span className="toggle">
                  <input type="checkbox" checked={settings.alwaysOnTop} onChange={toggleAlwaysOnTop} />
                  <span className="toggle-ui" aria-hidden="true" />
                </span>
              </label>

              <label className="setting-row">
                <div className="setting-text">
                  <span className="setting-title">Completion sound</span>
                  <span className="setting-desc">Play a soft chime when the timer ends.</span>
                </div>
                <span className="toggle">
                  <input type="checkbox" checked={settings.soundEnabled} onChange={(e) => updateSetting({ soundEnabled: e.target.checked })} />
                  <span className="toggle-ui" aria-hidden="true" />
                </span>
              </label>

              <label className="setting-row">
                <div className="setting-text">
                  <span className="setting-title">Minimize to tray</span>
                  <span className="setting-desc">Keep Drift running in the system tray.</span>
                </div>
                <span className="toggle">
                  <input type="checkbox" checked={settings.minimizeToTray} onChange={(e) => updateSetting({ minimizeToTray: e.target.checked })} />
                  <span className="toggle-ui" aria-hidden="true" />
                </span>
              </label>

              <label className="setting-row">
                <div className="setting-text">
                  <span className="setting-title">Close to tray</span>
                  <span className="setting-desc">Closing the window hides Drift instead of quitting.</span>
                </div>
                <span className="toggle">
                  <input type="checkbox" checked={settings.closeToTray} onChange={(e) => updateSetting({ closeToTray: e.target.checked })} />
                  <span className="toggle-ui" aria-hidden="true" />
                </span>
              </label>
            </div>

            <div className="settings-meta">
              <div className="meta-row"><span>Version</span><span>v{appInfo?.version ?? "0.1.0"}</span></div>
              <div className="meta-row"><span>Config</span><span className="meta-path" title={appInfo?.configPath ?? ""}>{appInfo?.configPath ?? "—"}</span></div>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="notice" role="status">
          <span>{notice}</span>
          <button className="notice-close" onClick={() => setNotice(null)} aria-label="Dismiss">×</button>
        </div>
      )}
    </div>
  );
}
