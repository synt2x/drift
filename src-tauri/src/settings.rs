use std::fs;
use std::path::PathBuf;

use directories::ProjectDirs;
use serde::{Deserialize, Serialize};
use thiserror::Error;

use crate::timer::{self, DEFAULT_SECONDS};

#[derive(Debug, Error)]
pub enum SettingsError {
    #[error("could not determine a config directory for Drift")]
    NoConfigDir,
    #[error("failed to read settings from {path}: {source}")]
    Read {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("failed to parse settings from {path}: {source}")]
    Parse {
        path: PathBuf,
        #[source]
        source: serde_json::Error,
    },
    #[error("failed to create settings directory {path}: {source}")]
    CreateDir {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("failed to write settings to {path}: {source}")]
    Write {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("failed to serialize settings: {0}")]
    Serialize(#[from] serde_json::Error),
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub always_on_top: bool,
    pub sound_enabled: bool,
    pub minimize_to_tray: bool,
    pub close_to_tray: bool,
    pub global_shortcut_enabled: bool,
    pub last_duration_seconds: u32,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            always_on_top: false,
            sound_enabled: true,
            minimize_to_tray: true,
            close_to_tray: true,
            global_shortcut_enabled: false,
            last_duration_seconds: DEFAULT_SECONDS,
        }
    }
}

impl Settings {
    /// Return a copy with values clamped to safe ranges.
    pub fn sanitized(&self) -> Self {
        Self {
            last_duration_seconds: timer::normalize_duration(self.last_duration_seconds, false),
            ..self.clone()
        }
    }
}

fn config_path() -> Result<PathBuf, SettingsError> {
    let dirs = ProjectDirs::from("com", "synt2x", "Drift").ok_or(SettingsError::NoConfigDir)?;
    Ok(dirs.config_dir().join("settings.json"))
}

pub fn load() -> Result<Settings, SettingsError> {
    let path = config_path()?;
    if !path.exists() {
        return Ok(Settings::default());
    }
    let contents = fs::read_to_string(&path).map_err(|source| SettingsError::Read {
        path: path.clone(),
        source,
    })?;
    let settings: Settings =
        serde_json::from_str(&contents).map_err(|source| SettingsError::Parse { path, source })?;
    Ok(settings.sanitized())
}

pub fn save(settings: &Settings) -> Result<Settings, SettingsError> {
    let path = config_path()?;
    let dir = path
        .parent()
        .ok_or(SettingsError::NoConfigDir)?
        .to_path_buf();
    fs::create_dir_all(&dir).map_err(|source| SettingsError::CreateDir {
        path: dir.clone(),
        source,
    })?;
    let sanitized = settings.sanitized();
    let json = serde_json::to_string_pretty(&sanitized)?;
    fs::write(&path, json).map_err(|source| SettingsError::Write { path, source })?;
    Ok(sanitized)
}

pub fn config_file_path() -> Result<String, SettingsError> {
    Ok(config_path()?.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_settings_are_sane() {
        let s = Settings::default();
        assert_eq!(s.last_duration_seconds, DEFAULT_SECONDS);
        assert!(s.sound_enabled);
        assert!(!s.always_on_top);
    }

    #[test]
    fn sanitized_clamps_duration() {
        let s = Settings {
            last_duration_seconds: 10,
            ..Settings::default()
        };
        let sanitized = s.sanitized();
        assert_eq!(sanitized.last_duration_seconds, timer::MIN_SECONDS);

        let s = Settings {
            last_duration_seconds: 999_999,
            ..Settings::default()
        };
        assert_eq!(s.sanitized().last_duration_seconds, timer::MAX_SECONDS);
    }
}
