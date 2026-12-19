"use client";

import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import { db, getPendingChangeCount } from "@/lib/db/dexie";
import { Category, Note } from "@/types";

export function useLiveVaultData() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const sub = liveQuery(async () => {
      const [allNotes, allCategories, count] = await Promise.all([
        db.notes.toArray(),
        db.categories.orderBy("order").toArray(),
        getPendingChangeCount(),
      ]);
      return { allNotes, allCategories, count };
    }).subscribe({
      next: ({ allNotes, allCategories, count }) => {
        setNotes(allNotes);
        setCategories(allCategories);
        setPendingCount(count);
        setLoaded(true);
      },
      error: () => {
        setLoaded(true);
      },
    });

    return () => sub.unsubscribe();
  }, []);

  return { notes, categories, pendingCount, loaded };
}
