use crate::config::{AppConfig, StoragePaths};
use rusqlite::Connection;
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicIsize, Ordering};
use std::sync::{Mutex, RwLock};
use tokio::sync::mpsc::UnboundedSender;

#[derive(Debug, Clone)]
pub struct SelfWrite {
    /// `None` means ignore the next clipboard update inside the grace window.
    pub hash: Option<String>,
    pub at: i64,
}

pub struct AppState {
    pub db: Mutex<Connection>,
    pub config: Mutex<AppConfig>,
    pub paths: Mutex<StoragePaths>,
    pub ai_key: RwLock<Option<String>>,
    pub capture_paused: AtomicBool,
    pub quitting: AtomicBool,
    pub ignore_next: Mutex<Option<SelfWrite>>,
    pub ai_tx: UnboundedSender<i64>,
    pub overlay_target: AtomicIsize,
    pub overlay_shown_at: AtomicI64,
    pub listener_started: AtomicBool,
}

impl AppState {
    pub fn paused(&self) -> bool {
        self.capture_paused.load(Ordering::SeqCst)
    }

    pub fn mark_self_write(&self, hash: Option<String>) {
        let now = chrono::Utc::now().timestamp_millis();
        if let Ok(mut guard) = self.ignore_next.lock() {
            *guard = Some(SelfWrite { hash, at: now });
        }
    }

    pub fn consume_self_write(&self, hash: &str) -> bool {
        let now = chrono::Utc::now().timestamp_millis();
        let Ok(mut guard) = self.ignore_next.lock() else {
            return false;
        };
        let Some(pending) = guard.as_ref() else {
            return false;
        };
        let age = now.saturating_sub(pending.at);
        if age > 3000 {
            *guard = None;
            return false;
        }
        let matched = match pending.hash.as_deref() {
            Some(expected) if !expected.is_empty() => expected == hash,
            _ => age <= 1800,
        };
        if matched {
            *guard = None;
        }
        matched
    }
}
