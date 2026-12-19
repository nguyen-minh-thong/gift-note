import Dexie, { Table } from "dexie";
import {
  Category,
  LocalMediaBlob,
  Note,
  PendingRepoDeletion,
  VaultConfig,
} from "@/types";
import { createStarterCategories } from "@/lib/categories/defaults";

export class GiftNoteDatabase extends Dexie {
  notes!: Table<Note, string>;
  categories!: Table<Category, string>;
  mediaBlobs!: Table<LocalMediaBlob, string>;
  pendingDeletions!: Table<PendingRepoDeletion, string>;
  vaultConfig!: Table<VaultConfig, string>;

  constructor() {
    super("GiftNoteVaultDB");

    this.version(1).stores({
      notes: "id, repoPath, pinned, trashed, syncStatus, updatedAt, createdAt",
      categories: "id, order, name",
      mediaBlobs: "repoPath, pendingPush, updatedAt",
      pendingDeletions: "repoPath, deletedAt",
      vaultConfig: "id",
    });
  }
}

export const db = new GiftNoteDatabase();

/**
 * Ensures starter categories exist the very first time a fresh vault is initialized.
 * Respects user deletions afterwards (tracked via vaultConfig.initialized or existing categories).
 */
export async function ensureStarterCategoriesSeeded(lang: "vi" | "en" = "vi"): Promise<Category[]> {
  const existing = await db.categories.orderBy("order").toArray();
  if (existing.length > 0) return existing;

  const seededFlag = typeof window !== "undefined" ? localStorage.getItem("giftnote_cats_seeded") : null;
  if (seededFlag === "1") {
    return [];
  }

  const starters = createStarterCategories(lang);
  await db.categories.bulkPut(starters);
  if (typeof window !== "undefined") {
    localStorage.setItem("giftnote_cats_seeded", "1");
  }
  await markCategoriesDirty(true);
  return starters;
}

export async function markCategoriesDirty(dirty: boolean): Promise<void> {
  const cfg = await db.vaultConfig.get("active");
  if (cfg) {
    await db.vaultConfig.update("active", { categoriesDirty: dirty });
  }
}

export async function getPendingChangeCount(): Promise<number> {
  const [dirtyNotes, pendingMedia, pendingDels, cfg] = await Promise.all([
    db.notes.where("syncStatus").equals("dirty").count(),
    db.mediaBlobs.filter((m) => m.pendingPush === true).count(),
    db.pendingDeletions.count(),
    db.vaultConfig.get("active"),
  ]);

  return dirtyNotes + pendingMedia + pendingDels + (cfg?.categoriesDirty ? 1 : 0);
}

export async function clearAllLocalVaultData(): Promise<void> {
  await Promise.all([
    db.notes.clear(),
    db.categories.clear(),
    db.mediaBlobs.clear(),
    db.pendingDeletions.clear(),
    db.vaultConfig.clear(),
  ]);
  if (typeof window !== "undefined") {
    localStorage.removeItem("giftnote_cats_seeded");
  }
}
