"use client";

import React, { useState } from "react";
import { BookMarked, FolderGit2, Lock, LogOut } from "lucide-react";
import { useApp } from "@/components/providers/AppContext";
import { connectOrInitializeVault } from "@/lib/github/vaultSync";

export function VaultSetupCard() {
  const {
    t,
    lang,
    session,
    setVaultConfig,
    logout,
    showToast,
  } = useApp();

  const [repoName, setRepoName] = useState("gift-note-vault");
  const [loading, setLoading] = useState(false);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.accessToken || !session.user?.login) return;

    setLoading(true);
    try {
      const cfg = await connectOrInitializeVault(
        session.accessToken,
        session.user.login,
        repoName,
        lang
      );
      setVaultConfig(cfg);
      showToast(t.pullSuccess, "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to initialize GitHub vault",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-md rounded-2xl bg-elevated border border-hairline shadow-modal p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center text-white">
              <BookMarked className="w-5 h-5" />
            </div>
            <span className="font-display font-bold text-lg text-ink-primary">
              {t.appName}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-red-600 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.logout}
          </button>
        </div>

        {session?.user && (
          <div className="flex items-center gap-3 p-3 rounded-xl bg-surface border border-hairline">
            <img
              src={session.user.avatarUrl}
              alt={session.user.login}
              className="w-10 h-10 rounded-full border border-hairline"
            />
            <div>
              <p className="text-sm font-semibold text-ink-primary">
                {session.user.name || session.user.login}
              </p>
              <p className="text-xs text-ink-muted font-mono">
                @{session.user.login}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <h1 className="font-display font-bold text-xl text-ink-primary">
            {t.vaultSetupTitle}
          </h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            {t.vaultSetupSubtitle}
          </p>
        </div>

        <form onSubmit={handleSetup} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="vault-repo-input"
              className="text-xs font-semibold text-ink-secondary flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5 text-accent" />
              {t.vaultRepoLabel}
            </label>
            <div className="flex items-center rounded-xl bg-surface border border-hairline px-3.5 py-2.5 focus-within:border-accent">
              <span className="text-xs font-mono text-ink-muted mr-1">
                {session?.user?.login}/
              </span>
              <input
                id="vault-repo-input"
                type="text"
                required
                value={repoName}
                onChange={(e) => setRepoName(e.target.value)}
                className="flex-1 bg-transparent text-sm font-mono font-semibold text-ink-primary focus:outline-none"
              />
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              {t.vaultRepoHint}
            </p>
          </div>

          <button
            type="submit"
            disabled={loading || !repoName.trim()}
            className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-accent hover:bg-accent-hover text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-60"
          >
            <FolderGit2 className="w-4 h-4" />
            {loading ? t.vaultConnecting : t.vaultConnectBtn}
          </button>
        </form>
      </div>
    </div>
  );
}
