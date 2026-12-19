"use client";

import React, { useEffect, useRef } from "react";
import {
  ArrowDownToLine,
  CheckCircle2,
  CloudUpload,
  Film,
  ImageIcon,
  LayoutGrid,
  List,
  Menu,
  Moon,
  Search,
  SlidersHorizontal,
  Sun,
  Tag,
  X,
} from "lucide-react";
import { MediaFilter, SortOption, ViewLayout } from "@/types";
import { useApp } from "@/components/providers/AppContext";

interface TopbarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  mediaFilter: MediaFilter;
  onMediaFilterChange: (mf: MediaFilter) => void;
  sortBy: SortOption;
  onSortChange: (s: SortOption) => void;
  viewLayout: ViewLayout;
  onViewLayoutChange: (v: ViewLayout) => void;
  pendingCount: number;
  pushing: boolean;
  pushStage: string | null;
  pulling: boolean;
  onPush: () => void;
  onPull: () => void;
  onOpenMobileMenu: () => void;
}

export function Topbar({
  searchQuery,
  onSearchChange,
  mediaFilter,
  onMediaFilterChange,
  sortBy,
  onSortChange,
  viewLayout,
  onViewLayoutChange,
  pendingCount,
  pushing,
  pushStage,
  pulling,
  onPush,
  onPull,
  onOpenMobileMenu,
}: TopbarProps) {
  const { t, lang, setLang, theme, toggleTheme } = useApp();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Keyboard shortcut Ctrl+K / Cmd+K to focus search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <header className="sticky top-0 z-30 bg-canvas/95 backdrop-blur-md border-b border-hairline px-4 sm:px-7 py-3.5 space-y-3">
      {/* Upper Row: Mobile Menu + Search Input + Sync (Pull / Push) + Lang/Theme */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open menu"
            className="lg:hidden p-2.5 rounded-xl bg-elevated border border-hairline text-ink-secondary hover:text-ink-primary"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Search Bar */}
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-xl bg-elevated border border-hairline text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-ink-muted hover:text-ink-primary"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right Controls: Pull, Explicit Manual Push, Language, Theme */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pulling || pushing}
            onClick={onPull}
            title={t.pullFromGitHub}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-elevated hover:bg-surface border border-hairline text-xs font-medium text-ink-secondary hover:text-ink-primary inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <ArrowDownToLine
              className={`w-3.5 h-3.5 ${pulling ? "animate-bounce" : ""}`}
            />
            <span className="hidden sm:inline">
              {pulling ? t.pulling : t.pullFromGitHub}
            </span>
          </button>

          <button
            type="button"
            disabled={pushing || pulling}
            onClick={onPush}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all shadow-sm disabled:opacity-60 ${
              pendingCount > 0
                ? "bg-accent hover:bg-accent-hover text-white"
                : "bg-elevated hover:bg-surface text-ink-secondary border border-hairline"
            }`}
          >
            {pendingCount > 0 ? (
              <CloudUpload
                className={`w-4 h-4 ${pushing ? "animate-pulse" : ""}`}
              />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            )}
            <span>
              {pushing
                ? pushStage || t.pushing
                : pendingCount > 0
                ? t.pushToGitHub
                : t.allSynced}
            </span>
            {pendingCount > 0 && !pushing && (
              <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-white font-mono text-[11px] leading-none">
                {pendingCount}
              </span>
            )}
          </button>

          {/* Bilingual VI / EN Switch */}
          <button
            type="button"
            onClick={() => setLang(lang === "vi" ? "en" : "vi")}
            aria-label="Toggle language"
            className="min-h-[40px] px-2.5 py-2 rounded-xl bg-elevated hover:bg-surface border border-hairline text-xs font-mono font-semibold text-ink-secondary hover:text-ink-primary transition-colors"
          >
            {lang.toUpperCase()}
          </button>

          {/* Dark / Light Mode Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="min-h-[40px] p-2.5 rounded-xl bg-elevated hover:bg-surface border border-hairline text-ink-secondary hover:text-ink-primary transition-colors"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Lower Row: Quick Media Filters + Sort Dropdown + Grid/List Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <FilterChip
            active={mediaFilter === "all"}
            onClick={() => onMediaFilterChange("all")}
            label={t.filterAllMedia}
          />
          <FilterChip
            active={mediaFilter === "has_image"}
            onClick={() => onMediaFilterChange("has_image")}
            icon={<ImageIcon className="w-3 h-3" />}
            label={t.filterHasImage}
          />
          <FilterChip
            active={mediaFilter === "has_video"}
            onClick={() => onMediaFilterChange("has_video")}
            icon={<Film className="w-3 h-3" />}
            label={t.filterHasVideo}
          />
          <FilterChip
            active={mediaFilter === "uncategorized"}
            onClick={() => onMediaFilterChange("uncategorized")}
            icon={<Tag className="w-3 h-3" />}
            label={t.filterUncategorized}
          />
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-elevated border border-hairline text-xs text-ink-secondary">
            <SlidersHorizontal className="w-3.5 h-3.5 text-ink-muted shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              aria-label={t.sortLabel}
              className="bg-transparent text-ink-primary font-medium focus:outline-none cursor-pointer"
            >
              <option value="updated_desc">{t.sortUpdatedDesc}</option>
              <option value="created_desc">{t.sortCreatedDesc}</option>
              <option value="created_asc">{t.sortCreatedAsc}</option>
              <option value="title_asc">{t.sortTitleAsc}</option>
              <option value="title_desc">{t.sortTitleDesc}</option>
            </select>
          </div>

          <div className="inline-flex rounded-xl bg-elevated p-0.5 border border-hairline">
            <button
              type="button"
              onClick={() => onViewLayoutChange("grid")}
              title={t.viewGrid}
              aria-label={t.viewGrid}
              className={`p-1.5 rounded-lg transition-colors ${
                viewLayout === "grid"
                  ? "bg-surface text-ink-primary"
                  : "text-ink-muted hover:text-ink-primary"
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onViewLayoutChange("list")}
              title={t.viewList}
              aria-label={t.viewList}
              className={`p-1.5 rounded-lg transition-colors ${
                viewLayout === "list"
                  ? "bg-surface text-ink-primary"
                  : "text-ink-muted hover:text-ink-primary"
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

function FilterChip({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon?: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-all ${
        active
          ? "bg-ink-primary text-canvas border-ink-primary"
          : "bg-elevated text-ink-secondary border-hairline hover:text-ink-primary"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
