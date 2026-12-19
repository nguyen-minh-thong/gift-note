import {
  db,
  ensureStarterCategoriesSeeded,
} from "@/lib/db/dexie";
import {
  inferAttachmentsFromMarkdown,
  parseMarkdownFileToNote,
  serializeNoteToMarkdownFile,
} from "@/lib/markdown/converter";
import { blobToBase64 } from "@/lib/media/processor";
import {
  Category,
  Language,
  Note,
  VaultCategoriesFile,
  VaultConfig,
  VaultIndexFile,
  VaultNoteIndexEntry,
} from "@/types";

const GH_API = "https://api.github.com";

function ghHeaders(accessToken: string, accept = "application/vnd.github+json") {
  return {
    Authorization: `Bearer ${accessToken}`,
    Accept: accept,
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function ghFetch<T>(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<{ status: number; ok: boolean; data: T | null }> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...ghHeaders(accessToken),
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });

  if (res.status === 204 || res.status === 404) {
    return { status: res.status, ok: res.ok, data: null };
  }

  let data: T | null = null;
  try {
    data = (await res.json()) as T;
  } catch {
    data = null;
  }
  return { status: res.status, ok: res.ok, data };
}

async function fetchRepoRawText(
  accessToken: string,
  owner: string,
  repo: string,
  branch: string,
  repoPath: string
): Promise<string | null> {
  const encodedPath = repoPath
    .split("/")
    .map((s) => encodeURIComponent(s))
    .join("/");
  const res = await fetch(
    `${GH_API}/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(
      branch
    )}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/vnd.github.raw+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      cache: "no-store",
    }
  );
  if (!res.ok) return null;
  return await res.text();
}

function buildVaultReadme(repoName: string): string {
  return [
    `# ${repoName}`,
    "",
    "Private personal multimedia notes vault managed by **GiftNote**.",
    "",
    "- `notes/` - Clean Markdown notes with YAML frontmatter",
    "- `media/images/` - Optimized WebP photos",
    "- `media/videos/` - Short MP4 / WebM video clips",
    "- `categories.json` - Custom & starter category definitions",
    "- `index.json` - Fast single-request metadata index",
    "",
  ].join("\n");
}

/**
 * Connects to an existing Private Repository on the user's GitHub account,
 * or automatically creates and initializes it if it does not exist yet.
 */
export async function connectOrInitializeVault(
  accessToken: string,
  owner: string,
  rawRepoName: string,
  lang: Language = "vi"
): Promise<VaultConfig> {
  const repoName = rawRepoName
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "gift-note-vault";

  interface GhRepoInfo {
    name: string;
    default_branch: string;
    size: number;
    private: boolean;
  }

  let repoInfo = await ghFetch<GhRepoInfo>(
    `${GH_API}/repos/${owner}/${repoName}`,
    accessToken
  );

  if (repoInfo.status === 404) {
    const created = await ghFetch<GhRepoInfo>(`${GH_API}/user/repos`, accessToken, {
      method: "POST",
      body: JSON.stringify({
        name: repoName,
        description: "Personal multimedia notes vault powered by GiftNote",
        private: true,
        auto_init: true,
      }),
    });

    if (!created.ok || !created.data) {
      throw new Error(
        "Không thể tạo Private Repository trên GitHub. Vui lòng kiểm tra quyền 'repo' của tài khoản."
      );
    }
    repoInfo = created;
  } else if (!repoInfo.ok || !repoInfo.data) {
    throw new Error("Không thể truy cập kho lưu trữ trên GitHub.");
  }

  const branch = repoInfo.data?.default_branch || "main";

  // Verify the branch has at least 1 commit (if user created an empty uninitialized repo manually)
  const refCheck = await ghFetch<{ object: { sha: string } }>(
    `${GH_API}/repos/${owner}/${repoName}/git/ref/heads/${encodeURIComponent(branch)}`,
    accessToken
  );

  if (refCheck.status === 404 || refCheck.status === 409) {
    const readmeB64 = btoa(unescape(encodeURIComponent(buildVaultReadme(repoName))));
    await ghFetch(`${GH_API}/repos/${owner}/${repoName}/contents/README.md`, accessToken, {
      method: "PUT",
      body: JSON.stringify({
        message: "chore: initialize GiftNote private vault",
        content: readmeB64,
        branch,
      }),
    });
  }

  const config: VaultConfig = {
    id: "active",
    owner,
    repo: repoName,
    branch,
    initialized: true,
  };

  await db.vaultConfig.put(config);

  // Pull existing categories & notes if repo already has vault data; otherwise seed starter categories
  const pulled = await pullVaultFromGitHub(accessToken);
  if (!pulled.hadRemoteCategories) {
    await ensureStarterCategoriesSeeded(lang);
  }

  return (await db.vaultConfig.get("active")) || config;
}

