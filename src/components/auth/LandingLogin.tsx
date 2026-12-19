"use client";

import React, { useState } from "react";
import {
  BookMarked,
  ChevronDown,
  Film,
  GitCommitHorizontal,
  Github,
  KeyRound,
  Lock,
  Moon,
  Sun,
} from "lucide-react";
import { useApp } from "@/components/providers/AppContext";

export function LandingLogin() {
  const {
    t,
    lang,
    setLang,
    theme,
    toggleTheme,
    session,
    refreshSession,
    showToast,
  } = useApp();

  const [showPatBox, setShowPatBox] = useState(!session?.oauthConfigured);
  const [patToken, setPatToken] = useState("");
  const [connectingPat, setConnectingPat] = useState(false);

  const handlePatConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patToken.trim()) return;
    setConnectingPat(true);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: patToken.trim() }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(data.error || "Invalid token", "error");
        return;
      }
      setPatToken("");
      await refreshSession();
    } catch {
      showToast("Kết nối thất bại / Connection error", "error");
    } finally {
      setConnectingPat(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink-primary">
      {/* Clean Editorial Header */}
      <header className="w-full max-w-5xl mx-auto px-5 sm:px-8 py-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center text-white shadow-sm">
            <BookMarked className="w-5 h-5" />
          </div>
          <span className="font-display font-bold text-xl tracking-tight">
            {t.appName}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLang(lang === "vi" ? "en" : "vi")}
            aria-label="Toggle language"
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-elevated border border-hairline text-xs font-mono font-semibold text-ink-secondary hover:text-ink-primary transition-colors"
          >
            {lang.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="min-h-[40px] p-2.5 rounded-xl bg-elevated border border-hairline text-ink-secondary hover:text-ink-primary transition-colors"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Focal Hero */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-5 sm:px-8 py-10 sm:py-16 flex flex-col justify-center">
        <div className="max-w-2xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface border border-hairline text-xs font-medium text-ink-secondary">
            <Lock className="w-3.5 h-3.5 text-accent" />
            <span>{t.appTagline}</span>
          </div>

          <h1 className="font-display font-extrabold text-[clamp(2.1rem,4.6vw,3.5rem)] leading-[1.08] tracking-[-0.03em] text-ink-primary">
            {t.heroTitle}
          </h1>

          <p className="text-base sm:text-lg leading-relaxed text-ink-secondary max-w-[60ch]">
            {t.heroSubtitle}
          </p>

          {/* Primary OAuth CTA */}
          <div className="pt-2 space-y-4 max-w-md">
            <a
              href="/api/auth/github/login"
              className="w-full sm:w-auto min-h-[48px] px-7 py-3.5 rounded-xl bg-ink-primary hover:opacity-90 text-canvas font-semibold text-sm inline-flex items-center justify-center gap-2.5 shadow-card transition-all duration-200 ease-craft"
            >
              <Github className="w-5 h-5" />
              {t.loginWithGitHub}
            </a>

            {!session?.oauthConfigured && (
              <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2.5">
                {t.oauthSetupHint}
              </p>
            )}

            {/* Expandable PAT Quick Connect for Local Dev */}
            <div>
              <button
                type="button"
                onClick={() => setShowPatBox((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink-primary transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{t.loginPatToggle}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    showPatBox ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showPatBox && (
                <form
                  onSubmit={handlePatConnect}
                  className="mt-2.5 flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="password"
                    value={patToken}
                    onChange={(e) => setPatToken(e.target.value)}
                    placeholder={t.patPlaceholder}
                    className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-elevated border border-hairline text-xs font-mono text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
                  />
                  <button
                    type="submit"
                    disabled={connectingPat || !patToken.trim()}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {connectingPat ? "..." : t.patConnectBtn}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>

        {/* 3 Quiet Value Pillars */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-14 sm:mt-20">
          <FeatureCard
            icon={<Lock className="w-5 h-5 text-accent" />}
            title={t.featurePrivateTitle}
            description={t.featurePrivateDesc}
          />
          <FeatureCard
            icon={<Film className="w-5 h-5 text-sky-600 dark:text-sky-400" />}
            title={t.featureMediaTitle}
            description={t.featureMediaDesc}
          />
          <FeatureCard
            icon={
              <GitCommitHorizontal className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            }
            title={t.featureAtomicTitle}
            description={t.featureAtomicDesc}
          />
        </section>
      </main>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-elevated border border-hairline shadow-card space-y-2.5">
      <div className="w-10 h-10 rounded-xl bg-surface flex items-center justify-center border border-hairline">
        {icon}
      </div>
      <h2 className="font-display font-semibold text-base text-ink-primary">
        {title}
      </h2>
      <p className="text-sm leading-relaxed text-ink-secondary">{description}</p>
    </div>
  );
}
