import { invoke } from "@tauri-apps/api/core";

export interface DriveInfo { path: string; label: string; fs: string; total: number; free: number; removable: boolean }
export interface ProgressEvent { files: number; dirs: number; bytes: number; denied: number; current: string; ms: number }
export interface DoneEvent { path: string; size: number; files: number; dirs: number; denied: number; ms: number }
export interface NodeView {
  id: number; name: string; size: number; files: number; dirs: number;
  is_dir: boolean; denied: boolean; other: boolean; count: number; children?: NodeView[];
}
export interface Crumb { id: number; name: string }
export interface NodeResponse { node: NodeView; crumbs: Crumb[]; path: string; root_size: number; denied_total: number }
export interface FileView { id: number; name: string; folder: string; size: number }
export interface TypeStat { name: string; category: string; size: number; count: number }
export interface TypeReport { categories: TypeStat[]; extensions: TypeStat[] }
export interface DeleteReport { deleted: number; freed: number; errors: { name: string; path: string; error: string }[] }

export const api = {
  listDrives: () => invoke<DriveInfo[]>("list_drives"),
  initialPath: () => invoke<string | null>("initial_path"),
  startScan: (path: string) => invoke<void>("start_scan", { path }),
  cancelScan: () => invoke<void>("cancel_scan"),
  getNode: (id: number, depth = 3) => invoke<NodeResponse>("get_node", { id, depth }),
  topFiles: (id: number, limit = 200) => invoke<FileView[]>("top_files", { id, limit }),
  byType: (id: number) => invoke<TypeReport>("by_type", { id }),
  pathOf: (id: number) => invoke<string>("path_of", { id }),
  reveal: (id: number) => invoke<void>("reveal", { id }),
  openItem: (id: number) => invoke<void>("open_item", { id }),
  deleteItems: (ids: number[], permanent: boolean) => invoke<DeleteReport>("delete_items", { ids, permanent }),
  rescanNode: (id: number) => invoke<void>("rescan_node", { id }),
  restartAsAdmin: () => invoke<void>("restart_as_admin"),
};
