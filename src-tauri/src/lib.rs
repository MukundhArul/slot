use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, LogicalSize, Manager, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

const DATA_FILENAME: &str = "slot-data.json";
const TRAY_ID: &str = "slot-tray";

#[derive(Default)]
struct SavedWindowSize(Mutex<Option<(f64, f64)>>);

fn resolve_data_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(dir.join(DATA_FILENAME))
}

#[tauri::command]
fn get_data_path(app: AppHandle) -> Result<String, String> {
    let path = resolve_data_file(&app)?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
fn load_store_data(app: AppHandle) -> Result<Option<String>, String> {
    let path = resolve_data_file(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(&path).map_err(|e| format!("Failed to read store: {e}"))?;
    if content.trim().is_empty() {
        return Ok(None);
    }
    Ok(Some(content))
}

#[tauri::command]
fn save_store_data(app: AppHandle, payload: String) -> Result<(), String> {
    let path = resolve_data_file(&app)?;
    if payload.trim().is_empty() {
        if path.exists() {
            fs::remove_file(&path).map_err(|e| format!("Failed to clear store: {e}"))?;
        }
        return Ok(());
    }

    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, payload.as_bytes())
        .map_err(|e| format!("Failed to write temp store: {e}"))?;
    fs::rename(&tmp_path, &path).map_err(|e| format!("Failed to commit store: {e}"))?;
    Ok(())
}

#[tauri::command]
fn set_mini_mode(
    app: AppHandle,
    saved: tauri::State<'_, SavedWindowSize>,
    enabled: bool,
) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window not found".to_string())?;

    if enabled {
        if window.is_maximized().unwrap_or(false) {
            let _ = window.unmaximize();
        }
        if let (Ok(size), Ok(scale)) = (window.inner_size(), window.scale_factor()) {
            let logical = size.to_logical::<f64>(scale);
            if logical.width >= 500.0 && logical.height >= 420.0 {
                if let Ok(mut guard) = saved.0.lock() {
                    *guard = Some((logical.width, logical.height));
                }
            }
        }
        window
            .set_min_size(Some(LogicalSize::new(300.0, 280.0)))
            .map_err(|e| e.to_string())?;
        window
            .set_size(LogicalSize::new(340.0, 340.0))
            .map_err(|e| e.to_string())?;
        window
            .set_always_on_top(true)
            .map_err(|e| e.to_string())?;
    } else {
        window
            .set_always_on_top(false)
            .map_err(|e| e.to_string())?;
        window
            .set_min_size(Some(LogicalSize::new(760.0, 540.0)))
            .map_err(|e| e.to_string())?;

        let (w, h) = saved
            .0
            .lock()
            .ok()
            .and_then(|mut g| g.take())
            .unwrap_or((1280.0, 820.0));
        window
            .set_size(LogicalSize::new(w, h))
            .map_err(|e| e.to_string())?;
    }

    Ok(())
}

