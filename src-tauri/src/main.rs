#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod balancer;
mod ocr_parser;
mod win_ocr;

use balancer::{
    format_for_chat, generate_matchups, get_ranks, MatchupResult, PlayerInput, RankInfo,
};
use ocr_parser::{
    clean_player_name, extract_rank_anchors_from_lines, parse_ocr_text, ParsedPlayer, RankAnchor,
};
use serde::Serialize;
use windows::Win32::Foundation::{HANDLE, HGLOBAL, HWND};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData,
};
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};

const CF_UNICODETEXT: u32 = 13;

fn set_clipboard_text(text: &str) -> Result<(), String> {
    let utf16: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
    let byte_len = utf16.len() * std::mem::size_of::<u16>();

    unsafe {
        OpenClipboard(HWND::default()).map_err(|e| format!("OpenClipboard failed: {e}"))?;
        if let Err(e) = EmptyClipboard() {
            let _ = CloseClipboard();
            return Err(format!("EmptyClipboard failed: {e}"));
        }

        let hmem: HGLOBAL = match GlobalAlloc(GMEM_MOVEABLE, byte_len) {
            Ok(h) => h,
            Err(e) => {
                let _ = CloseClipboard();
                return Err(format!("GlobalAlloc failed: {e}"));
            }
        };

        let ptr = GlobalLock(hmem) as *mut u16;
        if ptr.is_null() {
            let _ = CloseClipboard();
            return Err("GlobalLock failed".to_string());
        }
        std::ptr::copy_nonoverlapping(utf16.as_ptr(), ptr, utf16.len());
        let _ = GlobalUnlock(hmem);

        let res = SetClipboardData(CF_UNICODETEXT, HANDLE(hmem.0));
        let _ = CloseClipboard();
        res.map_err(|e| format!("SetClipboardData failed: {e}"))?;
    }
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct OcrRecognizeResponse {
    raw_text: String,
    players: Vec<ParsedPlayer>,
}

#[tauri::command]
fn get_ranks_cmd() -> Vec<RankInfo> {
    get_ranks().clone()
}

#[tauri::command]
async fn ocr_recognize_cmd(image_data_url: String) -> Result<OcrRecognizeResponse, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let out = win_ocr::recognize_data_url(&image_data_url)?;
        let players = parse_ocr_text(&out.text);
        Ok(OcrRecognizeResponse {
            raw_text: out.text,
            players,
        })
    })
    .await
    .map_err(|e| format!("OCR task failed: {e}"))?
}

#[tauri::command]
async fn ocr_recognize_rank_anchors_cmd(
    rank_strips: Vec<String>,
    scale: f64,
) -> Result<Vec<Vec<RankAnchor>>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut results = Vec::with_capacity(rank_strips.len());
        for data_url in rank_strips {
            let out = win_ocr::recognize_data_url(&data_url)?;
            results.push(extract_rank_anchors_from_lines(&out.lines, scale));
        }
        Ok(results)
    })
    .await
    .map_err(|e| format!("OCR rank anchors task failed: {e}"))?
}

#[tauri::command]
async fn ocr_recognize_names_cmd(name_data_urls: Vec<String>) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut names = Vec::with_capacity(name_data_urls.len());
        for data_url in name_data_urls {
            let out = win_ocr::recognize_data_url(&data_url)?;
            names.push(clean_player_name(&out.text));
        }
        Ok(names)
    })
    .await
    .map_err(|e| format!("OCR names task failed: {e}"))?
}

#[tauri::command]
fn generate_matchups_cmd(players: Vec<PlayerInput>) -> Result<MatchupResult, String> {
    generate_matchups(players)
}

#[tauri::command]
fn copy_chat_cmd(result: MatchupResult) -> Result<String, String> {
    let text = format_for_chat(&result);
    set_clipboard_text(&text)?;
    Ok(text)
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_ranks_cmd,
            ocr_recognize_cmd,
            ocr_recognize_rank_anchors_cmd,
            ocr_recognize_names_cmd,
            generate_matchups_cmd,
            copy_chat_cmd,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
