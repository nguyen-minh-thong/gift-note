"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FilePlus2, Plus, SearchX, Trash2 } from "lucide-react";
import {
  ActiveSection,
  Category,
  MediaFilter,
  Note,
  SortOption,
  ViewLayout,
} from "@/types";
import { useApp } from "@/components/providers/AppContext";
import { useLiveVaultData } from "@/lib/db/useLiveVault";
import { ensureStarterCategoriesSeeded } from "@/lib/db/dexie";
import { createNewDraftNote, emptyTrashNotes } from "@/lib/db/operations";
import { filterAndSortNotes } from "@/lib/search/vietnamese";
import {
  pullVaultFromGitHub,
  pushVaultChangesToGitHub,
} from "@/lib/github/vaultSync";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { NoteCard } from "@/components/notes/NoteCard";
import { NoteEditorModal } from "@/components/editor/NoteEditorModal";
import { CategoryManagerModal } from "@/components/categories/CategoryManagerModal";
import { CategoryBadge } from "@/components/ui/CategoryIcon";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function VaultWorkspace() {
  const { t, lang, session, showToast } = useApp();
  const { notes, categories, pendingCount, loaded } = useLiveVaultData();

  const [activeSection, setActiveSection] = useState<ActiveSection>("all");
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("updated_desc");
  const [viewLayout, setViewLayout] = useState<ViewLayout>("grid");
  const [searchQuery, setSearchQuery] = useState("");

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [pushing, setPushing] = useState(false);
  const [pushStage, setPushStage] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);

  const [deferredPwaPrompt, setDeferredPwaPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  // Seed starter categories if brand-new vault
  useEffect(() => {
    if (loaded) {
      void ensureStarterCategoriesSeeded(lang);
    }
  }, [loaded, lang]);

  // Capture PWA beforeinstallprompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPwaPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const categoriesMap = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const visibleNotes = useMemo(
    () =>
      filterAndSortNotes({
        notes,
        categories,
        section: activeSection,
        selectedCategoryIds,
        mediaFilter,
        searchQuery,
        sortBy,
      }),
    [
      notes,
      categories,
      activeSection,
      selectedCategoryIds,
      mediaFilter,
      searchQuery,
      sortBy,
    ]
  );

  const activeEditingNote = useMemo(
    () => notes.find((n) => n.id === editingNoteId) || null,
    [notes, editingNoteId]
  );

  const handleToggleCategoryFilter = useCallback((catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId)
        ? prev.filter((id) => id !== catId)
        : [...prev, catId]
    );
  }, []);

  const handleCreateNote = async () => {
    if (activeSection === "trash") {
      setActiveSection("all");
    }
    const draft = await createNewDraftNote(selectedCategoryIds);
    setEditingNoteId(draft.id);
  };

  const handlePush = useCallback(async () => {
    if (!session?.accessToken) return;
    setPushing(true);
    setPushStage(null);
    try {
      const result = await pushVaultChangesToGitHub(
        session.accessToken,
        (stage) => setPushStage(stage)
      );
      if (result.pushed) {
        showToast(t.pushSuccess, "success");
      } else {
        showToast(t.noChangesToPush, "info");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Push to GitHub failed",
        "error"
      );
    } finally {
      setPushing(false);
      setPushStage(null);
    }
  }, [session?.accessToken, showToast, t.noChangesToPush, t.pushSuccess]);

  const handlePull = useCallback(async () => {
    if (!session?.accessToken) return;
    setPulling(true);
    try {
      await pullVaultFromGitHub(session.accessToken);
      showToast(t.pullSuccess, "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Pull from GitHub failed",
        "error"
      );
    } finally {
      setPulling(false);
    }
  }, [session?.accessToken, showToast, t.pullSuccess]);

  const sectionHeading =
    activeSection === "pinned"
      ? t.sectionPinned
      : activeSection === "trash"
      ? t.sectionTrash
      : t.sectionAll;

  return (
    <div className="min-h-screen flex bg-canvas text-ink-primary">
      <Sidebar
        notes={notes}
        categories={categories}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        selectedCategoryIds={selectedCategoryIds}
        onToggleCategoryFilter={handleToggleCategoryFilter}
        onClearCategoryFilter={() => setSelectedCategoryIds([])}
        onNewNote={() => void handleCreateNote()}
        onOpenCategoryManager={() => setCategoryModalOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        canInstallPwa={Boolean(deferredPwaPrompt)}
        onInstallPwa={async () => {
          if (!deferredPwaPrompt) return;
          await deferredPwaPrompt.prompt();
          setDeferredPwaPrompt(null);
        }}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          mediaFilter={mediaFilter}
          onMediaFilterChange={setMediaFilter}
          sortBy={sortBy}
          onSortChange={setSortBy}
          viewLayout={viewLayout}
          onViewLayoutChange={setViewLayout}
          pendingCount={pendingCount}
          pushing={pushing}
          pushStage={pushStage}
          pulling={pulling}
          onPush={() => void handlePush()}
          onPull={() => void handlePull()}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 px-4 sm:px-7 py-6 max-w-7xl w-full mx-auto space-y-5">
          {/* Active Section Heading & Selected Category Filter Chips */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display font-bold text-xl sm:text-2xl tracking-tight text-ink-primary">
                {sectionHeading}
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-surface border border-hairline text-xs font-mono text-ink-muted">
                {visibleNotes.length}
              </span>

              {selectedCategoryIds.map((cid) => {
                const cat = categoriesMap.get(cid);
                if (!cat) return null;
                return (
                  <CategoryBadge
                    key={cid}
                    category={cat}
                    active
                    onClick={() => handleToggleCategoryFilter(cid)}
                  />
                );
              })}
            </div>

            {activeSection === "trash" && visibleNotes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(t.confirmEmptyTrash)) {
                    void emptyTrashNotes();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 text-xs font-semibold transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t.emptyTrashBtn}
              </button>
            )}
          </div>

          {/* Notes Masonry Grid / List or Clean Empty State */}
          {visibleNotes.length === 0 ? (
            <EmptyNotesState
              isTrash={activeSection === "trash"}
              hasFilters={
                Boolean(searchQuery.trim()) ||
                selectedCategoryIds.length > 0 ||
                mediaFilter !== "all"
              }
              onCreateNote={() => void handleCreateNote()}
            />
          ) : viewLayout === "list" ? (
            <div className="space-y-3 max-w-4xl">
              {visibleNotes.map((note: Note) => (
                <NoteCard
                  key={note.id}
                  note={note}
                  categoriesMap={categoriesMap}
                  viewLayout="list"
                  onOpen={(n) => setEditingNoteId(n.id)}
                  onFilterCategory={handleToggleCategoryFilter}
                />
              ))}
            </div>
          ) : (
            <div className="columns-1 sm:columns-2 xl:columns-3 gap-5">
              {visibleNotes.map((note: Note) => (
                <NoteCard
                  key={note.id}
                  note={note}
                  categoriesMap={categoriesMap}
                  viewLayout="grid"
                  onOpen={(n) => setEditingNoteId(n.id)}
                  onFilterCategory={handleToggleCategoryFilter}
                />
              ))}
            </div>
          )}
        </main>

        {/* Mobile Thumb-Friendly Floating New Note Button */}
        <button
          type="button"
          onClick={() => void handleCreateNote()}
          aria-label={t.newNote}
          className="lg:hidden fixed bottom-5 right-5 z-30 w-14 h-14 rounded-2xl bg-accent hover:bg-accent-hover text-white shadow-modal flex items-center justify-center transition-transform active:scale-95"
        >
          <Plus className="w-6 h-6 stroke-[2.5]" />
        </button>
      </div>

      {/* WYSIWYG Note Editor Modal */}
      <NoteEditorModal
        note={activeEditingNote}
        categories={categories}
        onClose={() => setEditingNoteId(null)}
        onOpenCategoryManager={() => setCategoryModalOpen(true)}
        onPushVault={handlePush}
        pushing={pushing}
      />

      {/* Category Manager Modal */}
      <CategoryManagerModal
        open={categoryModalOpen}
        categories={categories}
        onClose={() => setCategoryModalOpen(false)}
      />
    </div>
  );
}

