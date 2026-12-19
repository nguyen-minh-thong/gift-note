"use client";

import React, { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Category, CategoryColorKey, CategoryIconKey } from "@/types";
import {
  CATEGORY_COLORS,
  CATEGORY_ICON_KEYS,
} from "@/lib/categories/defaults";
import {
  createCategory,
  deleteCategory,
  updateCategory,
} from "@/lib/db/operations";
import { useApp } from "@/components/providers/AppContext";
import { CategoryBadge, CategoryIcon } from "@/components/ui/CategoryIcon";

interface CategoryManagerModalProps {
  open: boolean;
  categories: Category[];
  onClose: () => void;
}

const COLOR_KEYS = Object.keys(CATEGORY_COLORS) as CategoryColorKey[];

export function CategoryManagerModal({
  open,
  categories,
  onClose,
}: CategoryManagerModalProps) {
  const { t, lang } = useApp();

  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<CategoryColorKey>("terracotta");
  const [newIcon, setNewIcon] = useState<CategoryIconKey>("sparkles");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState<CategoryColorKey>("sky");
  const [editIcon, setEditIcon] = useState<CategoryIconKey>("folder");

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await createCategory({
      name: newName.trim(),
      color: newColor,
      icon: newIcon,
    });
    setNewName("");
  };

  const startEdit = (cat: Category) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditColor(cat.color);
    setEditIcon(cat.icon);
  };

  const saveEdit = async () => {
    if (!editingId || !editName.trim()) return;
    await updateCategory(editingId, {
      name: editName.trim(),
      color: editColor,
      icon: editIcon,
    });
    setEditingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t.categoryModalTitle}
    >
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl bg-elevated border border-hairline shadow-modal overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-hairline">
          <div>
            <h2 className="font-display font-bold text-lg text-ink-primary">
              {t.categoryModalTitle}
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              {t.categoryModalDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeEditor}
            className="p-2 rounded-xl text-ink-secondary hover:bg-surface transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Create New Category Form */}
          <form
            onSubmit={handleCreate}
            className="p-4 rounded-xl bg-surface/70 border border-hairline space-y-3.5"
          >
            <div className="flex gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t.categoryNamePlaceholder}
                className="flex-1 px-3.5 py-2 rounded-xl bg-elevated border border-hairline text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
              <button
                type="submit"
                disabled={!newName.trim()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {t.categoryAddBtn}
              </button>
            </div>

            {/* Color Picker */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                {t.categoryColorLabel}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {COLOR_KEYS.map((ck) => {
                  const pal = CATEGORY_COLORS[ck];
                  const selected = newColor === ck;
                  return (
                    <button
                      key={ck}
                      type="button"
                      onClick={() => setNewColor(ck)}
                      title={lang === "vi" ? pal.labelVi : pal.labelEn}
                      aria-label={lang === "vi" ? pal.labelVi : pal.labelEn}
                      className={`w-6 h-6 rounded-full ${pal.dot} flex items-center justify-center transition-transform ${
                        selected
                          ? "scale-110 ring-2 ring-offset-2 ring-offset-elevated ring-ink-primary"
                          : "opacity-80 hover:opacity-100"
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Icon Picker */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                {t.categoryIconLabel}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {CATEGORY_ICON_KEYS.map((ik) => (
                  <button
                    key={ik}
                    type="button"
                    onClick={() => setNewIcon(ik)}
                    aria-label={ik}
                    className={`p-2 rounded-lg border transition-colors ${
                      newIcon === ik
                        ? "bg-accent text-white border-accent"
                        : "bg-elevated text-ink-secondary border-hairline hover:text-ink-primary"
                    }`}
                  >
                    <CategoryIcon icon={ik} className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            </div>
          </form>

          {/* Existing Categories List */}
          <div className="space-y-2">
            {categories.map((cat) => {
              const isEditing = editingId === cat.id;

              if (isEditing) {
                return (
                  <div
                    key={cat.id}
                    className="p-3.5 rounded-xl bg-surface border border-accent/40 space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="flex-1 px-3 py-1.5 rounded-lg bg-elevated border border-hairline text-sm text-ink-primary focus:outline-none focus:border-accent"
                      />
                      <button
                        type="button"
                        onClick={() => void saveEdit()}
                        className="px-3 py-1.5 rounded-lg bg-accent text-white text-xs font-medium"
                      >
                        {t.categorySaveBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="p-1.5 rounded-lg text-ink-secondary hover:bg-elevated"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {COLOR_KEYS.map((ck) => (
                        <button
                          key={ck}
                          type="button"
                          onClick={() => setEditColor(ck)}
                          className={`w-5 h-5 rounded-full ${CATEGORY_COLORS[ck].dot} flex items-center justify-center ${
                            editColor === ck
                              ? "ring-2 ring-offset-1 ring-ink-primary"
                              : "opacity-75"
                          }`}
                        >
                          {editColor === ck && (
                            <Check className="w-3 h-3 text-white" />
                          )}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {CATEGORY_ICON_KEYS.map((ik) => (
                        <button
                          key={ik}
                          type="button"
                          onClick={() => setEditIcon(ik)}
                          className={`p-1.5 rounded-lg border ${
                            editIcon === ik
                              ? "bg-accent text-white border-accent"
                              : "bg-elevated text-ink-secondary border-hairline"
                          }`}
                        >
                          <CategoryIcon icon={ik} className="w-3.5 h-3.5" />
                        </button>
                      ))}
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-elevated border border-hairline hover:border-hairline-strong transition-colors"
                >
                  <CategoryBadge category={cat} />

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(cat)}
                      aria-label="Edit category"
                      className="p-1.5 rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-surface transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (window.confirm(t.categoryDeleteConfirm)) {
                          await deleteCategory(cat.id);
                        }
                      }}
                      aria-label="Delete category"
                      className="p-1.5 rounded-lg text-ink-secondary hover:text-red-600 hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
