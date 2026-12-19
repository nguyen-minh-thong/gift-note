import { marked } from "marked";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";
import { MediaAttachment, Note } from "@/types";

let turndownInstance: TurndownService | null = null;

function getTurndown(): TurndownService {
  if (turndownInstance) return turndownInstance;

  const td = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    emDelimiter: "*",
  });

  td.use(gfm);

  // Preserve task list items (<ul data-type="taskList"><li data-checked="true">...</li></ul>)
  td.addRule("tiptapTaskItem", {
    filter: (node) => {
      return (
        node.nodeName === "LI" &&
        (node as HTMLElement).getAttribute("data-type") === "taskItem"
      );
    },
    replacement: (content, node) => {
      const el = node as HTMLElement;
      const checked = el.getAttribute("data-checked") === "true";
      const cleanContent = content.trim().replace(/\n+/g, " ");
      return `- [${checked ? "x" : " "}] ${cleanContent}\n`;
    },
  });

  // Preserve vault-relative images (../media/images/...) even when rendered as blob: URLs in editor
  td.addRule("vaultImage", {
    filter: "img",
    replacement: (_content, node) => {
      const el = node as HTMLElement;
      const repoPath = el.getAttribute("data-repo-path");
      const alt = (el.getAttribute("alt") || "image").replace(/[\[\]]/g, "");
      const src = repoPath ? `../${repoPath}` : el.getAttribute("src") || "";
      if (!src || src.startsWith("blob:")) {
        return repoPath ? `![${alt}](../${repoPath})` : "";
      }
      return `![${alt}](${src})`;
    },
  });

  // Preserve inline <video> elements cleanly inside Markdown so GitHub & GiftNote both understand them
  td.addRule("vaultVideo", {
    filter: "video",
    replacement: (_content, node) => {
      const el = node as HTMLElement;
      const repoPath = el.getAttribute("data-repo-path");
      const src = repoPath ? `../${repoPath}` : el.getAttribute("src") || "";
      if (!src) return "";
      return `\n\n<video controls preload="metadata" data-repo-path="${repoPath || ""}" src="${src}"></video>\n\n`;
    },
  });

  turndownInstance = td;
  return td;
}

export function htmlToMarkdown(html: string): string {
  if (!html || html === "<p></p>") return "";
  return getTurndown().turndown(html).trim();
}

export function htmlToPlainText(html: string): string {
  if (!html) return "";
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

export function markdownToHtml(markdown: string): string {
  if (!markdown.trim()) return "<p></p>";

  // Convert GFM task lists `- [x] Task` into Tiptap-compatible taskList HTML after marked parse
  const rawHtml = marked.parse(markdown, { async: false, gfm: true, breaks: true }) as string;

  // Upgrade standard GFM checkbox <li><input checked="" disabled="" type="checkbox"> text</li> to Tiptap taskList/taskItem
  let processed = rawHtml.replace(
    /<ul>\s*((?:<li><input[^>]*type="checkbox"[^>]*>[\s\S]*?<\/li>\s*)+)<\/ul>/gi,
    (_match, innerLis: string) => {
      const items = innerLis.replace(
        /<li><input([^>]*)type="checkbox"([^>]*)>\s*([\s\S]*?)<\/li>/gi,
        (_liMatch, before: string, after: string, body: string) => {
          const isChecked = /checked/i.test(before + after);
          return `<li data-type="taskItem" data-checked="${isChecked ? "true" : "false"}"><p>${body.trim()}</p></li>`;
        }
      );
      return `<ul data-type="taskList">${items}</ul>`;
    }
  );

  // Restore data-repo-path on images pointing to ../media/...
  processed = processed.replace(
    /<img([^>]*?)src="\.\.\/(media\/[^"]+)"([^>]*?)>/gi,
    '<img$1src="../$2" data-repo-path="$2"$3>'
  );

  return processed;
}

/**
 * Serializes a Note into a complete Markdown file with YAML Frontmatter
 * so that opening the file directly on GitHub looks clean, readable, and structured.
 */
