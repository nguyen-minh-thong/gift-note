"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { dictionaries, Dictionary } from "@/lib/i18n/dictionaries";
import { GitHubUserSession, Language, ThemeMode, VaultConfig } from "@/types";
import { clearAllLocalVaultData, db } from "@/lib/db/dexie";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  text: string;
}

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: Dictionary;
  theme: ThemeMode;
  toggleTheme: () => void;
  session: GitHubUserSession | null;
  sessionLoading: boolean;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  vaultConfig: VaultConfig | null;
  setVaultConfig: React.Dispatch<React.SetStateAction<VaultConfig | null>>;
  toasts: ToastMessage[];
  showToast: (text: string, type?: "success" | "error" | "info") => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>("vi");
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [session, setSession] = useState<GitHubUserSession | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [vaultConfig, setVaultConfig] = useState<VaultConfig | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback(
    (text: string, type: "success" | "error" | "info" = "info") => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, text }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const setLang = useCallback((nextLang: Language) => {
    setLangState(nextLang);
    if (typeof window !== "undefined") {
      localStorage.setItem("giftnote_lang", nextLang);
      document.documentElement.lang = nextLang;
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      if (typeof window !== "undefined") {
        localStorage.setItem("giftnote_theme", next);
        document.documentElement.classList.toggle("dark", next === "dark");
      }
      return next;
    });
  }, []);

  const refreshSession = useCallback(async () => {
    setSessionLoading(true);
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      const data = (await res.json()) as GitHubUserSession;
      setSession(data);

      if (data.authenticated && data.user?.login) {
        const storedCfg = await db.vaultConfig.get("active");
        if (storedCfg && storedCfg.owner === data.user.login) {
          setVaultConfig(storedCfg);
        } else {
          setVaultConfig(null);
        }
      } else {
        setVaultConfig(null);
      }
    } catch {
      setSession({ authenticated: false });
    } finally {
      setSessionLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    await clearAllLocalVaultData();
    setVaultConfig(null);
    setSession((prev) => ({
      authenticated: false,
      oauthConfigured: prev?.oauthConfigured,
    }));
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedLang = localStorage.getItem("giftnote_lang") as Language | null;
      if (savedLang === "vi" || savedLang === "en") {
        setLangState(savedLang);
        document.documentElement.lang = savedLang;
      }

      const savedTheme = localStorage.getItem("giftnote_theme") as ThemeMode | null;
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const initialTheme: ThemeMode = savedTheme || (prefersDark ? "dark" : "light");
      setTheme(initialTheme);
      document.documentElement.classList.toggle("dark", initialTheme === "dark");
    }
    void refreshSession();
  }, [refreshSession]);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        t: dictionaries[lang],
        theme,
        toggleTheme,
        session,
        sessionLoading,
        refreshSession,
        logout,
        vaultConfig,
        setVaultConfig,
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
