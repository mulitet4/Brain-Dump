use sqlx::SqlitePool;

/// Run database migrations
pub async fn run_migrations(pool: &SqlitePool) -> Result<(), sqlx::Error> {
    // Enable foreign keys (SQLite requires this to be set per connection)
    sqlx::query("PRAGMA foreign_keys = ON")
        .execute(pool)
        .await?;

    // Create notes table
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS notes (
            id TEXT PRIMARY KEY NOT NULL,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            user_id TEXT NOT NULL,
            tags TEXT NOT NULL DEFAULT '[]',
            type TEXT NOT NULL DEFAULT 'NOTE',
            source TEXT NOT NULL DEFAULT 'web',
            audio_url TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await?;

    // Create indices for better query performance
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_notes_user_id ON notes(user_id)")
        .execute(pool)
        .await?;

    sqlx::query("CREATE INDEX IF NOT EXISTS idx_notes_type ON notes(type)")
        .execute(pool)
        .await?;

    sqlx::query(
        "CREATE INDEX IF NOT EXISTS idx_notes_user_type ON notes(user_id, type)",
    )
    .execute(pool)
    .await?;

    // Create journal entries table
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS journal_entries (
            id TEXT PRIMARY KEY NOT NULL,
            date TEXT NOT NULL,
            content TEXT NOT NULL,
            mood INTEGER NOT NULL DEFAULT 3,
            tags TEXT NOT NULL DEFAULT '[]',
            user_id TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE(user_id, date)
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        "CREATE INDEX IF NOT EXISTS idx_journal_user_id ON journal_entries(user_id)",
    )
    .execute(pool)
    .await?;

    // Create daily tasks table
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS daily_tasks (
            id TEXT PRIMARY KEY NOT NULL,
            date TEXT NOT NULL,
            tasks TEXT NOT NULL DEFAULT '[]',
            categories TEXT NOT NULL DEFAULT '[]',
            user_id TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE(user_id, date)
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        "CREATE INDEX IF NOT EXISTS idx_daily_tasks_user_id ON daily_tasks(user_id)",
    )
    .execute(pool)
    .await?;

    // Create whiteboards table
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS whiteboards (
            id TEXT PRIMARY KEY NOT NULL,
            title TEXT NOT NULL,
            thumbnail TEXT,
            user_id TEXT NOT NULL,
            tags TEXT NOT NULL DEFAULT '[]',
            source TEXT NOT NULL DEFAULT 'web',
            is_archived INTEGER NOT NULL DEFAULT 0,
            grid_enabled INTEGER NOT NULL DEFAULT 1,
            canvas_offset_x REAL NOT NULL DEFAULT 0,
            canvas_offset_y REAL NOT NULL DEFAULT 0,
            items TEXT NOT NULL DEFAULT '[]',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        "CREATE INDEX IF NOT EXISTS idx_whiteboards_user_id ON whiteboards(user_id)",
    )
    .execute(pool)
    .await?;

    println!("✓ Database migrations completed successfully");

    Ok(())
}
