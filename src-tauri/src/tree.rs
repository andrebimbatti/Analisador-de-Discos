//! Árvore de arquivos em memória (arena) e consultas para a interface.

use serde::Serialize;
use std::cmp::Reverse;
use std::collections::{BinaryHeap, HashMap};
use std::path::PathBuf;

pub const NONE: u32 = u32::MAX;

/// Nó temporário produzido pela varredura, antes de virar arena.
pub struct TempNode {
    pub name: Box<str>,
    pub is_dir: bool,
    pub size: u64,
    pub files: u64,
    pub dirs: u64,
    pub denied: bool,
    pub children: Vec<TempNode>,
}

impl TempNode {
    pub fn file(name: Box<str>, size: u64) -> Self {
        TempNode { name, is_dir: false, size, files: 1, dirs: 0, denied: false, children: Vec::new() }
    }
    pub fn dir(name: Box<str>) -> Self {
        TempNode { name, is_dir: true, size: 0, files: 0, dirs: 0, denied: false, children: Vec::new() }
    }
    /// Soma um filho (já calculado) aos totais deste nó.
    pub fn add_child(&mut self, c: TempNode) {
        self.size += c.size;
        if c.is_dir {
            self.files += c.files;
            self.dirs += c.dirs + 1;
        } else {
            self.files += 1;
        }
        self.children.push(c);
    }
}

pub struct Node {
    pub name: Box<str>,
    pub parent: u32,
    pub children: Vec<u32>,
    pub size: u64,
    pub files: u64,
    pub dirs: u64,
    pub is_dir: bool,
    pub denied: bool,
}

pub struct Tree {
    pub root_path: PathBuf,
    pub nodes: Vec<Node>,
    pub denied_total: u64,
}

#[derive(Serialize, Clone)]
pub struct NodeView {
    pub id: i64,
    pub name: String,
    pub size: u64,
    pub files: u64,
    pub dirs: u64,
    pub is_dir: bool,
    pub denied: bool,
    /// Pseudo-nó que agrupa itens pequenos.
    pub other: bool,
    pub count: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub children: Option<Vec<NodeView>>,
}

#[derive(Serialize)]
pub struct Crumb {
    pub id: u32,
    pub name: String,
}

#[derive(Serialize)]
pub struct FileView {
    pub id: u32,
    pub name: String,
    pub folder: String,
    pub size: u64,
}

#[derive(Serialize)]
pub struct TypeStat {
    pub name: String,
    pub category: String,
    pub size: u64,
    pub count: u64,
}

#[derive(Serialize)]
pub struct TypeReport {
    pub categories: Vec<TypeStat>,
    pub extensions: Vec<TypeStat>,
}

impl Tree {
    pub fn from_temp(root_path: PathBuf, mut temp: TempNode) -> Tree {
        temp.name = root_path.to_string_lossy().into_owned().into_boxed_str();
        let mut t = Tree { root_path, nodes: Vec::new(), denied_total: 0 };
        t.append(NONE, temp);
        t
    }

    /// Insere um TempNode (e descendentes) sob `parent`; retorna o id criado.
    pub fn append(&mut self, parent: u32, temp: TempNode) -> u32 {
        let first = self.nodes.len();
        let mut stack: Vec<(u32, TempNode)> = vec![(parent, temp)];
        let mut top_id = NONE;
        while let Some((p, mut t)) = stack.pop() {
            let id = self.nodes.len() as u32;
            let kids = std::mem::take(&mut t.children);
            if t.denied {
                self.denied_total += 1;
            }
            self.nodes.push(Node {
                name: t.name,
                parent: p,
                children: Vec::with_capacity(kids.len()),
                size: t.size,
                files: t.files,
                dirs: t.dirs,
                is_dir: t.is_dir,
                denied: t.denied,
            });
            if p != NONE {
                self.nodes[p as usize].children.push(id);
            }
            if top_id == NONE {
                top_id = id;
            }
            for k in kids {
                stack.push((id, k));
            }
        }
        for i in first..self.nodes.len() {
            self.sort_children(i as u32);
        }
        if parent != NONE {
            self.sort_children(parent);
        }
        top_id
    }