#[tauri::command]
fn update_tray_tooltip(app: AppHandle, tooltip: String) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let _ = tray.set_tooltip(Some(&tooltip));
    }
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn get_autostart_enabled() -> Result<bool, String> {
    use winreg::enums::{HKEY_CURRENT_USER, KEY_READ};
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let Ok(key) = hkcu.open_subkey_with_flags(
        "Software\\Microsoft\\Windows\\CurrentVersion\\Run",
        KEY_READ,
    ) else {
        return Ok(false);
    };
    Ok(key.get_value::<String, _>("SLOT").is_ok())
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn set_autostart_enabled(enabled: bool) -> Result<(), String> {
    use winreg::enums::{HKEY_CURRENT_USER, KEY_WRITE};
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu
        .create_subkey_with_flags(
            "Software\\Microsoft\\Windows\\CurrentVersion\\Run",
            KEY_WRITE,
        )
        .map_err(|e| format!("Failed to open Run key: {e}"))?;

    if enabled {
        let exe = std::env::current_exe().map_err(|e| format!("Failed to resolve exe path: {e}"))?;
        let value = format!("\"{}\" --minimized", exe.to_string_lossy());
        key.set_value("SLOT", &value)
            .map_err(|e| format!("Failed to enable autostart: {e}"))?;
    } else {
        let _ = key.delete_value("SLOT");
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn macos_plist_path(app: &AppHandle) -> Result<PathBuf, String> {
    let home = app
        .path()
        .home_dir()
        .map_err(|e| format!("Failed to resolve home dir: {e}"))?;
    Ok(home.join("Library/LaunchAgents/com.slot.planner.plist"))
}

#[cfg(target_os = "macos")]
#[tauri::command]
fn get_autostart_enabled(app: AppHandle) -> Result<bool, String> {
    Ok(macos_plist_path(&app)?.exists())
}

#[cfg(target_os = "macos")]
#[tauri::command]
fn set_autostart_enabled(app: AppHandle, enabled: bool) -> Result<(), String> {
    let path = macos_plist_path(&app)?;
    if enabled {
        let exe = std::env::current_exe().map_err(|e| format!("Failed to resolve exe path: {e}"))?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("Failed to create LaunchAgents: {e}"))?;
        }
        let plist = format!(
            "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n<plist version=\"1.0\"><dict><key>Label</key><string>com.slot.planner</string><key>ProgramArguments</key><array><string>{}</string><string>--minimized</string></array><key>RunAtLoad</key><true/></dict></plist>\n",
            exe.to_string_lossy()
        );
        fs::write(&path, plist).map_err(|e| format!("Failed to write LaunchAgent: {e}"))?;
    } else if path.exists() {
        fs::remove_file(&path).map_err(|e| format!("Failed to remove LaunchAgent: {e}"))?;
    }
    Ok(())
}

#[cfg(all(unix, not(target_os = "macos")))]
fn linux_autostart_path(app: &AppHandle) -> Result<PathBuf, String> {
    let cfg = app
        .path()
        .config_dir()
        .map_err(|e| format!("Failed to resolve config dir: {e}"))?;
    Ok(cfg.join("autostart/slot.desktop"))
}

#[cfg(all(unix, not(target_os = "macos")))]
#[tauri::command]
fn get_autostart_enabled(app: AppHandle) -> Result<bool, String> {
    Ok(linux_autostart_path(&app)?.exists())
}

#[cfg(all(unix, not(target_os = "macos")))]
#[tauri::command]
fn set_autostart_enabled(app: AppHandle, enabled: bool) -> Result<(), String> {
    let path = linux_autostart_path(&app)?;
    if enabled {
        let exe = std::env::current_exe().map_err(|e| format!("Failed to resolve exe path: {e}"))?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("Failed to create autostart dir: {e}"))?;
        }
        let desktop = format!(
            "[Desktop Entry]\nType=Application\nName=SLOT\nExec=\"{}\" --minimized\nX-GNOME-Autostart-enabled=true\n",
            exe.to_string_lossy()
        );
        fs::write(&path, desktop).map_err(|e| format!("Failed to write autostart entry: {e}"))?;
    } else if path.exists() {
        fs::remove_file(&path).map_err(|e| format!("Failed to remove autostart entry: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn read_ics_file(path: String) -> Result<String, String> {
    let pb = PathBuf::from(&path);
    let ext = pb
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_lowercase())
        .unwrap_or_default();
    if ext != "ics" && ext != "ical" {
        return Err("Only .ics or .ical calendar files can be imported".to_string());
    }
    let meta = fs::metadata(&pb).map_err(|e| format!("Failed to inspect file: {e}"))?;
    if meta.len() > 5 * 1024 * 1024 {
        return Err("Calendar file exceeds 5 MB limit".to_string());
    }
    fs::read_to_string(&pb).map_err(|e| format!("Failed to read .ics file: {e}"))
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

fn show_main_window(app: &AppHandle, focus_cli: bool) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        if focus_cli {
            let _ = window.emit("slot://focus-cli", ());
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(SavedWindowSize::default())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app, false);
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        show_main_window(app, true);
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            get_data_path,
            load_store_data,
            save_store_data,
            set_mini_mode,
            update_tray_tooltip,
            get_autostart_enabled,
            set_autostart_enabled,
            read_ics_file,
            quit_app
        ])
        .setup(|app| {
            if std::env::args().any(|arg| arg == "--minimized") {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
            }

            let show_item = MenuItem::with_id(app, "show", "Show SLOT", true, None::<&str>)?;
            let cli_item =
                MenuItem::with_id(app, "focus_cli", "Quick Command (/)", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit SLOT", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &cli_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::with_id(TRAY_ID)
                .menu(&menu)
                .tooltip("SLOT // Local Planner")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app, false),
                    "focus_cli" => show_main_window(app, true),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle(), false);
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            tray_builder.build(app)?;

            let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
            let _ = app.global_shortcut().register(shortcut);

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running SLOT desktop application");
}
