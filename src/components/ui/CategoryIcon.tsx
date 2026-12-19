"use client";

import React from "react";
import {
  BookOpen,
  Bookmark,
  Briefcase,
  Camera,
  CheckSquare,
  Code,
  Folder,
  Globe,
  Heart,
  Lightbulb,
  Sparkles,
  User,
} from "lucide-react";
import { Category, CategoryIconKey } from "@/types";
import { CATEGORY_COLORS } from "@/lib/categories/defaults";

export function CategoryIcon({
  icon,
  className = "w-3.5 h-3.5",
}: {
  icon: CategoryIconKey;
  className?: string;
}) {
  switch (icon) {
    case "briefcase":
      return <Briefcase className={className} />;
    case "user":
      return <User className={className} />;
    case "lightbulb":
      return <Lightbulb className={className} />;
    case "check-square":
      return <CheckSquare className={className} />;
    case "book-open":
      return <BookOpen className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "heart":
      return <Heart className={className} />;
    case "camera":
      return <Camera className={className} />;
    case "code":
      return <Code className={className} />;
    case "bookmark":
      return <Bookmark className={className} />;
    case "globe":
      return <Globe className={className} />;
    case "folder":
    default:
      return <Folder className={className} />;
  }
}

export function CategoryBadge({
  category,
  onClick,
  active,
  size = "sm",
}: {
  category: Category;
  onClick?: (e: React.MouseEvent) => void;
  active?: boolean;
  size?: "xs" | "sm";
}) {
  const palette = CATEGORY_COLORS[category.color] || CATEGORY_COLORS.slate;
  const paddingCls =
    size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs";

  return (
    <span
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium transition-all duration-200 ease-craft select-none ${paddingCls} ${palette.pillBg} ${palette.pillText} ${palette.pillBorder} ${
        onClick ? "cursor-pointer hover:brightness-95" : ""
      } ${active ? "ring-2 ring-accent/40" : ""}`}
    >
      <CategoryIcon icon={category.icon} className="w-3 h-3 shrink-0" />
      <span className="truncate max-w-[140px]">{category.name}</span>
    </span>
  );
}