    fn sort_children(&mut self, id: u32) {
        let mut kids = std::mem::take(&mut self.nodes[id as usize].children);
        if kids.len() > 1 {
            kids.sort_unstable_by_key(|&k| Reverse(self.nodes[k as usize].size));
        }
        self.nodes[id as usize].children = kids;
    }

    pub fn valid(&self, id: u32) -> bool {
        (id as usize) < self.nodes.len()
    }

    pub fn path(&self, id: u32) -> PathBuf {
        let mut names = Vec::new();
        let mut cur = id;
        while cur != NONE && self.nodes[cur as usize].parent != NONE {
            names.push(&*self.nodes[cur as usize].name);
            cur = self.nodes[cur as usize].parent;
        }
        let mut p = self.root_path.clone();
        for n in names.iter().rev() {
            p.push(n);
        }
        p
    }

    pub fn crumbs(&self, id: u32) -> Vec<Crumb> {
        let mut v = Vec::new();
        let mut cur = id;
        while cur != NONE {
            let n = &self.nodes[cur as usize];
            v.push(Crumb { id: cur, name: n.name.to_string() });
            cur = n.parent;
        }
        v.reverse();
        v
    }

    /// Aplica uma variação de tamanho aos ancestrais de `start` (inclusive) e reordena.
    fn adjust_from(&mut self, start: u32, dsize: i128, dfiles: i128, ddirs: i128) {
        let mut cur = start;
        while cur != NONE {
            let n = &mut self.nodes[cur as usize];
            n.size = (n.size as i128 + dsize).max(0) as u64;
            n.files = (n.files as i128 + dfiles).max(0) as u64;
            n.dirs = (n.dirs as i128 + ddirs).max(0) as u64;
            let parent = n.parent;
            if parent != NONE {
                self.sort_children(parent);
            }
            cur = parent;
        }
    }

    /// Remove o nó da árvore (após excluir do disco) e atualiza os totais.
    pub fn remove(&mut self, id: u32) {
        let n = &self.nodes[id as usize];
        let parent = n.parent;
        if parent == NONE {
            return;
        }
        let (size, files, dirs) = if n.is_dir {
            (n.size, n.files, n.dirs + 1)
        } else {
            (n.size, 1, 0)
        };
        self.nodes[parent as usize].children.retain(|&c| c != id);
        self.nodes[id as usize].parent = NONE;
        self.adjust_from(parent, -(size as i128), -(files as i128), -(dirs as i128));
    }

    /// Substitui o conteúdo de uma pasta por uma nova varredura.
    pub fn replace(&mut self, id: u32, temp: TempNode) {
        let (old_size, old_files, old_dirs) = {
            let n = &self.nodes[id as usize];
            (n.size, n.files, n.dirs)
        };
        self.nodes[id as usize].children.clear();
        let TempNode { size, files, dirs, denied, children, .. } = temp;
        for c in children {
            self.append(id, c);
        }
        {
            let n = &mut self.nodes[id as usize];
            n.size = size;
            n.files = files;
            n.dirs = dirs;
            n.denied = denied;
        }
        let parent = self.nodes[id as usize].parent;
        if parent != NONE {
            self.adjust_from(
                parent,
                size as i128 - old_size as i128,
                files as i128 - old_files as i128,
                dirs as i128 - old_dirs as i128,
            );
        }
    }

    fn base_view(&self, id: u32) -> NodeView {
        let n = &self.nodes[id as usize];
        NodeView {
            id: id as i64,
            name: n.name.to_string(),
            size: n.size,
            files: n.files,
            dirs: n.dirs,
            is_dir: n.is_dir,
            denied: n.denied,
            other: false,
            count: 0,
            children: None,
        }
    }

    /// Subárvore visível a partir de `id`, com `depth` níveis.
    /// Nível 1 traz até 3000 itens (lista); níveis mais fundos só itens >= 0,25% do foco.
    pub fn view(&self, id: u32, depth: u32) -> NodeView {
        let focus = self.nodes[id as usize].size;
        self.view_rec(id, depth, 0, focus)
    }

