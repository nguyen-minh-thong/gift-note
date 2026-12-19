export type Language = "vi" | "en";
export type ThemeMode = "light" | "dark";
export type ViewLayout = "grid" | "list";
export type SortOption = "updated_desc" | "created_desc" | "created_asc" | "title_asc" | "title_desc";
export type MediaFilter = "all" | "has_image" | "has_video" | "uncategorized";
export type ActiveSection = "all" | "pinned" | "trash";

export type CategoryColorKey =
  | "terracotta"
  | "amber"
  | "emerald"
  | "sky"
  | "indigo"
  | "rose"
  | "violet"
  | "slate";

export type CategoryIconKey =
  | "briefcase"
  | "user"
  | "lightbulb"
  | "check-square"
  | "book-open"
  | "sparkles"
  | "heart"
  | "camera"
  | "code"
  | "bookmark"
  | "globe"
  | "folder";

export interface Category {
  id: string;
  name: string;
  color: CategoryColorKey;
  icon: CategoryIconKey;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface MediaAttachment {
  id: string;
  type: "image" | "video";
  /** Relative path inside the GitHub vault repo, e.g. "media/images/img_123.webp" */
  repoPath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  durationSec?: number;
  createdAt: string;
  /** True when stored locally in IndexedDB and not yet pushed to GitHub */
  pendingPush?: boolean;
  /** Git blob SHA once pushed */
  sha?: string;
}

export interface Note {
  id: string;
  /** Relative markdown path inside the GitHub vault repo, e.g. "notes/note_abc123.md" */
  repoPath: string;
  title: string;
  /** HTML representation used directly by Tiptap WYSIWYG editor */
  contentHtml: string;
  /** Clean Markdown body synced to GitHub .md file */
  contentMarkdown: string;
  /** Plain text stripped of HTML/Markdown for instant Vietnamese diacritic-insensitive search */
  plainText: string;
  /** Multiple category IDs assigned to this note (unified category/tag model) */
  categoryIds: string[];
  /** Attached images and short videos associated with this note */
  attachments: MediaAttachment[];
  pinned: boolean;
  trashed: boolean;
  trashedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  /** Local sync status: 'synced' = matches GitHub, 'dirty' = created/edited locally */
  syncStatus: "synced" | "dirty";
  /** Git blob SHA of the .md file on GitHub */
  remoteSha?: string;
}

/** Lightweight metadata stored in index.json inside the GitHub repo for 1-request listing */
export interface VaultNoteIndexEntry {
  id: string;
  repoPath: string;
  title: string;
  excerpt: string;
  categoryIds: string[];
  attachments: Omit<MediaAttachment, "pendingPush">[];
  pinned: boolean;
  trashed: boolean;
  trashedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VaultIndexFile {
  version: 1;
  updatedAt: string;
  notes: VaultNoteIndexEntry[];
}

export interface VaultCategoriesFile {
  version: 1;
  updatedAt: string;
  categories: Category[];
}

/** Binary media stored locally in IndexedDB so images & private repo videos load at 0ms */
export interface LocalMediaBlob {
  repoPath: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  pendingPush: boolean;
  remoteSha?: string;
  updatedAt: string;
}

/** Deleted repo paths queued to be removed from the Git tree on the next manual Push */
export interface PendingRepoDeletion {
  repoPath: string;
  deletedAt: string;
}

export interface VaultConfig {
  id: "active";
  owner: string;
  repo: string;
  branch: string;
  lastSyncedCommitSha?: string;
  lastSyncedAt?: string;
  categoriesDirty?: boolean;
  initialized: boolean;
}

export interface GitHubUserSession {
  authenticated: boolean;
  accessToken?: string;
  authMode?: "oauth" | "pat";
  oauthConfigured?: boolean;
  user?: {
    login: string;
    name: string | null;
    avatarUrl: string;
    htmlUrl: string;
  };
}
