use serde::{Deserialize, Serialize};

/// Note model matching the database schema
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Note {
    pub id: String,
    pub title: String,
    pub content: String,
    pub user_id: String,
    pub tags: String, // JSON array stored as string
    #[sqlx(rename = "type")]
    #[serde(rename = "type")]
    pub note_type: String,
    pub source: String,
    pub audio_url: Option<String>,
    pub created_at: String, // ISO 8601 datetime string
    pub updated_at: String, // ISO 8601 datetime string
}

/// Journal entry model
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct JournalEntry {
    pub id: String,
    pub date: String, // YYYY-MM-DD
    pub content: String,
    pub mood: i32,
    pub tags: String, // JSON array stored as string
    pub user_id: String,
    pub created_at: String,
    pub updated_at: String,
}

/// Daily tasks model
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct DailyTasks {
    pub id: String,
    pub date: String, // YYYY-MM-DD
    pub tasks: String, // JSON array stored as string
    pub categories: String, // JSON array stored as string
    pub user_id: String,
    pub created_at: String,
    pub updated_at: String,
}

/// Whiteboard model
#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Whiteboard {
    pub id: String,
    pub title: String,
    pub thumbnail: Option<String>,
    pub user_id: String,
    pub tags: String, // JSON array stored as string
    pub source: String,
    pub is_archived: i32, // SQLite uses INTEGER for boolean
    pub grid_enabled: i32,
    pub canvas_offset_x: f64,
    pub canvas_offset_y: f64,
    pub items: String, // JSON array stored as string
    pub created_at: String,
    pub updated_at: String,
}

/// Request/response types for Tauri commands

#[derive(Debug, Deserialize)]
pub struct CreateNoteRequest {
    pub user_id: String,
    pub title: String,
    pub content: String,
    pub id: Option<String>,
    pub tags: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateNoteRequest {
    pub note_id: String,
    pub user_id: String,
    pub title: String,
    pub content: String,
    pub tags: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
pub struct DeleteNoteRequest {
    pub note_id: String,
    pub user_id: String,
}
