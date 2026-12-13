mod delete;
mod drives;
mod scanner;
mod tree;

use scanner::Progress;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use tree::{Crumb, FileView, NodeView, Tree, TypeReport};

#[derive(Default)]
struct AppState {
    tree: Mutex<Option<Tree>>,
    progress: Mutex<Option<Arc<Progress>>>,
    scanning: AtomicBool,
}

#[derive(Serialize, Clone)]
struct ProgressEvent {
    files: u64,
    dirs: u64,
    bytes: u64,
    denied: u64,
    current: String,
    ms: u64,
}

#[derive(Serialize, Clone)]
struct DoneEvent {
    path: String,
    size: u64,
    files: u64,
    dirs: u64,
    denied: u64,
    ms: u64,
}

#[derive(Serialize)]
struct NodeResponse {
    node: NodeView,
    crumbs: Vec<Crumb>,
    path: String,
    root_size: u64,
    denied_total: u64,
}

#[derive(Serialize)]
struct DeleteError {
    name: String,
    path: String,
    error: String,
}

#[derive(Serialize)]
struct DeleteReport {
    deleted: usize,
    freed: u64,
    errors: Vec<DeleteError>,
}

fn snapshot(p: &Progress, start: Instant) -> ProgressEvent {
    ProgressEvent {
        files: p.files.load(Relaxed),
        dirs: p.dirs.load(Relaxed),
        bytes: p.bytes.load(Relaxed),
        denied: p.denied.load(Relaxed),
        current: p.current.lock().map(|c| c.clone()).unwrap_or_default(),
        ms: start.elapsed().as_millis() as u64,
    }
}

/// Pasta passada na linha de comando (`"Analisador de Disco.exe" D:\\pasta`), se existir.
#[tauri::command]
fn initial_path() -> Option<String> {
    std::env::args_os()
        .nth(1)
        .map(std::path::PathBuf::from)
        .filter(|p| p.is_dir())
        .map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command]
fn list_drives() -> Vec<drives::DriveInfo> {
    drives::list()
}

#[tauri::command]
fn start_scan(app: AppHandle, state: State<AppState>, path: String) -> Result<(), String> {
    let root = PathBuf::from(&path);
    if !root.is_dir() {
        return Err("Pasta não encontrada".into());
    }
    if state.scanning.swap(true, Relaxed) {
        return Err("Já existe uma análise em andamento".into());
    }
    let progress = Arc::new(Progress::default());
    *state.progress.lock().unwrap() = Some(progress.clone());
    *state.tree.lock().unwrap() = None;

    std::thread::spawn(move || {
        let start = Instant::now();
        let done = Arc::new(AtomicBool::new(false));
        // Emissor de progresso.
        {
            let app = app.clone();
            let p = progress.clone();
            let done = done.clone();
            std::thread::spawn(move || {
                while !done.load(Relaxed) {
                    let _ = app.emit("scan-progress", snapshot(&p, start));
                    std::thread::sleep(Duration::from_millis(150));
                }
            });
        }
        let name: Box<str> = path.clone().into_boxed_str();
        let temp = scanner::pool().install(|| scanner::scan(&root, name, &progress));
        done.store(true, Relaxed);
        let st = app.state::<AppState>();
        if progress.cancel.load(Relaxed) {
            st.scanning.store(false, Relaxed);
            let _ = app.emit("scan-cancelled", ());
            return;
        }
        let ev = DoneEvent {
            path: path.clone(),
            size: temp.size,
            files: temp.files,
            dirs: temp.dirs,
            denied: progress.denied.load(Relaxed),
            ms: start.elapsed().as_millis() as u64,
        };
        let t = Tree::from_temp(root, temp);
        *st.tree.lock().unwrap() = Some(t);
        st.scanning.store(false, Relaxed);
        let _ = app.emit("scan-done", ev);
    });
    Ok(())
}

#[tauri::command]
fn cancel_scan(state: State<AppState>) {
    if let Some(p) = state.progress.lock().unwrap().as_ref() {
        p.cancel.store(true, Relaxed);
    }
}

fn with_tree<R>(state: &State<AppState>, f: impl FnOnce(&Tree) -> Result<R, String>) -> Result<R, String> {
    let g = state.tree.lock().map_err(|_| "Erro interno".to_string())?;
    let t = g.as_ref().ok_or("Nenhuma análise carregada")?;
    f(t)
}

fn check(t: &Tree, id: u32) -> Result<(), String> {
    if t.valid(id) {
        Ok(())
    } else {
        Err("Item inválido".into())
    }
}

