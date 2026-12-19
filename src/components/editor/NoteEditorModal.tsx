"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import {
  Bold,
  Camera,
  Check,
  CheckSquare,
  CloudUpload,
  Code,
  Copy,
  Download,
  Film,
  Heading1,
  Heading2,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Pin,
  Plus,
  Quote,
  RotateCcw,
  Strikethrough,
  Tag,
  Trash2,
  Underline as UnderlineIcon,
  X,
} from "lucide-react";
import { Category, MediaAttachment, Note } from "@/types";
import { useApp } from "@/components/providers/AppContext";
import {
  downloadNoteAsMarkdown,
  moveNoteToTrash,
  permanentlyDeleteNote,
  restoreNoteFromTrash,
  updateNoteDraft,
} from "@/lib/db/operations";
import {
  formatBytes,
  ingestMediaFile,
  MediaValidationError,
  resolveMediaObjectUrl,
} from "@/lib/media/processor";
import { serializeNoteToMarkdownFile } from "@/lib/markdown/converter";
import { CategoryBadge } from "@/components/ui/CategoryIcon";
import { VaultMediaView } from "@/components/media/VaultMediaView";
import { CameraCaptureModal } from "@/components/editor/CameraCaptureModal";

/**
 * Extend Tiptap Image node so it preserves `data-repo-path` when serializing back to Markdown.
 */
const VaultImageExtension = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      "data-repo-path": {
        default: null,
        parseHTML: (el) => el.getAttribute("data-repo-path"),
        renderHTML: (attrs) => {
          if (!attrs["data-repo-path"]) return {};
          return { "data-repo-path": attrs["data-repo-path"] };
        },
      },
    };
  },
});

interface NoteEditorModalProps {
  note: Note | null;
  categories: Category[];
  onClose: () => void;
  onOpenCategoryManager: () => void;
  onPushVault: () => Promise<void>;
  pushing: boolean;
}

