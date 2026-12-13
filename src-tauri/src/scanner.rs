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

/// Varre `path` recursivamente. Não segue links simbólicos nem junções
/// (evita contar a mesma coisa duas vezes e loops infinitos).
pub fn walk(path: &Path, name: Box<str>, p: &Progress) -> TempNode {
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
            subdirs.push((entry.path(), name));
        } else {
            let len = entry.metadata().map(|m| m.len()).unwrap_or(0);
            p.files.fetch_add(1, Relaxed);
            p.bytes.fetch_add(len, Relaxed);
            node.add_child(TempNode::file(name, len));
        }
    }
    let subs: Vec<TempNode> = subdirs.into_par_iter().map(|(sp, sn)| walk(&sp, sn, p)).collect();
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
        let t = pool().install(|| walk(root, "root".into(), &p));
        assert_eq!(t.size, 3505);
        assert_eq!(t.files, 3);
        assert_eq!(t.dirs, 2);
        assert_eq!(p.files.load(Relaxed), 3);
    }

    #[test]
    fn cancel_stops_early() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("f"), b"abc").unwrap();
        let p = Progress::default();
        p.cancel.store(true, Relaxed);
        let t = walk(dir.path(), "r".into(), &p);
        assert_eq!(t.size, 0);
    }
}
