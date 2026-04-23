use crate::database::{models::*, DatabaseState};
use sqlx::SqlitePool;
use tauri::State;

// ─── Internal helpers (take &SqlitePool directly so they're reusable) ─────────

async fn db_get_notes(pool: &SqlitePool, user_id: &str) -> Result<Vec<Note>, String> {
    let notes = sqlx::query_as::<_, Note>(
        "SELECT id, title, content, user_id, tags, type, source, audio_url, created_at, updated_at \
         FROM notes \
         WHERE user_id = ? AND type = 'NOTE' \
         ORDER BY created_at DESC",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(|e| format!("Failed to fetch notes: {}", e))?;

    Ok(notes)
}

async fn db_create_note(
    pool: &SqlitePool,
    user_id: &str,
    title: &str,
    content: &str,
    id: Option<String>,
    tags: Option<Vec<String>>,
) -> Result<Note, String> {
    let note_id = id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let tags_json = serde_json::to_string(&tags.unwrap_or_default())
        .map_err(|e| format!("Failed to serialize tags: {}", e))?;
    let now = chrono::Utc::now().to_rfc3339();

    sqlx::query(
        "INSERT INTO notes (id, user_id, title, content, tags, type, created_at, updated_at) \
         VALUES (?, ?, ?, ?, ?, 'NOTE', ?, ?)",
    )
    .bind(&note_id)
    .bind(user_id)
    .bind(title)
    .bind(content)
    .bind(&tags_json)
    .bind(&now)
    .bind(&now)
    .execute(pool)
    .await
    .map_err(|e| format!("Failed to create note: {}", e))?;

    sqlx::query_as::<_, Note>(
        "SELECT id, title, content, user_id, tags, type, source, audio_url, created_at, updated_at \
         FROM notes WHERE id = ?",
    )
    .bind(&note_id)
    .fetch_one(pool)
    .await
    .map_err(|e| format!("Failed to fetch created note: {}", e))
}

async fn db_update_note(
    pool: &SqlitePool,
    note_id: &str,
    user_id: &str,
    title: &str,
    content: &str,
    tags: Option<Vec<String>>,
) -> Result<Note, String> {
    let now = chrono::Utc::now().to_rfc3339();

    match tags {
        Some(tag_list) => {
            let tags_json = serde_json::to_string(&tag_list)
                .map_err(|e| format!("Failed to serialize tags: {}", e))?;
            sqlx::query(
                "UPDATE notes SET title = ?, content = ?, tags = ?, updated_at = ? \
                 WHERE id = ? AND user_id = ?",
            )
            .bind(title)
            .bind(content)
            .bind(&tags_json)
            .bind(&now)
            .bind(note_id)
            .bind(user_id)
            .execute(pool)
            .await
            .map_err(|e| format!("Failed to update note: {}", e))?;
        }
        None => {
            sqlx::query(
                "UPDATE notes SET title = ?, content = ?, updated_at = ? \
                 WHERE id = ? AND user_id = ?",
            )
            .bind(title)
            .bind(content)
            .bind(&now)
            .bind(note_id)
            .bind(user_id)
            .execute(pool)
            .await
            .map_err(|e| format!("Failed to update note: {}", e))?;
        }
    }

    sqlx::query_as::<_, Note>(
        "SELECT id, title, content, user_id, tags, type, source, audio_url, created_at, updated_at \
         FROM notes WHERE id = ? AND user_id = ?",
    )
    .bind(note_id)
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(|e| format!("Failed to fetch updated note: {}", e))
}

async fn db_delete_note(pool: &SqlitePool, note_id: &str, user_id: &str) -> Result<bool, String> {
    let result = sqlx::query("DELETE FROM notes WHERE id = ? AND user_id = ?")
        .bind(note_id)
        .bind(user_id)
        .execute(pool)
        .await
        .map_err(|e| format!("Failed to delete note: {}", e))?;

    Ok(result.rows_affected() > 0)
}

// ─── Tauri commands (thin wrappers — all logic lives in db_* helpers) ─────────

#[tauri::command]
pub async fn get_notes(
    user_id: String,
    state: State<'_, DatabaseState>,
) -> Result<Vec<Note>, String> {
    db_get_notes(&state.pool, &user_id).await
}

#[tauri::command]
pub async fn create_note(
    user_id: String,
    title: String,
    content: String,
    id: Option<String>,
    tags: Option<Vec<String>>,
    state: State<'_, DatabaseState>,
) -> Result<Note, String> {
    db_create_note(&state.pool, &user_id, &title, &content, id, tags).await
}

#[tauri::command]
pub async fn update_note(
    note_id: String,
    user_id: String,
    title: String,
    content: String,
    tags: Option<Vec<String>>,
    state: State<'_, DatabaseState>,
) -> Result<Note, String> {
    db_update_note(&state.pool, &note_id, &user_id, &title, &content, tags).await
}

#[tauri::command]
pub async fn delete_note(
    note_id: String,
    user_id: String,
    state: State<'_, DatabaseState>,
) -> Result<bool, String> {
    db_delete_note(&state.pool, &note_id, &user_id).await
}

#[tauri::command]
pub async fn merge_notes(
    note_ids: Vec<String>,
    user_id: String,
    title: Option<String>,
    state: State<'_, DatabaseState>,
) -> Result<Note, String> {
    let pool = state.pool.clone(); // SqlitePool is Clone (Arc internally)

    if note_ids.is_empty() {
        return Err("No notes provided to merge".to_string());
    }

    // Fetch all notes to merge, preserving creation order
    let mut notes: Vec<Note> = Vec::new();
    for note_id in &note_ids {
        let note = sqlx::query_as::<_, Note>(
            "SELECT id, title, content, user_id, tags, type, source, audio_url, created_at, updated_at \
             FROM notes WHERE id = ? AND user_id = ?",
        )
        .bind(note_id)
        .bind(&user_id)
        .fetch_one(&pool)
        .await
        .map_err(|e| format!("Failed to fetch note {}: {}", note_id, e))?;
        notes.push(note);
    }

    notes.sort_by(|a, b| a.created_at.cmp(&b.created_at));

    let merged_content = notes
        .iter()
        .map(|n| n.content.as_str())
        .collect::<Vec<_>>()
        .join("\n\n---\n\n");

    let merged_title = title.unwrap_or_else(|| {
        notes
            .first()
            .map(|n| format!("Merged: {}", n.title))
            .unwrap_or_else(|| "Merged Notes".to_string())
    });

    // Collect unique tags across all notes
    let mut all_tags: Vec<String> = Vec::new();
    for note in &notes {
        if let Ok(tags) = serde_json::from_str::<Vec<String>>(&note.tags) {
            for tag in tags {
                if !all_tags.contains(&tag) {
                    all_tags.push(tag);
                }
            }
        }
    }

    let merged = db_create_note(&pool, &user_id, &merged_title, &merged_content, None, Some(all_tags)).await?;

    for note_id in &note_ids {
        db_delete_note(&pool, note_id, &user_id).await?;
    }

    Ok(merged)
}
