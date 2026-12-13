//! Varredura paralela de pastas.

use crate::tree::TempNode;
use rayon::prelude::*;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed};
use std::sync::Mutex;

#[derive(Default)]
pub struct Progress {
    pub files: AtomicU64,
    pub dirs: AtomicU64,
    pub bytes: AtomicU64,
    pub denied: AtomicU64,
    pub cancel: AtomicBool,
    pub current: Mutex<String>,
}

pub fn pool() -> rayon::ThreadPool {
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).clamp(4, 16);
    rayon::ThreadPoolBuilder::new()
        .num_threads(threads)
        .stack_size(16 * 1024 * 1024)
        .build()
        .expect("pool de threads")
}

/// Varre `path` recursivamente, sem sair do volume (disco) onde ele está.
pub fn scan(path: &Path, name: Box<str>, p: &Progress) -> TempNode {
    walk(path, name, p, volume_of(path))
}

/// Número de série do volume onde `path` está de fato (seguindo links).
#[cfg(windows)]
pub fn volume_of(path: &Path) -> Option<u32> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::Storage::FileSystem::{
        CreateFileW, GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION, FILE_FLAG_BACKUP_SEMANTICS,
        FILE_SHARE_DELETE, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING,
    };
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
    // SAFETY: `wide` termina em zero; o handle é fechado antes de retornar.
    unsafe {
        let h = CreateFileW(
            wide.as_ptr(),
            0,
            FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
            std::ptr::null(),
            OPEN_EXISTING,
            FILE_FLAG_BACKUP_SEMANTICS,
            std::ptr::null_mut(),
        );
        if h == INVALID_HANDLE_VALUE {
            return None;
        }
        let mut info: BY_HANDLE_FILE_INFORMATION = std::mem::zeroed();
        let ok = GetFileInformationByHandle(h, &mut info);
        CloseHandle(h);
        (ok != 0).then_some(info.dwVolumeSerialNumber)
    }
}

#[cfg(not(windows))]
pub fn volume_of(_path: &Path) -> Option<u32> {
    None
}

/// Pasta com reparse point (junção, ponto de montagem, pasta de nuvem, contêiner...).
#[cfg(windows)]
fn is_reparse(entry: &fs::DirEntry) -> bool {
    use std::os::windows::fs::MetadataExt;
    entry.metadata().map(|m| m.file_attributes() & 0x400 != 0).unwrap_or(false)
}

#[cfg(not(windows))]
fn is_reparse(_entry: &fs::DirEntry) -> bool {
    false
}

/// Não segue links simbólicos nem junções (evita contar a mesma coisa duas vezes
/// e loops infinitos) e ignora qualquer pasta que esteja em outro volume.
fn walk(path: &Path, name: Box<str>, p: &Progress, vol: Option<u32>) -> TempNode {
    let mut node = TempNode::dir(name);
    if p.cancel.load(Relaxed) {
        return node;
    }
    p.dirs.fetch_add(1, Relaxed);
    if let Ok(mut cur) = p.current.try_lock() {
        cur.clear();
        cur.push_str(&path.to_string_lossy());
    }
    let rd = match fs::read_dir(path) {
        Ok(r) => r,
        Err(_) => {
            node.denied = true;
            p.denied.fetch_add(1, Relaxed);
            return node;
        }
    };
    let mut subdirs: Vec<(PathBuf, Box<str>)> = Vec::new();
    for entry in rd.flatten() {
        let ft = match entry.file_type() {
            Ok(f) => f,
            Err(_) => continue,
        };
        if ft.is_symlink() {
            continue;
        }
        let name: Box<str> = entry.file_name().to_string_lossy().into_owned().into_boxed_str();
        if ft.is_dir() {
            let sp = entry.path();
            // Só pastas com reparse point podem levar a outro volume; o teste é caro,
            // então fica restrito a elas.
            if vol.is_some() && is_reparse(&entry) && volume_of(&sp) != vol {
                continue;
            }
            subdirs.push((sp, name));
        } else {
            let len = entry.metadata().map(|m| m.len()).unwrap_or(0);
            p.files.fetch_add(1, Relaxed);
            p.bytes.fetch_add(len, Relaxed);
            node.add_child(TempNode::file(name, len));
        }
    }
    let subs: Vec<TempNode> = subdirs.into_par_iter().map(|(sp, sn)| walk(&sp, sn, p, vol)).collect();
    for s in subs {
        node.add_child(s);
    }
    node
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn scans_known_sizes() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::create_dir_all(root.join("a/b")).unwrap();
        fs::File::create(root.join("a/x.bin")).unwrap().write_all(&[0u8; 1000]).unwrap();
        fs::File::create(root.join("a/b/y.bin")).unwrap().write_all(&[0u8; 2500]).unwrap();
        fs::File::create(root.join("z.txt")).unwrap().write_all(b"hello").unwrap();
        let p = Progress::default();
        let t = pool().install(|| scan(root, "root".into(), &p));
        assert_eq!(t.size, 3505);
        assert_eq!(t.files, 3);
        assert_eq!(t.dirs, 2);
        assert_eq!(p.files.load(Relaxed), 3);
    }

    #[test]
    fn junction_is_not_followed() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("raiz");
        let alvo = dir.path().join("alvo");
        fs::create_dir_all(&root).unwrap();
        fs::create_dir_all(&alvo).unwrap();
        fs::write(alvo.join("grande.bin"), vec![0u8; 4096]).unwrap();
        fs::write(root.join("a.txt"), b"abc").unwrap();
        let ok = std::process::Command::new("cmd")
            .args(["/c", "mklink", "/J"])
            .arg(root.join("juncao"))
            .arg(&alvo)
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false);
        assert!(ok, "não consegui criar a junção de teste");
        let p = Progress::default();
        let t = pool().install(|| scan(&root, "r".into(), &p));
        assert_eq!(t.size, 3);
        assert_eq!(t.files, 1);
    }

    #[test]
    fn volume_detection() {
        let dir = tempfile::tempdir().unwrap();
        fs::create_dir_all(dir.path().join("sub")).unwrap();
        let v = volume_of(dir.path());
        assert!(v.is_some());
        assert_eq!(v, volume_of(&dir.path().join("sub")));
        // Outra unidade, se houver, deve ter outro número de série.
        let mine = dir.path().to_string_lossy().chars().next().unwrap().to_ascii_uppercase();
        for l in ['C', 'D', 'E', 'F'] {
            let other = format!("{l}:\\");
            if l != mine && Path::new(&other).is_dir() {
                assert_ne!(volume_of(Path::new(&other)), v);
            }
        }
    }

    #[test]
    fn cancel_stops_early() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("f"), b"abc").unwrap();
        let p = Progress::default();
        p.cancel.store(true, Relaxed);
        let t = scan(dir.path(), "r".into(), &p);
        assert_eq!(t.size, 0);
    }
}
