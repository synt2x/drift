import { invoke } from "@tauri-apps/api/core";
import type { AppInfo, Settings } from "./types";

export const api = {
  getSettings: () => invoke<Settings>("get_settings"),
  saveSettings: (settings: Settings) => invoke<Settings>("save_settings", { settings }),
  getAppInfo: () => invoke<AppInfo>("get_app_info"),
  setAlwaysOnTop: (enabled: boolean) => invoke<void>("set_always_on_top", { enabled }),
  showMainWindow: () => invoke<void>("show_main_window"),
  hideMainWindow: () => invoke<void>("hide_main_window"),
  quitApp: () => invoke<void>("quit_app"),
  getPresets: () => invoke<number[]>("get_presets"),
};
