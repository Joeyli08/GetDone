//! Business data exported from the page (`apps/web/src/views/DataExchange.tsx`): the file is the
//! request's body and its name is in the `x-name` header, URL-encoded. The user picks the folder and the
//! file is written there, never over one already in it.

use std::path::{Path, PathBuf};

use getdone_core::tr;
use getdone_server::error::for_user;
use percent_encoding::percent_decode_str;
use tauri::WebviewWindow;
use tauri::ipc::{InvokeBody, Request};
use tauri_plugin_dialog::DialogExt;

/// Where `dir` holds `name`, with a number added should a file of that name be there already.
fn unused(dir: &Path, name: &str) -> PathBuf {
    let first = dir.join(name);
    if !first.exists() {
        return first;
    }
    let path = Path::new(name);
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("GetDone");
    let extension = path.extension().and_then(|e| e.to_str());
    for n in 2u32.. {
        let file = match extension {
            Some(ext) => format!("{stem} ({n}).{ext}"),
            None => format!("{stem} ({n})"),
        };
        let candidate = dir.join(file);
        if !candidate.exists() {
            return candidate;
        }
    }
    unreachable!("a free name exists")
}

/// Saves the request body as `x-name` in the folder the user picks: where it went, nothing when they
/// cancelled.
#[tauri::command]
pub async fn save_export(window: WebviewWindow, request: Request<'_>) -> Result<Option<String>, String> {
    let header =
        request.headers().get("x-name").and_then(|v| v.to_str().ok()).ok_or_else(|| tr!("缺少请求头 {{name}}", name = "x-name"))?;
    let name = percent_decode_str(header).decode_utf8().map_err(|e| e.to_string())?.into_owned();
    if name.is_empty() || name == "." || name == ".." || name.contains('/') || name.contains('\\') || name.chars().any(char::is_control) {
        return Err(tr!("文件名无效"));
    }
    let InvokeBody::Raw(bytes) = request.body() else { return Err(tr!("请求体应为文件")) };
    let dialog = window.dialog().file().set_parent(&window);
    let chosen = tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_folder())
        .await
        .map_err(|e| for_user(&tr!("选择保存位置"), &e))?;
    let Some(dir) = chosen else { return Ok(None) };
    let dir = dir.into_path().map_err(|e| for_user(&tr!("选择保存位置"), &e))?;
    let path = unused(&dir, &name);
    std::fs::write(&path, bytes).map_err(|e| for_user(&tr!("保存导出数据"), &e))?;
    Ok(Some(path.display().to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_already_there_gets_a_number() {
        let dir = std::env::temp_dir().join(format!("getdone-exchange-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        assert_eq!(unused(&dir, "GetDone-备份.tar"), dir.join("GetDone-备份.tar"));
        std::fs::write(dir.join("GetDone-备份.tar"), b"one").unwrap();
        assert_eq!(unused(&dir, "GetDone-备份.tar"), dir.join("GetDone-备份 (2).tar"));
        std::fs::write(dir.join("GetDone-备份 (2).tar"), b"two").unwrap();
        assert_eq!(unused(&dir, "GetDone-备份.tar"), dir.join("GetDone-备份 (3).tar"));
        assert_eq!(unused(&dir, "notes"), dir.join("notes"));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
