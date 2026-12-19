import { Category, CategoryColorKey, CategoryIconKey, Language } from "@/types";

export const CATEGORY_COLORS: Record<
  CategoryColorKey,
  {
    labelVi: string;
    labelEn: string;
    dot: string;
    pillBg: string;
    pillText: string;
    pillBorder: string;
  }
> = {
  terracotta: {
    labelVi: "Cam đất",
    labelEn: "Terracotta",
    dot: "bg-[#d9613b]",
    pillBg: "bg-[#fff1ec] dark:bg-[#3a1f18]",
    pillText: "text-[#8e3317] dark:text-[#ffb8a1]",
    pillBorder: "border-[#f3cdc0] dark:border-[#663528]",
  },
  amber: {
    labelVi: "Vàng hổ phách",
    labelEn: "Amber",
    dot: "bg-[#d9911a]",
    pillBg: "bg-[#fef6e4] dark:bg-[#382910]",
    pillText: "text-[#7c4d05] dark:text-[#ffd485]",
    pillBorder: "border-[#f4deb0] dark:border-[#61461b]",
  },
  emerald: {
    labelVi: "Xanh ngọc",
    labelEn: "Emerald",
    dot: "bg-[#1e9e6b]",
    pillBg: "bg-[#eafaf3] dark:bg-[#113326]",
    pillText: "text-[#0f5c3d] dark:text-[#8ce6be]",
    pillBorder: "border-[#bcead5] dark:border-[#1f5741]",
  },
  sky: {
    labelVi: "Xanh dương",
    labelEn: "Sky",
    dot: "bg-[#1e88c8]",
    pillBg: "bg-[#ebf6fe] dark:bg-[#122c3d]",
    pillText: "text-[#104e78] dark:text-[#99d5ff]",
    pillBorder: "border-[#bee0f8] dark:border-[#214d6b]",
  },
  indigo: {
    labelVi: "Chàm tím",
    labelEn: "Indigo",
    dot: "bg-[#5c5ce0]",
    pillBg: "bg-[#eff0fe] dark:bg-[#1e1f42]",
    pillText: "text-[#31318a] dark:text-[#b8baff]",
    pillBorder: "border-[#cbcffe] dark:border-[#373975]",
  },
  rose: {
    labelVi: "Hồng san hô",
    labelEn: "Rose",
    dot: "bg-[#d94873]",
    pillBg: "bg-[#fdf0f4] dark:bg-[#3b1824]",
    pillText: "text-[#8c2042] dark:text-[#ffadc5]",
    pillBorder: "border-[#f6c6d5] dark:border-[#662a3e]",
  },
  violet: {
    labelVi: "Tím oải hương",
    labelEn: "Violet",
    dot: "bg-[#8c52d9]",
    pillBg: "bg-[#f5effe] dark:bg-[#2a1b3d]",
    pillText: "text-[#54268f] dark:text-[#d5b5ff]",
    pillBorder: "border-[#dec8fb] dark:border-[#4b306e]",
  },
  slate: {
    labelVi: "Xám đá",
    labelEn: "Slate",
    dot: "bg-[#64748b]",
    pillBg: "bg-[#f1f4f8] dark:bg-[#232933]",
    pillText: "text-[#334155] dark:text-[#cbd5e1]",
    pillBorder: "border-[#d5dde7] dark:border-[#3c4657]",
  },
};

export const CATEGORY_ICON_KEYS: CategoryIconKey[] = [
  "briefcase",
  "user",
  "lightbulb",
  "check-square",
  "book-open",
  "sparkles",
  "heart",
  "camera",
  "code",
  "bookmark",
  "globe",
  "folder",
];

export function createStarterCategories(lang: Language = "vi"): Category[] {
  const now = new Date().toISOString();
  const isVi = lang === "vi";

  return [
    {
      id: "cat_work",
      name: isVi ? "Công việc" : "Work",
      color: "sky",
      icon: "briefcase",
      order: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "cat_personal",
      name: isVi ? "Cá nhân" : "Personal",
      color: "emerald",
      icon: "user",
      order: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "cat_ideas",
      name: isVi ? "Ý tưởng" : "Ideas",
      color: "amber",
      icon: "lightbulb",
      order: 2,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "cat_todo",
      name: isVi ? "Việc cần làm" : "To-do",
      color: "terracotta",
      icon: "check-square",
      order: 3,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "cat_learning",
      name: isVi ? "Học tập" : "Learning",
      color: "indigo",
      icon: "book-open",
      order: 4,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