export function NoteEditorModal({
  note,
  categories,
  onClose,
  onOpenCategoryManager,
  onPushVault,
  pushing,
}: NoteEditorModalProps) {
  const { t, showToast, session, vaultConfig } = useApp();

  const [title, setTitle] = useState(note?.title || "");
  const [selectedCatIds, setSelectedCatIds] = useState<string[]>(
    note?.categoryIds || []
  );
  const [attachments, setAttachments] = useState<MediaAttachment[]>(
    note?.attachments || []
  );
  const [pinned, setPinned] = useState<boolean>(note?.pinned || false);
  const [syncStatus, setSyncStatus] = useState<"synced" | "dirty">(
    note?.syncStatus || "dirty"
  );
  const [processingMedia, setProcessingMedia] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [catPickerOpen, setCatPickerOpen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<MediaAttachment | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const currentNoteIdRef = useRef<string | null>(note?.id || null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TaskList,
      TaskItem.configure({ nested: true }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { class: "text-accent-ink underline cursor-pointer" },
      }),
      VaultImageExtension.configure({
        HTMLAttributes: {
          class: "rounded-xl max-h-[420px] w-auto object-contain my-3 border border-hairline",
        },
      }),
      Placeholder.configure({
        placeholder: t.editorBodyPlaceholder,
      }),
    ],
    content: note?.contentHtml || "<p></p>",
    editorProps: {
      attributes: {
        class:
          "tiptap-editor prose-craft min-h-[260px] focus:outline-none text-ink-primary text-base leading-relaxed",
      },
      handlePaste: (_view, event) => {
        const items = event.clipboardData?.items;
        if (!items) return false;
        const mediaFiles: File[] = [];
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.type.startsWith("image/") || item.type.startsWith("video/")) {
            const f = item.getAsFile();
            if (f) mediaFiles.push(f);
          }
        }
        if (mediaFiles.length > 0) {
          event.preventDefault();
          void handleMediaFiles(mediaFiles, true);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (!currentNoteIdRef.current) return;
      const html = ed.getHTML();
      setSyncStatus("dirty");
      void updateNoteDraft(currentNoteIdRef.current, { contentHtml: html });
    },
  });

  // Sync editor state when switching to a different note & hydrate private-repo inline image blob URLs
  useEffect(() => {
    if (!note) {
      currentNoteIdRef.current = null;
      return;
    }

    const isDifferentNote = currentNoteIdRef.current !== note.id;
    currentNoteIdRef.current = note.id;
    setTitle(note.title);
    setSelectedCatIds(note.categoryIds);
    setAttachments(note.attachments);
    setPinned(note.pinned);
    setSyncStatus(note.syncStatus);

    if (editor && isDifferentNote) {
      editor.commands.setContent(note.contentHtml || "<p></p>", false);

      // Hydrate any inline <img data-repo-path="media/images/..."> to playable blob: URLs
      const hydrateInlineImages = async () => {
        const html = note.contentHtml || "";
        const regex = /data-repo-path="(media\/images\/[^"]+)"/g;
        let match: RegExpExecArray | null;
        let updatedHtml = html;
        let changed = false;

        const ghCtx =
          session?.accessToken && vaultConfig
            ? {
                accessToken: session.accessToken,
                owner: vaultConfig.owner,
                repo: vaultConfig.repo,
                branch: vaultConfig.branch,
              }
            : undefined;

        while ((match = regex.exec(html)) !== null) {
          const repoPath = match[1];
          const blobUrl = await resolveMediaObjectUrl(repoPath, ghCtx);
          if (blobUrl) {
            updatedHtml = updatedHtml.replace(
              new RegExp(`src="[^"]*"([^>]*data-repo-path="${repoPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}")`, "g"),
              `src="${blobUrl}"$1`
            );
            updatedHtml = updatedHtml.replace(
              new RegExp(`(data-repo-path="${repoPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*)src="[^"]*"`, "g"),
              `$1src="${blobUrl}"`
            );
            changed = true;
          }
        }

        if (changed && currentNoteIdRef.current === note.id) {
          editor.commands.setContent(updatedHtml, false);
        }
      };

      void hydrateInlineImages();
    }
  }, [note, editor, session?.accessToken, vaultConfig]);

  // Close on Escape
  useEffect(() => {
    if (!note) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (lightboxImage) {
          setLightboxImage(null);
        } else if (!cameraOpen) {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [note, lightboxImage, cameraOpen, onClose]);

  const handleTitleChange = (val: string) => {
    setTitle(val);
    setSyncStatus("dirty");
    if (note) {
      void updateNoteDraft(note.id, { title: val });
    }
  };

  const handleToggleCategory = (catId: string) => {
    if (!note) return;
    const exists = selectedCatIds.includes(catId);
    const next = exists
      ? selectedCatIds.filter((id) => id !== catId)
      : [...selectedCatIds, catId];
    setSelectedCatIds(next);
    setSyncStatus("dirty");
    void updateNoteDraft(note.id, { categoryIds: next });
  };

  const handleTogglePin = () => {
    if (!note) return;
    const next = !pinned;
    setPinned(next);
    setSyncStatus("dirty");
    void updateNoteDraft(note.id, { pinned: next });
  };

  const handleMediaFiles = useCallback(
    async (files: File[], insertImagesInline = false) => {
      if (!note || files.length === 0) return;
      setProcessingMedia(true);
      try {
        const added: MediaAttachment[] = [];
        for (const file of files) {
          try {
            const { attachment, objectUrl } = await ingestMediaFile(file);
            added.push(attachment);

            if (insertImagesInline && attachment.type === "image" && editor) {
              editor
                .chain()
                .focus()
                .setImage({
                  src: objectUrl,
                  alt: attachment.fileName,
                  // @ts-expect-error custom attribute registered on VaultImageExtension
                  "data-repo-path": attachment.repoPath,
                })
                .run();
            }
          } catch (err) {
            if (err instanceof MediaValidationError) {
              showToast(
                err.code === "VIDEO_TOO_LARGE"
                  ? t.videoTooLargeError
                  : t.unsupportedMediaError,
                "error"
              );
            } else {
              showToast(t.unsupportedMediaError, "error");
            }
          }
        }

        if (added.length > 0) {
          setAttachments((prev) => {
            const next = [...prev, ...added];
            void updateNoteDraft(note.id, { attachments: next });
            return next;
          });
          setSyncStatus("dirty");
        }
      } finally {
        setProcessingMedia(false);
      }
    },
    [note, editor, showToast, t.unsupportedMediaError, t.videoTooLargeError]
  );

  const handleRemoveAttachment = async (att: MediaAttachment) => {
    if (!note) return;
    const next = attachments.filter((a) => a.id !== att.id);
    setAttachments(next);
    setSyncStatus("dirty");
    await updateNoteDraft(note.id, { attachments: next });
  };

  const handleInsertAttachmentInline = async (att: MediaAttachment) => {
    if (!editor || att.type !== "image") return;
    const ghCtx =
      session?.accessToken && vaultConfig
        ? {
            accessToken: session.accessToken,
            owner: vaultConfig.owner,
            repo: vaultConfig.repo,
            branch: vaultConfig.branch,
          }
        : undefined;
    const url = await resolveMediaObjectUrl(att.repoPath, ghCtx);
    if (!url) return;

    editor
      .chain()
      .focus()
      .setImage({
        src: url,
        alt: att.fileName,
        // @ts-expect-error custom attribute registered on VaultImageExtension
        "data-repo-path": att.repoPath,
      })
      .run();
  };

  if (!note) return null;

  const activeCategories = categories.filter((c) =>
    selectedCatIds.includes(c.id)
  );

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-2 sm:p-5 overflow-y-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingOver(true);
          }}
          onDragLeave={() => setIsDraggingOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingOver(false);
            const droppedFiles = Array.from(e.dataTransfer.files || []);
            if (droppedFiles.length > 0) {
              void handleMediaFiles(droppedFiles, false);
            }
          }}
          className={`relative w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl bg-elevated border shadow-modal transition-all ${
            isDraggingOver
              ? "border-accent ring-4 ring-accent/20"
              : "border-hairline"
          }`}
        >
          {/* Top Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-hairline">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                  syncStatus === "dirty"
                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                    : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    syncStatus === "dirty" ? "bg-amber-500" : "bg-emerald-500"
                  }`}
                />
                {syncStatus === "dirty" ? t.draftBadge : t.syncedBadge}
              </span>

              {syncStatus === "dirty" && (
                <button
                  type="button"
                  disabled={pushing}
                  onClick={async () => {
                    await onPushVault();
                    setSyncStatus("synced");
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-accent/10 hover:bg-accent/20 text-accent-ink text-xs font-medium transition-colors disabled:opacity-50"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  {pushing ? t.pushing : t.pushToGitHub}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              {!note.trashed ? (
                <>
                  <button
                    type="button"
                    onClick={handleTogglePin}
                    title={pinned ? t.unpinNote : t.pinNote}
                    aria-label={pinned ? t.unpinNote : t.pinNote}
                    className={`p-2 rounded-xl transition-colors ${
                      pinned
                        ? "bg-accent-soft text-accent-ink"
                        : "text-ink-secondary hover:bg-surface"
                    }`}
                  >
                    <Pin className={`w-4 h-4 ${pinned ? "fill-current" : ""}`} />
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const md = serializeNoteToMarkdownFile({
                        ...note,
                        title,
                        categoryIds: selectedCatIds,
                        attachments,
                        pinned,
                      });
                      await navigator.clipboard.writeText(md);
                      showToast(t.copiedToast, "success");
                    }}
                    title={t.copyMarkdown}
                    aria-label={t.copyMarkdown}
                    className="p-2 rounded-xl text-ink-secondary hover:bg-surface transition-colors"
                  >
                    <Copy className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      downloadNoteAsMarkdown({
                        ...note,
                        title,
                        categoryIds: selectedCatIds,
                        attachments,
                        pinned,
                      })
                    }
                    title={t.exportMarkdown}
                    aria-label={t.exportMarkdown}
                    className="p-2 rounded-xl text-ink-secondary hover:bg-surface transition-colors"
                  >
                    <Download className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await moveNoteToTrash(note.id);
                      onClose();
                    }}
                    title={t.moveToTrash}
                    aria-label={t.moveToTrash}
                    className="p-2 rounded-xl text-ink-secondary hover:bg-red-500/10 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await restoreNoteFromTrash(note.id);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-hover text-xs font-medium text-ink-primary"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t.restoreNote}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (window.confirm(t.confirmDeleteForever)) {
                        await permanentlyDeleteNote(note.id);
                        onClose();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-xs font-medium text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {t.deleteForever}
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label={t.closeEditor}
                className="ml-1 p-2 rounded-xl text-ink-secondary hover:bg-surface transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Formatting & Media Toolbar */}
          {!note.trashed && editor && (
            <div className="flex flex-wrap items-center gap-1 px-4 sm:px-6 py-2 bg-surface/60 border-b border-hairline">
              <ToolbarBtn
                active={editor.isActive("heading", { level: 1 })}
                onClick={() =>
                  editor.chain().focus().toggleHeading({ level: 1 }).run()
                }
                label="H1"
              >
                <Heading1 className="w-4 h-4" />
              </ToolbarBtn>
              <ToolbarBtn
                active={editor.isActive("heading", { level: 2 })}
                onClick={() =>
                  editor.chain().focus().toggleHeading({ level: 2 }).run()
                }
                label="H2"
              >
                <Heading2 className="w-4 h-4" />
              </ToolbarBtn>
              <ToolbarBtn
                active={editor.isActive("bold")}
                onClick={() => editor.chain().focus().toggleBold().run()}
                label="Bold"
              >
                <Bold className="w-4 h-4" />
              </ToolbarBtn>
              <ToolbarBtn
                active={editor.isActive("italic")}
                onClick={() => editor.chain().focus().toggleItalic().run()}
                label="Italic"
              >
                <Italic className="w-4 h-4" />
              </ToolbarBtn>
              <ToolbarBtn
                active={editor.isActive("underline")}
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                label="Underline"
              >
                <UnderlineIcon className="w-4 h-4" />
              </ToolbarBtn>
              <ToolbarBtn
                active={editor.isActive("strike")}
                onClick={() => editor.chain().focus().toggleStrike().run()}
                label="Strikethrough"
              >
                <Strikethrough className="w-4 h-4" />
              </ToolbarBtn>

              <span className="w-px h-5 bg-hairline mx-1" />

              <ToolbarBtn
                active={editor.isActive("bulletList")}
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                label="Bullet list"
              >
                <List className="w-4 h-4" />
              </ToolbarBtn>
              <ToolbarBtn
                active={editor.isActive("orderedList")}
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                label="Numbered list"
              >
                <ListOrdered className="w-4 h-4" />
              </ToolbarBtn>
              <ToolbarBtn
                active={editor.isActive("taskList")}
                onClick={() => editor.chain().focus().toggleTaskList().run()}
                label="Checklist"
              >
                <CheckSquare className="w-4 h-4" />
              </ToolbarBtn>
              <ToolbarBtn
                active={editor.isActive("blockquote")}
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
                label="Quote"
              >
                <Quote className="w-4 h-4" />
              </ToolbarBtn>
              <ToolbarBtn
                active={editor.isActive("codeBlock")}
                onClick={() => editor.chain().focus().toggleCodeBlock().run()}
                label="Code"
              >
                <Code className="w-4 h-4" />
              </ToolbarBtn>

              <span className="w-px h-5 bg-hairline mx-1" />

              {/* Multimedia Upload & Camera Controls */}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  void handleMediaFiles(files, false);
                  e.target.value = "";
                }}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  void handleMediaFiles(files, false);
                  e.target.value = "";
                }}
              />

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink-primary hover:bg-elevated transition-colors"
              >
                <ImagePlus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">{t.uploadImage}</span>
              </button>

              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                title={t.videoLimitHint}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink-primary hover:bg-elevated transition-colors"
              >
                <Film className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span className="hidden sm:inline">{t.uploadVideo}</span>
              </button>

              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-ink-secondary hover:text-ink-primary hover:bg-elevated transition-colors"
              >
                <Camera className="w-4 h-4 text-accent" />
                <span className="hidden sm:inline">{t.openCamera}</span>
              </button>
            </div>
          )}

          {/* Scrollable Body: Title + Multi-Category Selector + WYSIWYG Content + Media Gallery */}
          <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-5 space-y-5">
            {/* Note Title */}
            <input
              type="text"
              value={title}
              readOnly={note.trashed}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder={t.editorTitlePlaceholder}
              className="w-full bg-transparent font-display text-2xl sm:text-[28px] font-bold tracking-tight text-ink-primary placeholder:text-ink-muted/60 focus:outline-none"
            />

            {/* Multi-Category Selector Row */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {activeCategories.map((cat) => (
                  <CategoryBadge
                    key={cat.id}
                    category={cat}
                    onClick={
                      note.trashed
                        ? undefined
                        : () => handleToggleCategory(cat.id)
                    }
                  />
                ))}

                {!note.trashed && (
                  <button
                    type="button"
                    onClick={() => setCatPickerOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-hairline-strong text-xs font-medium text-ink-secondary hover:text-ink-primary hover:bg-surface transition-colors"
                  >
                    <Tag className="w-3 h-3" />
                    {t.selectCategories}
                  </button>
                )}
              </div>

              {catPickerOpen && !note.trashed && (
                <div className="p-3 rounded-xl bg-surface border border-hairline flex flex-wrap items-center gap-2">
                  {categories.map((cat) => {
                    const isSelected = selectedCatIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleToggleCategory(cat.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all ${
                          isSelected
                            ? "bg-accent text-white border-accent shadow-sm"
                            : "bg-elevated text-ink-secondary border-hairline hover:text-ink-primary"
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                        <span>{cat.name}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={onOpenCategoryManager}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-accent-ink hover:bg-accent-soft transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t.manageCategories}
                  </button>
                </div>
              )}
            </div>

            {/* Processing Indicator */}
            {processingMedia && (
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-accent-soft text-accent-ink text-xs font-medium">
                <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
                {t.processingMedia}
              </div>
            )}

            {/* Attached Media Strip (Images & Short Videos) */}
            {attachments.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    {t.attachmentsHeading} ({attachments.length})
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    {t.videoLimitHint}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="group relative rounded-xl overflow-hidden border border-hairline bg-surface/50"
                    >
                      {att.type === "video" ? (
                        <VaultMediaView
                          repoPath={att.repoPath}
                          type="video"
                          controls
                          className="w-full aspect-video object-cover bg-black"
                        />
                      ) : (
                        <div
                          onClick={() => setLightboxImage(att)}
                          className="cursor-zoom-in overflow-hidden"
                        >
                          <VaultMediaView
                            repoPath={att.repoPath}
                            type="image"
                            alt={att.fileName}
                            className="w-full h-44 object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-elevated/95 border-t border-hairline text-xs">
                        <div className="truncate text-ink-secondary">
                          <span className="font-medium text-ink-primary">
                            {att.type === "video" ? "Video" : "WebP"}
                          </span>
                          {att.sizeBytes > 0 && (
                            <span className="ml-1.5 text-ink-muted">
                              · {formatBytes(att.sizeBytes)}
                            </span>
                          )}
                          {att.durationSec ? (
                            <span className="ml-1.5 text-ink-muted">
                              · {att.durationSec}s
                            </span>
                          ) : null}
                        </div>

                        {!note.trashed && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {att.type === "image" && (
                              <button
                                type="button"
                                onClick={() => void handleInsertAttachmentInline(att)}
                                className="px-2 py-0.5 rounded-md bg-surface hover:bg-surface-hover text-[11px] font-medium text-ink-secondary hover:text-ink-primary"
                              >
                                {t.insertIntoEditor}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleRemoveAttachment(att)}
                              aria-label={t.removeAttachment}
                              className="p-1 rounded-md text-ink-muted hover:text-red-600 hover:bg-red-500/10"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tiptap Rich WYSIWYG Body */}
            <div className="pt-1 pb-6">
              <EditorContent editor={editor} />
            </div>
          </div>

          {/* Subtle Footer Status */}
          <div className="flex items-center justify-between px-5 sm:px-8 py-2.5 border-t border-hairline text-[11px] text-ink-muted bg-surface/40 rounded-b-2xl">
            <span>{t.savedLocally}</span>
            <span className="font-mono truncate max-w-[240px]">{note.repoPath}</span>
          </div>
        </div>
      </div>

      {/* Camera Photo / Short Video Modal */}
      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCaptureFile={(file) => handleMediaFiles([file], false)}
      />

      {/* Fullscreen Image Lightbox */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4 cursor-zoom-out"
        >
          <VaultMediaView
            repoPath={lightboxImage.repoPath}
            type="image"
            alt={lightboxImage.fileName}
            className="max-w-full max-h-[90vh] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  );
}

function ToolbarBtn({
  active,
  onClick,
  label,
  children,
}: {
  active?: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`p-1.5 rounded-lg transition-colors ${
        active
          ? "bg-accent text-white shadow-sm"
          : "text-ink-secondary hover:text-ink-primary hover:bg-elevated"
      }`}
    >
      {children}
    </button>
  );
}
