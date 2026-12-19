"use client";

import React from "react";
import { BookMarked } from "lucide-react";
import { useApp } from "@/components/providers/AppContext";
import { LandingLogin } from "@/components/auth/LandingLogin";
import { VaultSetupCard } from "@/components/auth/VaultSetupCard";
import { VaultWorkspace } from "@/components/notes/VaultWorkspace";

export default function HomePage() {
  const { session, sessionLoading, vaultConfig } = useApp();

  if (sessionLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <div className="flex flex-col items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-accent flex items-center justify-center text-white shadow-sm animate-pulse">
            <BookMarked className="w-5 h-5" />
          </div>
          <span className="text-xs font-mono text-ink-muted">GiftNote...</span>
        </div>
      </div>
    );
  }

  if (!session?.authenticated) {
    return <LandingLogin />;
  }

  if (!vaultConfig?.initialized) {
    return <VaultSetupCard />;
  }

  return <VaultWorkspace />;
}
