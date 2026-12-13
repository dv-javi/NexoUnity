mod commands;
mod providers;
mod runtime;

use commands::pty::PtySessionsState;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tauri::Manager;
use tracing_subscriber::{fmt, EnvFilter};

pub fn run() {
    fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new("nexo_unity=info")),
        )
        .init();

    commands::connections::fix_path_env();

    let pty_sessions: PtySessionsState = Arc::new(Mutex::new(HashMap::new()));

    tauri::Builder::default()
        .manage(pty_sessions)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:nexo_unity.db", migrations::get())
                .build(),
        )
        .setup(|app| {
            // One-time DB name migration: nexo_harness.db → nexo_unity.db
            if let Ok(dir) = app.path().app_data_dir() {
                let old_db = dir.join("nexo_harness.db");
                let new_db = dir.join("nexo_unity.db");
                if old_db.exists() && !new_db.exists() {
                    match std::fs::rename(&old_db, &new_db) {
                        Ok(_)  => tracing::info!("Migrated nexo_harness.db → nexo_unity.db"),
                        Err(e) => tracing::warn!("DB migration failed: {e}"),
                    }
                }
            }
            // Fallback: never leave the main window hidden if the splash fails to report back.
            let splash_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_secs(14)).await;
                commands::window::reveal_main(&splash_handle);
            });
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                if let Err(e) = runtime::init(handle).await {
                    tracing::error!("Runtime init failed: {e}");
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::system::get_system_info,
            commands::system::check_tool,
            commands::credentials::store_credential,
            commands::credentials::get_credential,
            commands::credentials::delete_credential,
            commands::credentials::list_credential_keys,
            commands::providers::detect_providers,
            commands::providers::get_provider_status,
            commands::pty::create_pty_session,
            commands::pty::write_pty,
            commands::pty::resize_pty,
            commands::pty::close_pty,
            commands::agents::list_provider_models,
            commands::agents::check_provider_auth,
            commands::agents::start_agent_session,
            commands::mcp::list_mcp_servers,
            commands::mcp::add_mcp_server,
            commands::mcp::remove_mcp_server,
            commands::connections::connect_api_key,
            commands::connections::connect_openrouter_oauth,
            commands::accounts::account_login,
            commands::accounts::account_logout,
            commands::accounts::list_accounts,
            commands::library::library_list,
            commands::chats::chats_list,
            commands::chats::chat_messages,
            commands::library::library_action,
            commands::notch::notch_show,
            commands::notch::notch_expand,
            commands::usage::provider_usage,
            commands::connections::disconnect_provider,
            commands::connections::list_connected_keys,
            commands::connections::open_cli_login,
            commands::auth::auth_restore,
            commands::auth::auth_email_sign_in,
            commands::auth::auth_email_sign_up,
            commands::auth::auth_reset_start,
            commands::auth::auth_verify_code,
            commands::auth::auth_resend_code,
            commands::auth::auth_oauth,
            commands::auth::auth_sign_out,
            commands::auth::auth_avatar,
            commands::window::finish_splash,
            commands::window::replay_splash,
            commands::updater::check_update,
            commands::updater::install_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Nexo Unity");
}

mod migrations {
    use tauri_plugin_sql::Migration;

    pub fn get() -> Vec<Migration> {
        vec![
            Migration {
                version: 1,
                description: "initial schema",
                sql: include_str!("../migrations/001_initial.sql"),
                kind: tauri_plugin_sql::MigrationKind::Up,
            },
            Migration {
                version: 2,
                description: "accounts schema",
                sql: include_str!("../migrations/002_accounts.sql"),
                kind: tauri_plugin_sql::MigrationKind::Up,
            },
            Migration {
                version: 3,
                description: "tasks queue",
                sql: include_str!("../migrations/003_tasks.sql"),
                kind: tauri_plugin_sql::MigrationKind::Up,
            },
            Migration {
                version: 4,
                description: "user accounts and their selected providers",
                sql: include_str!("../migrations/004_user_accounts.sql"),
                kind: tauri_plugin_sql::MigrationKind::Up,
            },
            Migration {
                version: 5,
                description: "session results for the notch",
                sql: include_str!("../migrations/005_session_results.sql"),
                kind: tauri_plugin_sql::MigrationKind::Up,
            },
        ]
    }
}