    fn view_rec(&self, id: u32, depth: u32, level: u32, focus: u64) -> NodeView {
        let mut v = self.base_view(id);
        let n = &self.nodes[id as usize];
        if !n.is_dir || depth == 0 {
            return v;
        }
        let (max, min_size) = if level == 0 { (3000usize, 0u64) } else { (30usize, focus / 400) };
        let mut out = Vec::new();
        let mut rest_size = 0u64;
        let mut rest_count = 0u64;
        let mut rest_files = 0u64;
        for &c in &n.children {
            let cn = &self.nodes[c as usize];
            if out.len() < max && (cn.size >= min_size || level == 0) && !(level > 0 && cn.size == 0) {
                out.push(self.view_rec(c, depth - 1, level + 1, focus));
            } else {
                rest_size += cn.size;
                rest_count += 1;
                rest_files += if cn.is_dir { cn.files } else { 1 };
            }
        }
        if rest_count > 0 {
            out.push(NodeView {
                id: -1,
                name: format!("{} itens menores", rest_count),
                size: rest_size,
                files: rest_files,
                dirs: 0,
                is_dir: false,
                denied: false,
                other: true,
                count: rest_count,
                children: None,
            });
        }
        v.children = Some(out);
        v
    }

    fn for_each_file(&self, id: u32, mut f: impl FnMut(u32, &Node)) {
        let mut stack = vec![id];
        while let Some(cur) = stack.pop() {
            let n = &self.nodes[cur as usize];
            if n.is_dir {
                stack.extend_from_slice(&n.children);
            } else {
                f(cur, n);
            }
        }
    }

    pub fn top_files(&self, id: u32, limit: usize) -> Vec<FileView> {
        let mut heap: BinaryHeap<Reverse<(u64, u32)>> = BinaryHeap::with_capacity(limit + 1);
        self.for_each_file(id, |fid, n| {
            heap.push(Reverse((n.size, fid)));
            if heap.len() > limit {
                heap.pop();
            }
        });
        let mut v: Vec<(u64, u32)> = heap.into_iter().map(|Reverse(x)| x).collect();
        v.sort_unstable_by(|a, b| b.cmp(a));
        v.into_iter()
            .map(|(size, fid)| {
                let n = &self.nodes[fid as usize];
                let folder = if n.parent != NONE {
                    self.path(n.parent).to_string_lossy().into_owned()
                } else {
                    String::new()
                };
                FileView { id: fid, name: n.name.to_string(), folder, size }
            })
            .collect()
    }

    pub fn by_type(&self, id: u32) -> TypeReport {
        let mut exts: HashMap<String, (u64, u64)> = HashMap::new();
        self.for_each_file(id, |_, n| {
            let e = extension(&n.name);
            let entry = exts.entry(e).or_insert((0, 0));
            entry.0 += n.size;
            entry.1 += 1;
        });
        let mut cats: HashMap<&'static str, (u64, u64)> = HashMap::new();
        let mut list: Vec<TypeStat> = exts
            .into_iter()
            .map(|(e, (size, count))| {
                let cat = category(&e);
                let c = cats.entry(cat).or_insert((0, 0));
                c.0 += size;
                c.1 += count;
                TypeStat { name: e, category: cat.to_string(), size, count }
            })
            .collect();
        list.sort_unstable_by_key(|s| Reverse(s.size));
        list.truncate(60);
        let mut categories: Vec<TypeStat> = cats
            .into_iter()
            .map(|(c, (size, count))| TypeStat { name: c.to_string(), category: c.to_string(), size, count })
            .collect();
        categories.sort_unstable_by_key(|s| Reverse(s.size));
        TypeReport { categories, extensions: list }
    }
}

pub fn extension(name: &str) -> String {
    match name.rfind('.') {
        Some(i) if i > 0 && name.len() - i <= 9 && name.len() - i > 1 => name[i..].to_lowercase(),
        _ => "(sem extensão)".to_string(),
    }
}