export function serializeNoteToMarkdownFile(note: Note): string {
  const escapeYaml = (val: string) => JSON.stringify(val || "");
  const lines: string[] = [
    "---",
    `id: ${escapeYaml(note.id)}`,
    `title: ${escapeYaml(note.title)}`,
    `categories: [${note.categoryIds.map((c) => escapeYaml(c)).join(", ")}]`,
    `pinned: ${note.pinned ? "true" : "false"}`,
    `trashed: ${note.trashed ? "true" : "false"}`,
    `createdAt: ${escapeYaml(note.createdAt)}`,
    `updatedAt: ${escapeYaml(note.updatedAt)}`,
    "---",
    "",
  ];

  if (note.title.trim()) {
    lines.push(`# ${note.title.trim()}`, "");
  }

  const bodyMd = note.contentMarkdown.trim();
  if (bodyMd) {
    lines.push(bodyMd, "");
  }

  // Ensure any attached media not already referenced inline in markdown is listed in an Attachments section
  const unreferenced = note.attachments.filter(
    (att) => !bodyMd.includes(att.repoPath)
  );

  if (unreferenced.length > 0) {
    lines.push("---", "", "### Media", "");
    for (const att of unreferenced) {
      if (att.type === "image") {
        lines.push(`![${att.fileName}](../${att.repoPath})`, "");
      } else {
        lines.push(
          `<video controls preload="metadata" data-repo-path="${att.repoPath}" src="../${att.repoPath}"></video>`,
          ""
        );
      }
    }
  }

  return lines.join("\n").trim() + "\n";
}

export interface ParsedMarkdownNote {
  frontmatter: Record<string, unknown>;
  bodyMarkdown: string;
  bodyHtml: string;
  plainText: string;
}

/**
 * Parses a Markdown file pulled from GitHub back into structured metadata + Tiptap HTML.
 */
export function parseMarkdownFileToNote(
  rawFileContent: string,
  fallbackTitle = ""
): ParsedMarkdownNote {
  const fmRegex = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
  const match = rawFileContent.match(fmRegex);
  const frontmatter: Record<string, unknown> = {};
  let body = rawFileContent;

  if (match) {
    body = rawFileContent.slice(match[0].length);
    const fmLines = match[1].split(/\r?\n/);
    for (const line of fmLines) {
      const colonIdx = line.indexOf(":");
      if (colonIdx === -1) continue;
      const key = line.slice(0, colonIdx).trim();
      const rawVal = line.slice(colonIdx + 1).trim();
      try {
        frontmatter[key] = JSON.parse(rawVal);
      } catch {
        if (rawVal === "true") frontmatter[key] = true;
        else if (rawVal === "false") frontmatter[key] = false;
        else frontmatter[key] = rawVal;
      }
    }
  }

  // Strip the top `# Title` line if it duplicates frontmatter title (since editor has a dedicated Title field)
  const titleFromFm =
    typeof frontmatter.title === "string" ? frontmatter.title.trim() : fallbackTitle.trim();
  let cleanedBody = body.trim();
  if (titleFromFm) {
    const headingPrefix = `# ${titleFromFm}`;
    if (cleanedBody.startsWith(headingPrefix)) {
      cleanedBody = cleanedBody.slice(headingPrefix.length).trim();
    }
  }

  // Strip trailing auto-generated `---\n\n### Media` gallery block if attachments are rendered in the dedicated attachment strip
  const mediaGalleryIdx = cleanedBody.indexOf("---\n\n### Media\n");
  if (mediaGalleryIdx !== -1) {
    cleanedBody = cleanedBody.slice(0, mediaGalleryIdx).trim();
  }

  const bodyHtml = markdownToHtml(cleanedBody);
  const plainText = htmlToPlainText(bodyHtml);

  return {
    frontmatter,
    bodyMarkdown: cleanedBody,
    bodyHtml,
    plainText,
  };
}

export function inferAttachmentsFromMarkdown(markdown: string): MediaAttachment[] {
  const found: MediaAttachment[] = [];
  const seen = new Set<string>();
  const now = new Date().toISOString();

  const imgRegex = /!\[([^\]]*)\]\(\.\.\/(media\/images\/[^)]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = imgRegex.exec(markdown)) !== null) {
    const repoPath = m[2];
    if (seen.has(repoPath)) continue;
    seen.add(repoPath);
    found.push({
      id: `att_${repoPath.split("/").pop() || Math.random().toString(36).slice(2, 8)}`,
      type: "image",
      repoPath,
      fileName: m[1] || repoPath.split("/").pop() || "image.webp",
      mimeType: repoPath.endsWith(".webp") ? "image/webp" : "image/png",
      sizeBytes: 0,
      createdAt: now,
    });
  }

  const vidRegex = /media\/videos\/[a-zA-Z0-9._-]+/g;
  while ((m = vidRegex.exec(markdown)) !== null) {
    const repoPath = m[0];
    if (seen.has(repoPath)) continue;
    seen.add(repoPath);
    found.push({
      id: `att_${repoPath.split("/").pop() || Math.random().toString(36).slice(2, 8)}`,
      type: "video",
      repoPath,
      fileName: repoPath.split("/").pop() || "video.mp4",
      mimeType: repoPath.endsWith(".webm") ? "video/webm" : "video/mp4",
      sizeBytes: 0,
      createdAt: now,
    });
  }

  return found;
}
