//! Thin command layer. All commands are async so that the main thread never
//! waits on the engine lock or on disk.
use crate::engine::{Engine, Snapshot};
use crate::i18n::AppError;
use crate::model::Settings;
use crate::platform;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};

type Eng<'a> = State<'a, Arc<Engine>>;

fn localized(engine: &Engine, result: Result<(), AppError>) -> Result<(), String> {
    result.map_err(|e| e.message(engine.language()))
}

#[tauri::command(async)]
pub fn get_snapshot(engine: Eng) -> Snapshot {
    engine.snapshot()
}

#[tauri::command(async)]
pub fn start(engine: Eng) {
    engine.with_timer(|t, now, _| t.start(now));
}

#[tauri::command(async)]
pub fn pause(engine: Eng) {
    engine.with_timer(|t, now, _| t.pause(now));
}

#[tauri::command(async)]
pub fn toggle(engine: Eng) {
    engine.with_timer(|t, now, _| t.toggle(now));
}

#[tauri::command(async)]
pub fn reset(engine: Eng) {
    engine.with_timer(|t, _, s| t.reset(s));
}

#[tauri::command(async)]
pub fn skip(engine: Eng) {
    engine.with_timer(|t, now, s| t.skip(now, s));
}

#[tauri::command(async)]
pub fn add_five_minutes(engine: Eng) {
    engine.with_timer(|t, now, _| t.extend(now));
}

#[tauri::command(async)]
pub fn update_settings(engine: Eng, settings: Settings) -> Result<(), String> {
    localized(&engine, engine.update_settings(settings))
}

#[tauri::command(async)]
pub fn set_active_task(engine: Eng, name: String) -> Result<(), String> {
    localized(&engine, engine.with_data(|d| d.set_active_by_name(&name)))
}

#[tauri::command(async)]
pub fn select_task(engine: Eng, id: Option<u64>) -> Result<(), String> {
    localized(&engine, engine.with_data(|d| d.select_task(id)))
}

#[tauri::command(async)]
pub fn delete_task(engine: Eng, id: u64) -> Result<(), String> {
    let result = engine.with_data(|d| {
        d.delete_task(id);
        Ok(())
    });
    localized(&engine, result)
}

#[tauri::command(async)]
pub fn set_mini_mode(app: AppHandle, engine: Eng, mini: bool) -> Result<(), String> {
    if engine.set_mini(mini) {
        app.emit("mini-mode", mini).map_err(|e| e.to_string())?;
        platform::resize_for_mode(&app, mini).map_err(|e| e.to_string())?;
    }
    Ok(())
}