/**
 * Pulls latest categories & notes from the user's Private GitHub Repository into IndexedDB
 * without clobbering any local unsynced ('dirty') drafts.
 */
export async function pullVaultFromGitHub(
  accessToken: string
): Promise<{ pulledNotesCount: number; hadRemoteCategories: boolean }> {
  const cfg = await db.vaultConfig.get("active");
  if (!cfg) {
    throw new Error("Vault chưa được thiết lập.");
  }

  const { owner, repo, branch } = cfg;

  // Check latest commit SHA
  const refRes = await ghFetch<{ object: { sha: string } }>(
    `${GH_API}/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`,
    accessToken
  );
  const latestCommitSha = refRes.data?.object?.sha;

  // 1. Pull categories.json
  let hadRemoteCategories = false;
  const rawCats = await fetchRepoRawText(
    accessToken,
    owner,
    repo,
    branch,
    "categories.json"
  );
  if (rawCats) {
    try {
      const parsedCats = JSON.parse(rawCats) as VaultCategoriesFile;
      if (Array.isArray(parsedCats.categories)) {
        hadRemoteCategories = true;
        if (!cfg.categoriesDirty) {
          await db.categories.clear();
          if (parsedCats.categories.length > 0) {
            await db.categories.bulkPut(parsedCats.categories);
          }
          if (typeof window !== "undefined") {
            localStorage.setItem("giftnote_cats_seeded", "1");
          }
        }
      }
    } catch {
      // Ignore malformed categories.json
    }
  }

  // 2. Pull index.json & inspect remote notes
  let pulledNotesCount = 0;
  const rawIndex = await fetchRepoRawText(accessToken, owner, repo, branch, "index.json");
  const remoteEntries = new Map<string, VaultNoteIndexEntry>();

  if (rawIndex) {
    try {
      const parsedIndex = JSON.parse(rawIndex) as VaultIndexFile;
      if (Array.isArray(parsedIndex.notes)) {
        for (const entry of parsedIndex.notes) {
          remoteEntries.set(entry.id, entry);
        }
      }
    } catch {
      // Ignore malformed index.json
    }
  }

  const localNotes = await db.notes.toArray();
  const localById = new Map<string, Note>(localNotes.map((n) => [n.id, n]));
  const pendingDels = new Set(
    (await db.pendingDeletions.toArray()).map((d) => d.repoPath)
  );

  // Remove local synced notes that no longer exist in remote index.json (if index.json existed)
  if (rawIndex) {
    for (const local of localNotes) {
      if (
        local.syncStatus === "synced" &&
        !remoteEntries.has(local.id)
      ) {
        await db.notes.delete(local.id);
      }
    }
  }

  // Fetch new or updated note markdown files
  for (const entry of Array.from(remoteEntries.values())) {
    if (pendingDels.has(entry.repoPath)) continue;

    const existing = localById.get(entry.id);
    // Do not overwrite local unsynced edits
    if (existing && existing.syncStatus === "dirty") continue;

    // Skip downloading markdown body if local synced version has exact same updatedAt & trashed/pinned state
    if (
      existing &&
      existing.syncStatus === "synced" &&
      existing.updatedAt === entry.updatedAt &&
      existing.pinned === entry.pinned &&
      existing.trashed === entry.trashed
    ) {
      continue;
    }

    const mdContent = await fetchRepoRawText(
      accessToken,
      owner,
      repo,
      branch,
      entry.repoPath
    );
    if (mdContent === null) continue;

    const parsed = parseMarkdownFileToNote(mdContent, entry.title);
    const attachments =
      entry.attachments && entry.attachments.length > 0
        ? entry.attachments.map((a) => ({ ...a, pendingPush: false }))
        : inferAttachmentsFromMarkdown(parsed.bodyMarkdown);

    const noteRecord: Note = {
      id: entry.id,
      repoPath: entry.repoPath,
      title:
        (typeof parsed.frontmatter.title === "string"
          ? parsed.frontmatter.title
          : entry.title) || "",
      contentHtml: parsed.bodyHtml,
      contentMarkdown: parsed.bodyMarkdown,
      plainText: parsed.plainText,
      categoryIds: Array.isArray(entry.categoryIds) ? entry.categoryIds : [],
      attachments,
      pinned: Boolean(entry.pinned),
      trashed: Boolean(entry.trashed),
      trashedAt: entry.trashedAt || null,
      createdAt: entry.createdAt || new Date().toISOString(),
      updatedAt: entry.updatedAt || new Date().toISOString(),
      syncStatus: "synced",
    };

    await db.notes.put(noteRecord);
    pulledNotesCount++;
  }

  // Also discover any standalone .md files placed directly into notes/ on GitHub web without index.json
  if (latestCommitSha) {
    const commitRes = await ghFetch<{ tree: { sha: string } }>(
      `${GH_API}/repos/${owner}/${repo}/git/commits/${latestCommitSha}`,
      accessToken
    );
    const treeSha = commitRes.data?.tree?.sha;
    if (treeSha) {
      const treeRes = await ghFetch<{
        tree: Array<{ path: string; type: string; sha: string }>;
      }>(
        `${GH_API}/repos/${owner}/${repo}/git/trees/${treeSha}?recursive=1`,
        accessToken
      );

      const currentRepoPaths = new Set(
        (await db.notes.toArray()).map((n) => n.repoPath)
      );

      for (const item of treeRes.data?.tree || []) {
        if (
          item.type === "blob" &&
          item.path.startsWith("notes/") &&
          item.path.endsWith(".md") &&
          !currentRepoPaths.has(item.path) &&
          !pendingDels.has(item.path)
        ) {
          const mdContent = await fetchRepoRawText(
            accessToken,
            owner,
            repo,
            branch,
            item.path
          );
          if (!mdContent) continue;

          const fileNameSlug = item.path
            .replace(/^notes\//, "")
            .replace(/\.md$/, "");
          const parsed = parseMarkdownFileToNote(mdContent, fileNameSlug);
          const fm = parsed.frontmatter;
          const now = new Date().toISOString();
          const noteId =
            typeof fm.id === "string" && fm.id
              ? fm.id
              : `note_${fileNameSlug}_${item.sha.slice(0, 6)}`;

          const noteRecord: Note = {
            id: noteId,
            repoPath: item.path,
            title:
              (typeof fm.title === "string" ? fm.title : fileNameSlug) || "",
            contentHtml: parsed.bodyHtml,
            contentMarkdown: parsed.bodyMarkdown,
            plainText: parsed.plainText,
            categoryIds: Array.isArray(fm.categories)
              ? (fm.categories as string[])
              : [],
            attachments: inferAttachmentsFromMarkdown(parsed.bodyMarkdown),
            pinned: Boolean(fm.pinned),
            trashed: Boolean(fm.trashed),
            trashedAt: null,
            createdAt: typeof fm.createdAt === "string" ? fm.createdAt : now,
            updatedAt: typeof fm.updatedAt === "string" ? fm.updatedAt : now,
            syncStatus: "synced",
            remoteSha: item.sha,
          };

          await db.notes.put(noteRecord);
          pulledNotesCount++;
        }
      }
    }

    await db.vaultConfig.update("active", {
      lastSyncedCommitSha: latestCommitSha,
      lastSyncedAt: new Date().toISOString(),
    });
  }

  return { pulledNotesCount, hadRemoteCategories };
}

/**
 * Bundles all pending local changes (new/edited notes, WebP images, short videos,
 * deleted files, categories.json, and index.json) into ONE clean Atomic Git Commit!
 */
export async function pushVaultChangesToGitHub(
  accessToken: string,
  onProgress?: (stage: string) => void
): Promise<{ pushed: boolean; commitSha?: string; summary: string }> {
  const cfg = await db.vaultConfig.get("active");
  if (!cfg) {
    throw new Error("Vault chưa được thiết lập.");
  }

  const { owner, repo, branch } = cfg;

  const [dirtyNotes, pendingMedia, pendingDeletions, allCategories] =
    await Promise.all([
      db.notes.where("syncStatus").equals("dirty").toArray(),
      db.mediaBlobs.filter((m) => m.pendingPush === true).toArray(),
      db.pendingDeletions.toArray(),
      db.categories.orderBy("order").toArray(),
    ]);

  if (
    dirtyNotes.length === 0 &&
    pendingMedia.length === 0 &&
    pendingDeletions.length === 0 &&
    !cfg.categoriesDirty
  ) {
    return {
      pushed: false,
      commitSha: cfg.lastSyncedCommitSha,
      summary: "No pending changes",
    };
  }

  // 1. Fetch current branch HEAD commit & base tree
  onProgress?.("Đang kiểm tra nhánh GitHub...");
  const refRes = await ghFetch<{ object: { sha: string } }>(
    `${GH_API}/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`,
    accessToken
  );
  if (!refRes.ok || !refRes.data?.object?.sha) {
    throw new Error("Không đọc được nhánh mặc định trên GitHub Repo.");
  }
  const parentCommitSha = refRes.data.object.sha;

  const commitRes = await ghFetch<{ tree: { sha: string } }>(
    `${GH_API}/repos/${owner}/${repo}/git/commits/${parentCommitSha}`,
    accessToken
  );
  if (!commitRes.ok || !commitRes.data?.tree?.sha) {
    throw new Error("Không đọc được Git Tree hiện tại.");
  }
  const baseTreeSha = commitRes.data.tree.sha;

  // Read existing remote paths so `sha: null` deletions only target paths present in base_tree
  const existingTreeRes = await ghFetch<{
    tree: Array<{ path: string; type: string }>;
  }>(
    `${GH_API}/repos/${owner}/${repo}/git/trees/${baseTreeSha}?recursive=1`,
    accessToken
  );
  const remoteExistingPaths = new Set(
    (existingTreeRes.data?.tree || [])
      .filter((t) => t.type === "blob")
      .map((t) => t.path)
  );

  interface GitTreeInputItem {
    path: string;
    mode: "100644";
    type: "blob";
    sha?: string | null;
    content?: string;
  }

  const treeItems: GitTreeInputItem[] = [];

  // 2. Upload pending binary media (WebP images & short MP4/WebM videos) directly to GitHub Blobs API
  for (let i = 0; i < pendingMedia.length; i++) {
    const media = pendingMedia[i];
    onProgress?.(`Đang tải media (${i + 1}/${pendingMedia.length})...`);
    const b64 = await blobToBase64(media.blob);
    const blobRes = await ghFetch<{ sha: string }>(
      `${GH_API}/repos/${owner}/${repo}/git/blobs`,
      accessToken,
      {
        method: "POST",
        body: JSON.stringify({
          content: b64,
          encoding: "base64",
        }),
      }
    );

    if (!blobRes.ok || !blobRes.data?.sha) {
      throw new Error(`Tải tệp media thất bại: ${media.repoPath}`);
    }

    treeItems.push({
      path: media.repoPath,
      mode: "100644",
      type: "blob",
      sha: blobRes.data.sha,
    });

    await db.mediaBlobs.update(media.repoPath, {
      remoteSha: blobRes.data.sha,
    });
  }

  // 3. Prepare dirty Note Markdown files
  const pendingDeleteSet = new Set(pendingDeletions.map((d) => d.repoPath));
  for (const note of dirtyNotes) {
    if (pendingDeleteSet.has(note.repoPath)) continue;
    const mdText = serializeNoteToMarkdownFile(note);
    treeItems.push({
      path: note.repoPath,
      mode: "100644",
      type: "blob",
      content: mdText,
    });
  }

  // 4. Add explicit deletions ONLY for files that actually exist on the remote tree
  let actualRemoteDeletions = 0;
  for (const del of pendingDeletions) {
    if (remoteExistingPaths.has(del.repoPath)) {
      treeItems.push({
        path: del.repoPath,
        mode: "100644",
        type: "blob",
        sha: null,
      });
      actualRemoteDeletions++;
    }
  }

  // 5. Rebuild index.json & categories.json
  const allNotesNow = await db.notes.toArray();
  const nowIso = new Date().toISOString();

  const indexPayload: VaultIndexFile = {
    version: 1,
    updatedAt: nowIso,
    notes: allNotesNow
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((n) => ({
        id: n.id,
        repoPath: n.repoPath,
        title: n.title,
        excerpt: n.plainText.slice(0, 220),
        categoryIds: n.categoryIds,
        attachments: n.attachments.map(({ pendingPush: _p, ...rest }) => rest),
        pinned: n.pinned,
        trashed: n.trashed,
        trashedAt: n.trashedAt || null,
        createdAt: n.createdAt,
        updatedAt: n.updatedAt,
      })),
  };

  treeItems.push({
    path: "index.json",
    mode: "100644",
    type: "blob",
    content: JSON.stringify(indexPayload, null, 2) + "\n",
  });

  const categoriesPayload: VaultCategoriesFile = {
    version: 1,
    updatedAt: nowIso,
    categories: allCategories as Category[],
  };

  treeItems.push({
    path: "categories.json",
    mode: "100644",
    type: "blob",
    content: JSON.stringify(categoriesPayload, null, 2) + "\n",
  });

  if (!remoteExistingPaths.has("README.md")) {
    treeItems.push({
      path: "README.md",
      mode: "100644",
      type: "blob",
      content: buildVaultReadme(repo),
    });
  }

  // 6. Create Git Tree -> Atomic Commit -> Update Branch Ref
  onProgress?.("Đang đóng gói Atomic Git Commit...");
  const newTreeRes = await ghFetch<{ sha: string }>(
    `${GH_API}/repos/${owner}/${repo}/git/trees`,
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({
        base_tree: baseTreeSha,
        tree: treeItems,
      }),
    }
  );

  if (!newTreeRes.ok || !newTreeRes.data?.sha) {
    throw new Error("Tạo Git Tree trên GitHub thất bại.");
  }

  const parts: string[] = [];
  if (dirtyNotes.length > 0) parts.push(`${dirtyNotes.length} note(s)`);
  if (pendingMedia.length > 0) parts.push(`${pendingMedia.length} media`);
  if (actualRemoteDeletions > 0) parts.push(`${actualRemoteDeletions} deleted`);
  if (cfg.categoriesDirty) parts.push("categories");
  const summary = parts.join(", ") || "vault index";

  const newCommitRes = await ghFetch<{ sha: string }>(
    `${GH_API}/repos/${owner}/${repo}/git/commits`,
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({
        message: `sync(vault): update ${summary} via GiftNote`,
        tree: newTreeRes.data.sha,
        parents: [parentCommitSha],
      }),
    }
  );

  if (!newCommitRes.ok || !newCommitRes.data?.sha) {
    throw new Error("Tạo Git Commit trên GitHub thất bại.");
  }

  const updateRefRes = await ghFetch(
    `${GH_API}/repos/${owner}/${repo}/git/refs/heads/${encodeURIComponent(branch)}`,
    accessToken,
    {
      method: "PATCH",
      body: JSON.stringify({
        sha: newCommitRes.data.sha,
        force: false,
      }),
    }
  );

  if (!updateRefRes.ok) {
    throw new Error(
      "Kho GitHub vừa có commit mới từ thiết bị khác. Vui lòng bấm Pull trước khi Push."
    );
  }

  // 7. Mark everything locally synced!
  await db.transaction(
    "rw",
    [db.notes, db.mediaBlobs, db.pendingDeletions, db.vaultConfig],
    async () => {
      for (const note of dirtyNotes) {
        const cleanAttachments = note.attachments.map((a) => ({
          ...a,
          pendingPush: false,
        }));
        await db.notes.update(note.id, {
          syncStatus: "synced",
          attachments: cleanAttachments,
        });
      }

      for (const media of pendingMedia) {
        await db.mediaBlobs.update(media.repoPath, {
          pendingPush: false,
        });
      }

      await db.pendingDeletions.clear();
      await db.vaultConfig.update("active", {
        categoriesDirty: false,
        lastSyncedCommitSha: newCommitRes.data!.sha,
        lastSyncedAt: nowIso,
      });
    }
  );

  return {
    pushed: true,
    commitSha: newCommitRes.data.sha,
    summary,
  };
}