#[tauri::command]
fn get_node(state: State<AppState>, id: u32, depth: u32) -> Result<NodeResponse, String> {
    with_tree(&state, |t| {
        check(t, id)?;
        Ok(NodeResponse {
            node: t.view(id, depth.clamp(1, 4)),
            crumbs: t.crumbs(id),
            path: t.path(id).to_string_lossy().into_owned(),
            root_size: t.nodes[0].size,
            denied_total: t.denied_total,
        })
    })
}

#[tauri::command]
fn top_files(state: State<AppState>, id: u32, limit: usize) -> Result<Vec<FileView>, String> {
    with_tree(&state, |t| {
        check(t, id)?;
        Ok(t.top_files(id, limit.clamp(1, 1000)))
    })
}

#[tauri::command]
fn by_type(state: State<AppState>, id: u32) -> Result<TypeReport, String> {
    with_tree(&state, |t| {
        check(t, id)?;
        Ok(t.by_type(id))
    })
}

#[tauri::command]
fn path_of(state: State<AppState>, id: u32) -> Result<String, String> {
    with_tree(&state, |t| {
        check(t, id)?;
        Ok(t.path(id).to_string_lossy().into_owned())
    })
}

#[cfg(windows)]
fn explorer(arg: String) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    std::process::Command::new("explorer.exe")
        .raw_arg(arg)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn reveal(state: State<AppState>, id: u32) -> Result<(), String> {
    let p = path_of(state, id)?;
    explorer(format!("/select,\"{p}\""))
}

#[tauri::command]
fn open_item(state: State<AppState>, id: u32) -> Result<(), String> {
    let p = path_of(state, id)?;
    explorer(format!("\"{p}\""))
}

#[tauri::command]
async fn delete_items(app: AppHandle, ids: Vec<u32>, permanent: bool) -> Result<DeleteReport, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let st = app.state::<AppState>();
        let mut g = st.tree.lock().map_err(|_| "Erro interno".to_string())?;
        let t = g.as_mut().ok_or("Nenhuma análise carregada")?;
        let mut report = DeleteReport { deleted: 0, freed: 0, errors: Vec::new() };
        // Ignora itens cujo ancestral também foi selecionado.
        let set: std::collections::HashSet<u32> = ids.iter().copied().filter(|&i| t.valid(i)).collect();
        for &id in &ids {
            if !t.valid(id) || id == 0 {
                continue;
            }
            let mut anc = t.nodes[id as usize].parent;
            let mut covered = false;
            while anc != tree::NONE {
                if set.contains(&anc) {
                    covered = true;
                    break;
                }
                anc = t.nodes[anc as usize].parent;
            }
            if covered || t.nodes[id as usize].parent == tree::NONE {
                continue;
            }
            let path = t.path(id);
            let (is_dir, size) = (t.nodes[id as usize].is_dir, t.nodes[id as usize].size);
            match delete::delete_path(&path, is_dir, permanent) {
                Ok(()) => {
                    t.remove(id);
                    report.deleted += 1;
                    report.freed += size;
                }
                Err(e) => report.errors.push(DeleteError {
                    name: t.nodes[id as usize].name.to_string(),
                    path: path.to_string_lossy().into_owned(),
                    error: e,
                }),
            }
        }
        Ok(report)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn rescan_node(app: AppHandle, id: u32) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let st = app.state::<AppState>();
        let (path, name) = {
            let g = st.tree.lock().map_err(|_| "Erro interno".to_string())?;
            let t = g.as_ref().ok_or("Nenhuma análise carregada")?;
            check(t, id)?;
            if !t.nodes[id as usize].is_dir {
                return Err("Só pastas podem ser atualizadas".into());
            }
            (t.path(id), t.nodes[id as usize].name.clone())
        };
        let p = Progress::default();
        let temp = scanner::pool().install(|| scanner::scan(&path, name, &p));
        let mut g = st.tree.lock().map_err(|_| "Erro interno".to_string())?;
        let t = g.as_mut().ok_or("Nenhuma análise carregada")?;
        t.replace(id, temp);
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn restart_as_admin(app: AppHandle) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe = exe.to_string_lossy().replace('\'', "''");
    let status = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", &format!("Start-Process -FilePath '{exe}' -Verb RunAs")])
        .creation_flags(0x0800_0000)
        .status()
        .map_err(|e| e.to_string())?;
    if status.success() {
        app.exit(0);
        Ok(())
    } else {
        Err("Permissão de administrador não concedida".into())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            initial_path,
            list_drives,
            start_scan,
            cancel_scan,
            get_node,
            top_files,
            by_type,
            path_of,
            reveal,
            open_item,
            delete_items,
            rescan_node,
            restart_as_admin
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o aplicativo");
}
