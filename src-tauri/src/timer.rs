/// Minimum allowed duration in seconds (1 minute).
pub const MIN_SECONDS: u32 = 60;
/// Maximum allowed duration in seconds (180 minutes).
pub const MAX_SECONDS: u32 = 180 * 60;
/// Default duration in seconds (25 minutes).
pub const DEFAULT_SECONDS: u32 = 25 * 60;
/// Preset durations shown in the UI, in minutes.
pub const PRESETS_MINUTES: [u32; 5] = [5, 15, 25, 45, 60];

/// Clamp a duration (in seconds) to the supported range and round to whole minutes
/// when `snap_minutes` is true. Always returns at least MIN_SECONDS.
pub fn normalize_duration(seconds: u32, snap_minutes: bool) -> u32 {
    let clamped = seconds.clamp(MIN_SECONDS, MAX_SECONDS);
    if snap_minutes {
        // Round to nearest minute, but keep within bounds.
        let minutes = ((clamped as f32) / 60.0).round() as u32;
        (minutes * 60).clamp(MIN_SECONDS, MAX_SECONDS)
    } else {
        clamped
    }
}

/// Format seconds as MM:SS. Values above 99 minutes are shown as H:MM:SS.
pub fn format_time(total_seconds: u32) -> String {
    let hours = total_seconds / 3600;
    let minutes = (total_seconds % 3600) / 60;
    let seconds = total_seconds % 60;
    if hours > 0 {
        format!("{hours}:{minutes:02}:{seconds:02}")
    } else {
        format!("{minutes:02}:{seconds:02}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_duration_clamps_low_and_high() {
        assert_eq!(normalize_duration(10, false), MIN_SECONDS);
        assert_eq!(normalize_duration(999_999, false), MAX_SECONDS);
        assert_eq!(normalize_duration(25 * 60, false), 25 * 60);
    }

    #[test]
    fn normalize_duration_snaps_to_minutes() {
        // 90 seconds rounds to 2 minutes.
        assert_eq!(normalize_duration(90, true), 120);
        // 89 seconds rounds to 1 minute (minimum).
        assert_eq!(normalize_duration(89, true), 60);
        // 29 minutes 31 seconds rounds to 30 minutes.
        assert_eq!(normalize_duration(29 * 60 + 31, true), 30 * 60);
    }

    #[test]
    fn format_time_renders_mm_ss_and_hours() {
        assert_eq!(format_time(0), "00:00");
        assert_eq!(format_time(5), "00:05");
        assert_eq!(format_time(65), "01:05");
        assert_eq!(format_time(25 * 60), "25:00");
        assert_eq!(format_time(3600 + 61), "1:01:01");
    }

    #[test]
    fn presets_are_in_range() {
        for minutes in PRESETS_MINUTES {
            let seconds = minutes * 60;
            assert!(seconds >= MIN_SECONDS);
            assert!(seconds <= MAX_SECONDS);
            assert_eq!(normalize_duration(seconds, false), seconds);
        }
    }
}
