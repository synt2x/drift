export type TimerPhase = "idle" | "running" | "paused" | "done";

export interface Settings {
  alwaysOnTop: boolean;
  soundEnabled: boolean;
  minimizeToTray: boolean;
  closeToTray: boolean;
  globalShortcutEnabled: boolean;
  lastDurationSeconds: number;
}

export interface AppInfo {
  version: string;
  name: string;
  configPath: string;
}
