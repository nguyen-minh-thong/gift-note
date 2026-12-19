import { db, markCategoriesDirty } from "@/lib/db/dexie";
import {
  htmlToMarkdown,
  htmlToPlainText,
  serializeNoteToMarkdownFile,
} from "@/lib/markdown/converter";
import { slugifyFileName } from "@/lib/search/vietnamese";
import {
  Category,
  CategoryColorKey,
  CategoryIconKey,
  MediaAttachment,
  Note,
} from "@/types";

function generateId(prefix: string): string {
  const ts = Date.now().toString(36);
  const rnd = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${ts}_${rnd}`;
}

export async function createNewDraftNote(
  initialCategoryIds: string[] = []
): Promise<Note> {
  const now = new Date();
  const iso = now.toISOString();
  const datePart = iso.slice(0, 10);
  const id = generateId("note");
  const shortKey = id.split("_").pop() || "n";
  const repoPath = `notes/${datePart}_ghi-chu_${shortKey}.md`;

  const note: Note = {
    id,
    repoPath,
    title: "",
    contentHtml: "<p></p>",
    contentMarkdown: "",
    plainText: "",
    categoryIds: initialCategoryIds,
    attachments: [],
    pinned: false,
    trashed: false,
    trashedAt: null,
    createdAt: iso,
    updatedAt: iso,
    syncStatus: "dirty",
  };

  await db.notes.put(note);
  return note;
}

export async function updateNoteDraft(
  noteId: string,
  updates: {
    title?: string;
    contentHtml?: string;
    categoryIds?: string[];
    attachments?: MediaAttachment[];
    pinned?: boolean;
  }
): Promise<Note | null> {
  const existing = await db.notes.get(noteId);
  if (!existing) return null;

  const nextTitle = updates.title !== undefined ? updates.title : existing.title;
  const nextHtml =
    updates.contentHtml !== undefined ? updates.contentHtml : existing.contentHtml;
  const nextMd =
    updates.contentHtml !== undefined
      ? htmlToMarkdown(nextHtml)
      : existing.contentMarkdown;
  const nextPlain =
    updates.contentHtml !== undefined
      ? htmlToPlainText(nextHtml)
      : existing.plainText;

  // If the note has never been pushed yet (no remoteSha and not yet synced), we can optionally update its slug cleanly
  let nextRepoPath = existing.repoPath;
  if (
    updates.title !== undefined &&
    existing.syncStatus === "dirty" &&
    !existing.remoteSha &&
    existing.repoPath.includes("_ghi-chu_")
  ) {
    const datePart = existing.createdAt.slice(0, 10);
    const shortKey = existing.id.split("_").pop() || "n";
    const slug = slugifyFileName(nextTitle);
    if (slug && slug !== "note") {
      nextRepoPath = `notes/${datePart}_${slug}_${shortKey}.md`;
    }
  }

  const updated: Note = {
    ...existing,
    repoPath: nextRepoPath,
    title: nextTitle,
    contentHtml: nextHtml,
    contentMarkdown: nextMd,
    plainText: nextPlain,
    categoryIds:
      updates.categoryIds !== undefined ? updates.categoryIds : existing.categoryIds,
    attachments:
      updates.attachments !== undefined ? updates.attachments : existing.attachments,
    pinned: updates.pinned !== undefined ? updates.pinned : existing.pinned,
    updatedAt: new Date().toISOString(),
    syncStatus: "dirty",
  };

  await db.notes.put(updated);
  return updated;
}

export async function togglePinNote(noteId: string): Promise<void> {
  const note = await db.notes.get(noteId);
  if (!note) return;
  await db.notes.update(noteId, {
    pinned: !note.pinned,
    updatedAt: new Date().toISOString(),
    syncStatus: "dirty",
  });
}

export async function moveNoteToTrash(noteId: string): Promise<void> {
  const note = await db.notes.get(noteId);
  if (!note) return;
  const now = new Date().toISOString();
  await db.notes.update(noteId, {
    trashed: true,
    pinned: false,
    trashedAt: now,
    updatedAt: now,
    syncStatus: "dirty",
  });
}

export async function restoreNoteFromTrash(noteId: string): Promise<void> {
  const note = await db.notes.get(noteId);
  if (!note) return;
  await db.notes.update(noteId, {
    trashed: false,
    trashedAt: null,
    updatedAt: new Date().toISOString(),
    syncStatus: "dirty",
  });
}

export async function permanentlyDeleteNote(noteId: string): Promise<void> {
  const note = await db.notes.get(noteId);
  if (!note) return;
  const now = new Date().toISOString();

  await db.transaction(
    "rw",
    [db.notes, db.mediaBlobs, db.pendingDeletions],
    async () => {
      // Queue markdown file deletion on GitHub
      await db.pendingDeletions.put({
        repoPath: note.repoPath,
        deletedAt: now,
      });

      // Queue attached media deletions & clean local IndexedDB blobs
      for (const att of note.attachments) {
        await db.pendingDeletions.put({
          repoPath: att.repoPath,
          deletedAt: now,
        });
        await db.mediaBlobs.delete(att.repoPath);
      }

      await db.notes.delete(noteId);
    }
  );
}

export async function emptyTrashNotes(): Promise<void> {
  const trashedNotes = await db.notes.filter((n) => n.trashed === true).toArray();
  for (const n of trashedNotes) {
    await permanentlyDeleteNote(n.id);
  }
}

export function downloadNoteAsMarkdown(note: Note): void {
  const mdText = serializeNoteToMarkdownFile(note);
  const blob = new Blob([mdText], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const slug = slugifyFileName(note.title || "ghi-chu");
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Category CRUD (user has full freedom over both starter and custom categories)
export async function createCategory(params: {
  name: string;
  color: CategoryColorKey;
  icon: CategoryIconKey;
}): Promise<Category> {
  const count = await db.categories.count();
  const now = new Date().toISOString();
  const cat: Category = {
    id: generateId("cat"),
    name: params.name.trim(),
    color: params.color,
    icon: params.icon,
    order: count,
    createdAt: now,
    updatedAt: now,
  };
  await db.categories.put(cat);
  await markCategoriesDirty(true);
  return cat;
}

export async function updateCategory(
  id: string,
  updates: Partial<Pick<Category, "name" | "color" | "icon" | "order">>
): Promise<void> {
  await db.categories.update(id, {
    ...updates,
    updatedAt: new Date().toISOString(),
  });
  await markCategoriesDirty(true);
}

export async function deleteCategory(id: string): Promise<void> {
  await db.transaction("rw", [db.categories, db.notes], async () => {
    await db.categories.delete(id);
    const affectedNotes = await db.notes
      .filter((n) => n.categoryIds.includes(id))
      .toArray();
    const now = new Date().toISOString();
    for (const note of affectedNotes) {
      await db.notes.update(note.id, {
        categoryIds: note.categoryIds.filter((cid) => cid !== id),
        updatedAt: now,
        syncStatus: "dirty",
      });
    }
  });
  await markCategoriesDirty(true);
}
