//! Exclusão (Lixeira ou permanente) com proteção de pastas do sistema.

use std::fs;
use std::io::ErrorKind;
use std::path::Path;

fn norm(p: &str) -> String {
    p.trim_end_matches(['\\', '/']).replace('/', "\\").to_lowercase()
}

fn env_path(var: &str) -> Option<String> {
    std::env::var(var).ok().filter(|s| !s.is_empty()).map(|s| norm(&s))
}

/// Retorna o motivo se o caminho não pode ser excluído pelo app.
pub fn protected_reason(path: &Path) -> Option<&'static str> {
    let p = norm(&path.to_string_lossy());
    if path.parent().is_none() || p.len() <= 3 {
        return Some("raiz de unidade");
    }
    let windir = env_path("SystemRoot").unwrap_or_else(|| "c:\\windows".into());
    if p == windir || p.starts_with(&format!("{windir}\\")) {
        return Some("pasta do Windows");
    }
    let sysdrive = env_path("SystemDrive").unwrap_or_else(|| "c:".into());
    let mut exact: Vec<String> = vec![format!("{sysdrive}\\users"), format!("{sysdrive}\\users\\public")];
    for v in ["ProgramFiles", "ProgramFiles(x86)", "ProgramW6432", "ProgramData", "USERPROFILE", "APPDATA", "LOCALAPPDATA"] {
        if let Some(s) = env_path(v) {
            exact.push(s);
        }
    }
    if let Some(up) = env_path("USERPROFILE") {
        exact.push(format!("{up}\\appdata"));
        exact.push(format!("{up}\\appdata\\locallow"));
    }
    if exact.iter().any(|e| *e == p) {
        return Some("pasta essencial do sistema");
    }
    let name = path.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
    if p.contains("\\$recycle.bin") {
        return Some("Lixeira do Windows");
    }
    let at_drive_root = path.parent().map(|pp| pp.parent().is_none()).unwrap_or(false);
    if at_drive_root
        && matches!(
            name.as_str(),
            "system volume information" | "recovery" | "boot" | "pagefile.sys" | "hiberfil.sys" | "swapfile.sys"
                | "bootmgr" | "bootnxt" | "$winreagent" | "$sysreset" | "efi" | "documents and settings"
        )
    {
        return Some("item do sistema");
    }
    None
}

fn friendly(e: std::io::Error) -> String {
    match e.kind() {
        ErrorKind::PermissionDenied => "Sem permissão ou arquivo em uso".into(),
        ErrorKind::NotFound => "Não encontrado (já foi removido?)".into(),
        _ => e.to_string(),
    }
}

pub fn delete_path(path: &Path, is_dir: bool, permanent: bool) -> Result<(), String> {
    if let Some(r) = protected_reason(path) {
        return Err(format!("Protegido: {r}"));
    }
    if !permanent {
        return trash::delete(path).map_err(|e| format!("Não foi possível mover para a Lixeira: {e}"));
    }
    let res = if is_dir { fs::remove_dir_all(path) } else { fs::remove_file(path) };
    match res {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == ErrorKind::PermissionDenied && !is_dir => {
            // Tenta remover o atributo "somente leitura" e excluir de novo.
            if let Ok(meta) = fs::metadata(path) {
                let mut perm = meta.permissions();
                #[allow(clippy::permissions_set_readonly_false)]
                perm.set_readonly(false);
                let _ = fs::set_permissions(path, perm);
            }
            fs::remove_file(path).map_err(friendly)
        }
        Err(e) => Err(friendly(e)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_system_paths() {
        assert!(protected_reason(Path::new("C:\\")).is_some());
        assert!(protected_reason(Path::new("C:\\Windows")).is_some());
        assert!(protected_reason(Path::new("C:\\Windows\\System32\\drivers")).is_some());
        assert!(protected_reason(Path::new("C:\\pagefile.sys")).is_some());
        assert!(protected_reason(Path::new("D:\\System Volume Information")).is_some());
        assert!(protected_reason(Path::new("C:\\Users")).is_some());
        assert!(protected_reason(Path::new("D:\\$RECYCLE.BIN\\x")).is_some());
    }

    #[test]
    fn allows_normal_paths() {
        assert!(protected_reason(Path::new("D:\\Filmes\\velho.mkv")).is_none());
        assert!(protected_reason(Path::new("C:\\Users\\Fulano\\Downloads\\a.iso")).is_none());
        assert!(protected_reason(Path::new("C:\\WindowsApps2")).is_none());
    }

    #[test]
    fn permanent_delete_works() {
        let dir = tempfile::tempdir().unwrap();
        let f = dir.path().join("apagar.txt");
        fs::write(&f, b"x").unwrap();
        delete_path(&f, false, true).unwrap();
        assert!(!f.exists());
        let d = dir.path().join("pasta");
        fs::create_dir_all(d.join("sub")).unwrap();
        fs::write(d.join("sub/a"), b"y").unwrap();
        delete_path(&d, true, true).unwrap();
        assert!(!d.exists());
    }
}
