"use client";

import React from "react";
import { Film, ImageIcon, Pin, RotateCcw, Trash2 } from "lucide-react";
import { Category, Note, ViewLayout } from "@/types";
import { useApp } from "@/components/providers/AppContext";
import {
  moveNoteToTrash,
  permanentlyDeleteNote,
  restoreNoteFromTrash,
  togglePinNote,
} from "@/lib/db/operations";
import { CategoryBadge } from "@/components/ui/CategoryIcon";
import { VaultMediaView } from "@/components/media/VaultMediaView";

interface NoteCardProps {
  note: Note;
  categoriesMap: Map<string, Category>;
  viewLayout: ViewLayout;
  onOpen: (note: Note) => void;
  onFilterCategory: (catId: string) => void;
}

export function NoteCard({
  note,
  categoriesMap,
  viewLayout,
  onOpen,
  onFilterCategory,
}: NoteCardProps) {
  const { t, lang } = useApp();

  const noteCategories = note.categoryIds
    .map((id) => categoriesMap.get(id))
    .filter((c): c is Category => Boolean(c));

  const coverAttachment = note.attachments[0] || null;
  const imageCount = note.attachments.filter((a) => a.type === "image").length;
  const videoCount = note.attachments.filter((a) => a.type === "video").length;

  const formattedDate = new Intl.DateTimeFormat(
    lang === "vi" ? "vi-VN" : "en-US",
    {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }
  ).format(new Date(note.updatedAt));

  if (viewLayout === "list") {
    return (
      <article
        onClick={() => onOpen(note)}
        className="group flex items-center gap-4 p-4 rounded-2xl bg-elevated border border-hairline hover:border-hairline-strong shadow-card hover:shadow-card-hover transition-all duration-200 ease-craft cursor-pointer"
      >
        {coverAttachment && (
          <div className="relative w-20 h-20 rounded-xl overflow-hidden shrink-0 bg-surface border border-hairline">
            <VaultMediaView
              repoPath={coverAttachment.repoPath}
              type={coverAttachment.type}
              controls={false}
              muted
              autoPlayOnHover
              alt={note.title || t.untitledNote}
              className="w-full h-full object-cover"
            />
            {coverAttachment.type === "video" && (
              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-mono inline-flex items-center gap-1">
                <Film className="w-2.5 h-2.5" />
                {coverAttachment.durationSec ? `${coverAttachment.durationSec}s` : "Video"}
              </span>
            )}
          </div>
        )}

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center gap-2">
            {note.pinned && !note.trashed && (
              <Pin className="w-3.5 h-3.5 text-accent fill-current shrink-0" />
            )}
            <h3 className="font-display font-semibold text-base text-ink-primary truncate">
              {note.title.trim() || t.untitledNote}
            </h3>
            {note.syncStatus === "dirty" && (
              <span
                title={t.draftBadge}
                className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
              />
            )}
          </div>

          {note.plainText && (
            <p className="text-sm text-ink-secondary line-clamp-1">
              {note.plainText}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {noteCategories.map((cat) => (
              <CategoryBadge
                key={cat.id}
                category={cat}
                size="xs"
                onClick={(e) => {
                  e.stopPropagation();
                  onFilterCategory(cat.id);
                }}
              />
            ))}
            <span className="text-[11px] text-ink-muted ml-auto">
              {formattedDate}
            </span>
          </div>
        </div>

        <CardQuickActions note={note} />
      </article>
    );
  }

  // Masonry / Card Grid View
  return (
    <article
      onClick={() => onOpen(note)}
      className="break-inside-avoid mb-5 group relative flex flex-col rounded-2xl bg-elevated border border-hairline hover:border-hairline-strong shadow-card hover:shadow-card-hover transition-all duration-200 ease-craft cursor-pointer overflow-hidden"
    >
      {/* Cover Image or Short Video Preview */}
      {coverAttachment && (
        <div className="relative w-full overflow-hidden bg-surface border-b border-hairline">
          <VaultMediaView
            repoPath={coverAttachment.repoPath}
            type={coverAttachment.type}
            controls={false}
            muted
            autoPlayOnHover
            alt={note.title || t.untitledNote}
            className="w-full max-h-56 object-cover transition-transform duration-300 ease-craft group-hover:scale-[1.02]"
          />

          {/* Media Count Badges */}
          <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5">
            {videoCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-sm text-white text-[11px] font-medium">
                <Film className="w-3 h-3" />
                {videoCount > 1
                  ? videoCount
                  : coverAttachment.durationSec
                  ? `${coverAttachment.durationSec}s`
                  : "Video"}
              </span>
            )}
            {imageCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-sm text-white text-[11px] font-medium">
                <ImageIcon className="w-3 h-3" />
                {imageCount}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="p-4 sm:p-5 space-y-3">
        {/* Title & Pin/Draft status */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display font-semibold text-[17px] leading-snug tracking-[-0.015em] text-ink-primary line-clamp-2">
            {note.title.trim() || (
              <span className="text-ink-muted font-normal">{t.untitledNote}</span>
            )}
          </h3>

          <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
            {note.syncStatus === "dirty" && (
              <span
                title={t.draftBadge}
                className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300"
              >
                {t.draftBadge}
              </span>
            )}
            {note.pinned && !note.trashed && (
              <Pin className="w-3.5 h-3.5 text-accent fill-current" />
            )}
          </div>
        </div>

        {/* Body Excerpt */}
        {note.plainText && (
          <p className="text-sm leading-relaxed text-ink-secondary line-clamp-4">
            {note.plainText}
          </p>
        )}

        {/* Categories */}
        {noteCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {noteCategories.map((cat) => (
              <CategoryBadge
                key={cat.id}
                category={cat}
                size="xs"
                onClick={(e) => {
                  e.stopPropagation();
                  onFilterCategory(cat.id);
                }}
              />
            ))}
          </div>
        )}

        {/* Footer Metadata + Hover Quick Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-hairline/70 text-[11px] text-ink-muted">
          <span>{formattedDate}</span>
          <CardQuickActions note={note} />
        </div>
      </div>
    </article>
  );
}

function CardQuickActions({ note }: { note: Note }) {
  const { t } = useApp();

  if (note.trashed) {
    return (
      <div
        className="flex items-center gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          title={t.restoreNote}
          aria-label={t.restoreNote}
          onClick={() => void restoreNoteFromTrash(note.id)}
          className="p-1.5 rounded-lg text-ink-secondary hover:text-emerald-600 hover:bg-emerald-500/10 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title={t.deleteForever}
          aria-label={t.deleteForever}
          onClick={() => {
            if (window.confirm(t.confirmDeleteForever)) {
              void permanentlyDeleteNote(note.id);
            }
          }}
          className="p-1.5 rounded-lg text-ink-secondary hover:text-red-600 hover:bg-red-500/10 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      className="flex items-center gap-1 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        title={note.pinned ? t.unpinNote : t.pinNote}
        aria-label={note.pinned ? t.unpinNote : t.pinNote}
        onClick={() => void togglePinNote(note.id)}
        className={`p-1.5 rounded-lg transition-colors ${
          note.pinned
            ? "text-accent bg-accent-soft"
            : "text-ink-secondary hover:text-ink-primary hover:bg-surface"
        }`}
      >
        <Pin className={`w-3.5 h-3.5 ${note.pinned ? "fill-current" : ""}`} />
      </button>
      <button
        type="button"
        title={t.moveToTrash}
        aria-label={t.moveToTrash}
        onClick={() => void moveNoteToTrash(note.id)}
        className="p-1.5 rounded-lg text-ink-secondary hover:text-red-600 hover:bg-red-500/10 transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
