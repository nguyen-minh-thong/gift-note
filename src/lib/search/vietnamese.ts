import { ActiveSection, Category, MediaFilter, Note, SortOption } from "@/types";

/**
 * Strips Vietnamese diacritics (including đ/Đ) and normalizes whitespace/case
 * so searching "cong viec" matches "Công việc" and "y tuong" matches "Ý tưởng".
 */
export function normalizeSearchText(input: string): string {
  if (!input) return "";
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function slugifyFileName(input: string, maxLen = 42): string {
  const normalized = normalizeSearchText(input)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!normalized) return "note";
  return normalized.slice(0, maxLen).replace(/-+$/g, "") || "note";
}

export interface FilterNotesParams {
  notes: Note[];
  categories: Category[];
  section: ActiveSection;
  selectedCategoryIds: string[];
  mediaFilter: MediaFilter;
  searchQuery: string;
  sortBy: SortOption;
}

export function filterAndSortNotes({
  notes,
  categories,
  section,
  selectedCategoryIds,
  mediaFilter,
  searchQuery,
  sortBy,
}: FilterNotesParams): Note[] {
  const categoryNameMap = new Map<string, string>();
  for (const cat of categories) {
    categoryNameMap.set(cat.id, normalizeSearchText(cat.name));
  }

  const normalizedQuery = normalizeSearchText(searchQuery);
  const queryTokens = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];

  const filtered = notes.filter((note) => {
    // 1. Section lifecycle filter
    if (section === "trash") {
      if (!note.trashed) return false;
    } else {
      if (note.trashed) return false;
      if (section === "pinned" && !note.pinned) return false;
    }

    // 2. Multi-category filter (matches notes that have ALL selected categories when multiple are clicked, or any?
    // Wait: let's support intersection when filtering down multiple categories so clicking Work + To-do narrows down cleanly!)
    if (selectedCategoryIds.length > 0) {
      const hasAllSelected = selectedCategoryIds.every((catId) =>
        note.categoryIds.includes(catId)
      );
      if (!hasAllSelected) return false;
    }

    // 3. Media / Uncategorized quick filter
    if (mediaFilter === "has_image") {
      if (!note.attachments.some((a) => a.type === "image")) return false;
    } else if (mediaFilter === "has_video") {
      if (!note.attachments.some((a) => a.type === "video")) return false;
    } else if (mediaFilter === "uncategorized") {
      const validCats = note.categoryIds.filter((id) => categoryNameMap.has(id));
      if (validCats.length > 0) return false;
    }

    // 4. Full-text Vietnamese diacritic-insensitive search across Title + Body + Category Names
    if (queryTokens.length > 0) {
      const catNamesText = note.categoryIds
        .map((id) => categoryNameMap.get(id) || "")
        .join(" ");
      const searchable = `${normalizeSearchText(note.title)} ${normalizeSearchText(
        note.plainText
      )} ${catNamesText}`;

      for (const token of queryTokens) {
        if (!searchable.includes(token)) {
          return false;
        }
      }
    }

    return true;
  });

  // 5. Sort: Pinned notes always float to top (except inside Trash where trashedAt/updatedAt applies)
  return filtered.sort((a, b) => {
    if (section !== "trash" && a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }

    switch (sortBy) {
      case "updated_desc":
        return b.updatedAt.localeCompare(a.updatedAt);
      case "created_desc":
        return b.createdAt.localeCompare(a.createdAt);
      case "created_asc":
        return a.createdAt.localeCompare(b.createdAt);
      case "title_asc":
        return (a.title || "").localeCompare(b.title || "", "vi", { sensitivity: "base" });
      case "title_desc":
        return (b.title || "").localeCompare(a.title || "", "vi", { sensitivity: "base" });
      default:
        return b.updatedAt.localeCompare(a.updatedAt);
    }
  });
}
