"use client";

import React, { useEffect, useState } from "react";
import { Film, ImageIcon } from "lucide-react";
import { resolveMediaObjectUrl } from "@/lib/media/processor";
import { useApp } from "@/components/providers/AppContext";

interface VaultMediaViewProps {
  repoPath: string;
  type: "image" | "video";
  alt?: string;
  className?: string;
  controls?: boolean;
  muted?: boolean;
  autoPlayOnHover?: boolean;
}

export function VaultMediaView({
  repoPath,
  type,
  alt = "Note media",
  className = "",
  controls = true,
  muted = false,
  autoPlayOnHover = false,
}: VaultMediaViewProps) {
  const { session, vaultConfig } = useApp();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const ghCtx =
      session?.accessToken && vaultConfig
        ? {
            accessToken: session.accessToken,
            owner: vaultConfig.owner,
            repo: vaultConfig.repo,
            branch: vaultConfig.branch,
          }
        : undefined;

    resolveMediaObjectUrl(repoPath, ghCtx)
      .then((resolved) => {
        if (active) {
          setUrl(resolved);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [repoPath, session?.accessToken, vaultConfig]);

  if (loading) {
    return (
      <div
        className={`flex items-center justify-center bg-surface animate-pulse text-ink-muted ${className}`}
      >
        {type === "video" ? (
          <Film className="w-6 h-6 opacity-50" />
        ) : (
          <ImageIcon className="w-6 h-6 opacity-50" />
        )}
      </div>
    );
  }

  if (!url) {
    return (
      <div
        className={`flex items-center justify-center bg-surface text-ink-muted text-xs ${className}`}
      >
        {type === "video" ? (
          <Film className="w-5 h-5 opacity-60" />
        ) : (
          <ImageIcon className="w-5 h-5 opacity-60" />
        )}
      </div>
    );
  }

  if (type === "video") {
    return (
      <video
        src={url}
        controls={controls}
        muted={muted}
        playsInline
        preload="metadata"
        onMouseEnter={(e) => {
          if (autoPlayOnHover) {
            e.currentTarget.muted = true;
            void e.currentTarget.play().catch(() => {});
          }
        }}
        onMouseLeave={(e) => {
          if (autoPlayOnHover) {
            e.currentTarget.pause();
            e.currentTarget.currentTime = 0;
          }
        }}
        className={className}
      />
    );
  }

  return <img src={url} alt={alt} loading="lazy" className={className} />;
}