pub fn category(ext: &str) -> &'static str {
    match ext {
        ".mp4" | ".mkv" | ".avi" | ".mov" | ".wmv" | ".webm" | ".m4v" | ".flv" | ".ts" | ".mpg" | ".mpeg" | ".3gp" => "Vídeos",
        ".jpg" | ".jpeg" | ".png" | ".gif" | ".bmp" | ".webp" | ".heic" | ".tif" | ".tiff" | ".raw" | ".cr2" | ".nef"
        | ".psd" | ".svg" | ".ico" | ".dng" | ".arw" => "Imagens",
        ".mp3" | ".wav" | ".flac" | ".aac" | ".ogg" | ".m4a" | ".wma" | ".opus" => "Áudio",
        ".pdf" | ".doc" | ".docx" | ".xls" | ".xlsx" | ".ppt" | ".pptx" | ".txt" | ".odt" | ".ods" | ".rtf" | ".csv"
        | ".epub" | ".md" => "Documentos",
        ".zip" | ".rar" | ".7z" | ".tar" | ".gz" | ".bz2" | ".xz" | ".iso" | ".img" | ".cab" | ".zst" => "Compactados e imagens de disco",
        ".exe" | ".msi" | ".msix" | ".appx" | ".dll" | ".sys" | ".msp" => "Programas e instaladores",
        ".vhd" | ".vhdx" | ".vmdk" | ".vdi" | ".qcow2" => "Máquinas virtuais",
        ".log" | ".tmp" | ".temp" | ".dmp" | ".etl" | ".bak" | ".old" => "Temporários e logs",
        ".db" | ".sqlite" | ".mdf" | ".ldf" | ".pst" | ".ost" | ".dat" => "Bancos de dados",
        ".js" | ".tsx" | ".py" | ".rs" | ".java" | ".cs" | ".cpp" | ".c" | ".h" | ".go" | ".json" | ".xml" | ".html"
        | ".css" | ".rlib" | ".pdb" | ".obj" | ".lib" | ".node" | ".map" => "Código e desenvolvimento",
        _ => "Outros",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Tree {
        let mut root = TempNode::dir("x".into());
        let mut a = TempNode::dir("a".into());
        a.add_child(TempNode::file("f1.mp4".into(), 100));
        a.add_child(TempNode::file("f2.txt".into(), 10));
        let mut b = TempNode::dir("b".into());
        b.add_child(TempNode::file("g.zip".into(), 500));
        root.add_child(a);
        root.add_child(b);
        root.add_child(TempNode::file("r.bin".into(), 1));
        Tree::from_temp(PathBuf::from("C:\\teste"), root)
    }

    #[test]
    fn totals_and_order() {
        let t = sample();
        assert_eq!(t.nodes[0].size, 611);
        assert_eq!(t.nodes[0].files, 4);
        assert_eq!(t.nodes[0].dirs, 2);
        let first = t.nodes[0].children[0];
        assert_eq!(&*t.nodes[first as usize].name, "b");
        assert_eq!(t.path(first), PathBuf::from("C:\\teste\\b"));
    }

    #[test]
    fn remove_updates_parents() {
        let mut t = sample();
        let a = *t.nodes[0].children.iter().find(|&&c| &*t.nodes[c as usize].name == "a").unwrap();
        let f1 = *t.nodes[a as usize].children.iter().find(|&&c| &*t.nodes[c as usize].name == "f1.mp4").unwrap();
        t.remove(f1);
        assert_eq!(t.nodes[a as usize].size, 10);
        assert_eq!(t.nodes[0].size, 511);
        assert_eq!(t.nodes[0].files, 3);
        t.remove(a);
        assert_eq!(t.nodes[0].size, 501);
        assert_eq!(t.nodes[0].dirs, 1);
        assert_eq!(t.nodes[0].files, 2);
    }

    #[test]
    fn top_and_types() {
        let t = sample();
        let top = t.top_files(0, 2);
        assert_eq!(top.len(), 2);
        assert_eq!(top[0].name, "g.zip");
        assert_eq!(top[1].size, 100);
        let r = t.by_type(0);
        assert_eq!(r.categories[0].name, "Compactados e imagens de disco");
    }

    #[test]
    fn view_aggregates_small() {
        let t = sample();
        let v = t.view(0, 3);
        let kids = v.children.unwrap();
        assert_eq!(kids.len(), 3);
        let total: u64 = kids.iter().map(|k| k.size).sum();
        assert_eq!(total, 611);
    }
}
