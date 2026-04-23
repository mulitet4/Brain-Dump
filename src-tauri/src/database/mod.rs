pub mod models;
pub mod notes;
pub mod schema;

use sqlx::sqlite::{SqliteConnectOptions, SqlitePool, SqlitePoolOptions};
use std::str::FromStr;
use tauri::{AppHandle, Manager}; // Manager trait provides app.path()

/// Application state holding the database connection pool
#[derive(Clone)]
pub struct DatabaseState {
    pub pool: SqlitePool,
}

/// Initialize the database connection and run migrations
pub async fn initialize_database(app: &AppHandle) -> Result<DatabaseState, String> {
    // Get app data directory for storing the database
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?;

    // Ensure the directory exists
    std::fs::create_dir_all(&app_data_dir)
        .map_err(|e| format!("Failed to create app data dir: {}", e))?;

    let db_path = app_data_dir.join("brain-dump.db");
    let db_url = format!("sqlite:{}", db_path.display());

    println!("Database path: {}", db_path.display());

    // Create connection options
    let options = SqliteConnectOptions::from_str(&db_url)
        .map_err(|e| format!("Invalid database URL: {}", e))?
        .create_if_missing(true);

    // Create connection pool
    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect_with(options)
        .await
        .map_err(|e| format!("Failed to connect to database: {}", e))?;

    // Run migrations
    schema::run_migrations(&pool)
        .await
        .map_err(|e| format!("Failed to run migrations: {}", e))?;

    Ok(DatabaseState { pool })
}