function EmptyNotesState({
  isTrash,
  hasFilters,
  onCreateNote,
}: {
  isTrash: boolean;
  hasFilters: boolean;
  onCreateNote: () => void;
}) {
  const { t } = useApp();

  const title = isTrash
    ? t.emptyTrashTitle
    : hasFilters
    ? t.emptySearchTitle
    : t.emptyNotesTitle;

  const desc = isTrash
    ? t.emptyTrashDesc
    : hasFilters
    ? t.emptySearchDesc
    : t.emptyNotesDesc;

  return (
    <div className="my-12 max-w-md mx-auto text-center p-8 rounded-2xl bg-elevated border border-dashed border-hairline-strong space-y-3">
      <div className="w-12 h-12 rounded-2xl bg-surface border border-hairline mx-auto flex items-center justify-center text-ink-muted">
        {isTrash ? (
          <Trash2 className="w-5 h-5" />
        ) : hasFilters ? (
          <SearchX className="w-5 h-5" />
        ) : (
          <FilePlus2 className="w-5 h-5 text-accent" />
        )}
      </div>
      <h2 className="font-display font-semibold text-base text-ink-primary">
        {title}
      </h2>
      <p className="text-sm text-ink-secondary leading-relaxed">{desc}</p>

      {!isTrash && !hasFilters && (
        <div className="pt-2">
          <button
            type="button"
            onClick={onCreateNote}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            {t.newNote}
          </button>
        </div>
      )}
    </div>
  );
}
