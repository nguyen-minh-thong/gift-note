"use client";

import React from "react";
import {
  BookMarked,
  Download,
  ExternalLink,
  FileText,
  Lock,
  LogOut,
  Pin,
  Plus,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import { ActiveSection, Category, Note } from "@/types";
import { useApp } from "@/components/providers/AppContext";
import { CATEGORY_COLORS } from "@/lib/categories/defaults";
import { CategoryIcon } from "@/components/ui/CategoryIcon";

interface SidebarProps {
  notes: Note[];
  categories: Category[];
  activeSection: ActiveSection;
  onSelectSection: (sec: ActiveSection) => void;
  selectedCategoryIds: string[];
  onToggleCategoryFilter: (catId: string) => void;
  onClearCategoryFilter: () => void;
  onNewNote: () => void;
  onOpenCategoryManager: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

export function Sidebar({
  notes,
  categories,
  activeSection,
  onSelectSection,
  selectedCategoryIds,
  onToggleCategoryFilter,
  onClearCategoryFilter,
  onNewNote,
  onOpenCategoryManager,
  mobileOpen,
  onCloseMobile,
  canInstallPwa,
  onInstallPwa,
}: SidebarProps) {
  const { t, session, vaultConfig, logout } = useApp();

  const activeNotes = notes.filter((n) => !n.trashed);
  const pinnedCount = activeNotes.filter((n) => n.pinned).length;
  const trashCount = notes.filter((n) => n.trashed).length;

  const countByCategory = new Map<string, number>();
  for (const note of activeNotes) {
    for (const cid of note.categoryIds) {
      countByCategory.set(cid, (countByCategory.get(cid) || 0) + 1);
    }
  }

  const sidebarContent = (
    <aside className="w-72 h-full flex flex-col bg-elevated border-r border-hairline select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 pt-5 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center text-white shadow-sm">
            <BookMarked className="w-5 h-5" />
          </div>
          <div>
            <span className="font-display font-bold text-lg tracking-tight text-ink-primary block leading-none">
              {t.appName}
            </span>
            <span className="text-[11px] text-ink-muted inline-flex items-center gap-1 mt-1">
              <Lock className="w-2.5 h-2.5" />
              GitHub Vault
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label={t.closeEditor}
          className="lg:hidden p-2 rounded-xl text-ink-secondary hover:bg-surface"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary CTA (Fitts's Law: >= 44px height) */}
      <div className="px-4 pb-4">
        <button
          type="button"
          onClick={() => {
            onNewNote();
            onCloseMobile();
          }}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-all duration-200 ease-craft active:scale-[0.99]"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          {t.newNote}
        </button>
      </div>

      {/* Main Navigation & Categories */}
      <div className="flex-1 overflow-y-auto px-3 space-y-6 pb-4">
        <nav className="space-y-1">
          <NavRow
            active={activeSection === "all"}
            onClick={() => {
              onSelectSection("all");
              onCloseMobile();
            }}
            icon={<FileText className="w-4 h-4" />}
            label={t.sectionAll}
            count={activeNotes.length}
          />
          <NavRow
            active={activeSection === "pinned"}
            onClick={() => {
              onSelectSection("pinned");
              onCloseMobile();
            }}
            icon={<Pin className="w-4 h-4" />}
            label={t.sectionPinned}
            count={pinnedCount}
          />
          <NavRow
            active={activeSection === "trash"}
            onClick={() => {
              onSelectSection("trash");
              onCloseMobile();
            }}
            icon={<Trash2 className="w-4 h-4" />}
            label={t.sectionTrash}
            count={trashCount}
          />
        </nav>

        {/* Categories Filter List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
              {t.categoriesHeading}
            </span>
            <div className="flex items-center gap-1">
              {selectedCategoryIds.length > 0 && (
                <button
                  type="button"
                  onClick={onClearCategoryFilter}
                  className="text-[11px] font-medium text-accent-ink hover:underline px-1"
                >
                  {t.clearCategoryFilter}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenCategoryManager}
                title={t.manageCategories}
                aria-label={t.manageCategories}
                className="p-1 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-surface transition-colors"
              >
                <Settings2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-0.5">
            {categories.map((cat) => {
              const selected = selectedCategoryIds.includes(cat.id);
              const palette =
                CATEGORY_COLORS[cat.color] || CATEGORY_COLORS.slate;
              const count = countByCategory.get(cat.id) || 0;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    if (activeSection === "trash") {
                      onSelectSection("all");
                    }
                    onToggleCategoryFilter(cat.id);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-sm transition-all ${
                    selected
                      ? `${palette.pillBg} ${palette.pillText} font-semibold border ${palette.pillBorder}`
                      : "text-ink-secondary hover:text-ink-primary hover:bg-surface border border-transparent"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${palette.dot}`}
                    />
                    <CategoryIcon
                      icon={cat.icon}
                      className="w-3.5 h-3.5 shrink-0 opacity-85"
                    />
                    <span className="truncate">{cat.name}</span>
                  </span>
                  <span className="text-xs opacity-70 font-mono">{count}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={onOpenCategoryManager}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-ink-muted hover:text-ink-primary hover:bg-surface transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.addCategory}
            </button>
          </div>
        </div>
      </div>

      {/* Connected GitHub Account & Private Vault Footer */}
      <div className="p-3.5 border-t border-hairline space-y-2.5 bg-surface/40">
        {canInstallPwa && (
          <button
            type="button"
            onClick={onInstallPwa}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-accent-soft text-accent-ink text-xs font-semibold hover:brightness-95 transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            {t.installPwa}
          </button>
        )}

        {session?.user && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={session.user.avatarUrl}
                alt={session.user.login}
                className="w-8 h-8 rounded-full border border-hairline shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink-primary truncate">
                  {session.user.name || session.user.login}
                </p>
                {vaultConfig && (
                  <a
                    href={`https://github.com/${vaultConfig.owner}/${vaultConfig.repo}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-accent-ink truncate max-w-[150px]"
                  >
                    <span className="truncate">{vaultConfig.repo}</span>
                    <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                  </a>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void logout()}
              title={t.logout}
              aria-label={t.logout}
              className="p-2 rounded-xl text-ink-muted hover:text-red-600 hover:bg-red-500/10 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Permanent Sidebar */}
      <div className="hidden lg:block shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}

function NavRow({
  active,
  onClick,
  icon,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-all ${
        active
          ? "bg-surface text-ink-primary font-semibold"
          : "text-ink-secondary hover:text-ink-primary hover:bg-surface/60"
      }`}
    >
      <span className="flex items-center gap-2.5">
        <span className={active ? "text-accent" : "text-ink-muted"}>{icon}</span>
        <span>{label}</span>
      </span>
      <span className="text-xs font-mono text-ink-muted">{count}</span>
    </button>
  );
}
