use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder,
};
use tauri_plugin_opener::OpenerExt;

// Database module
mod database;
use database::DatabaseState;

// ─── IPC commands ─────────────────────────────────────────────────────────────

/// JS renderer -> Rust: update tray tooltip with current sync state.
/// Called from pwa-register-workbox.tsx via `invoke('set_sync_status', { status })`.
#[tauri::command]
fn set_sync_status(app: AppHandle, status: String) {
    if let Some(tray) = app.tray_by_id("main-tray") {
        let tip = match status.as_str() {
            "syncing" => "Brain Dump — Syncing…",
            "error" => "Brain Dump — Sync error",
            _ => "Brain Dump",
        };
        let _ = tray.set_tooltip(Some(tip));
    }
}

/// Called from JS renderer to open a URL in the default system browser
#[tauri::command]
fn open_in_browser(app: AppHandle, url: String) {
    let _ = app.opener().open_url(url, None::<&str>);
}

// ─── Entry point ──────────────────────────────────────────────────────────────

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            // ── Initialize database ───────────────────────────────────────────
            let app_handle = app.handle().clone();
            tauri::async_runtime::block_on(async move {
                match database::initialize_database(&app_handle).await {
                    Ok(db_state) => {
                        // Store database state in app managed state
                        app_handle.manage(db_state);
                        println!("✓ Database initialized successfully");
                    }
                    Err(e) => {
                        eprintln!("Failed to initialize database: {}", e);
                        // In production, you might want to show an error dialog
                        // For now, we'll continue without database
                    }
                }
            });

            // ── Main window ───────────────────────────────────────────────────
            // URL comes from env var (dev) or defaults to production deploy.
            // `tauri dev` sets devUrl in tauri.conf.json and the env var lets
            // electron-style overrides work: BRAIN_DUMP_URL=http://... tauri dev
            let app_url = std::env::var("BRAIN_DUMP_URL")
                .unwrap_or_else(|_| "https://braindump.app".to_string());

            WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::External(app_url.parse().expect("invalid BRAIN_DUMP_URL")),
            )
            .title("Brain Dump")
            .inner_size(1280.0, 800.0)
            .min_inner_size(360.0, 600.0)
            // WKWebView (macOS) / WebView2 (Windows) — NOT bundled Chromium
            .title_bar_style(tauri::TitleBarStyle::Overlay)
            .hidden_title(true)
            .build()?;

            // ── System tray ───────────────────────────────────────────────────
            let open_i =
                MenuItem::with_id(app, "open", "Open Brain Dump", true, None::<&str>)?;
            let sync_i =
                MenuItem::with_id(app, "sync", "Sync Now", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit_i =
                MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_i, &sync_i, &sep, &quit_i])?;

            TrayIconBuilder::with_id("main-tray")
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .tooltip("Brain Dump")
                // Template image = adapts to macOS dark/light menu bar automatically
                .icon_as_template(true)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                            // Restore dock icon (hidden when window was closed)
                            #[cfg(target_os = "macos")]
                            let _ = app.show();
                        }
                    }
                    "sync" => {
                        // Emit to all WebView windows — JS listener flushes Dexie queue
                        let _ = app.emit("trigger-sync", ());
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            // ── Background sync loop ──────────────────────────────────────────
            // Pure Rust OS thread — runs independently of the WebView lifecycle.
            // Emits "trigger-sync" every 5 min so the JS sync queue is flushed
            // even when the main window is hidden (app "closed" in tray).
            //
            // Why this is genuinely more native than Electron:
            //   - No Chromium background page needed
            //   - Thread is managed by the OS, not V8
            //   - No background-throttling workarounds required
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                // Wait 30 s for initial page load before first sync attempt
                std::thread::sleep(std::time::Duration::from_secs(30));
                loop {
                    let _ = handle.emit("trigger-sync", ());
                    std::thread::sleep(std::time::Duration::from_secs(5 * 60));
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            // Hide to tray instead of quitting — keeps background sync alive
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
                // Hide dock icon on macOS so it feels truly "closed" to the user
                #[cfg(target_os = "macos")]
                let _ = window.app_handle().hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            set_sync_status,
            open_in_browser,
            database::notes::get_notes,
            database::notes::create_note,
            database::notes::update_note,
            database::notes::delete_note,
            database::notes::merge_notes,
        ])
        .run(tauri::generate_context!())
        .expect("error running Brain Dump");
}
