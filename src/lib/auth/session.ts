import crypto from "crypto";
import { cookies } from "next/headers";
import { GitHubUserSession } from "@/types";

export const SESSION_COOKIE_NAME = "giftnote_session";
export const OAUTH_STATE_COOKIE_NAME = "giftnote_oauth_state";

export interface StoredSessionPayload {
  accessToken: string;
  authMode: "oauth" | "pat";
  user: {
    login: string;
    name: string | null;
    avatarUrl: string;
    htmlUrl: string;
  };
  issuedAt: number;
}

function getEncryptionKey(): Buffer {
  const rawSecret =
    process.env.SESSION_SECRET ||
    process.env.GITHUB_CLIENT_SECRET ||
    "giftnote-local-dev-fallback-secret-change-in-prod-2026";
  return crypto.createHash("sha256").update(rawSecret).digest();
}

export function encryptSession(payload: StoredSessionPayload): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const json = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(json, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSession(token: string): StoredSessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivB64, "base64url");
    const authTag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(dataB64, "base64url");

    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(decrypted) as StoredSessionPayload;
    if (!parsed?.accessToken || !parsed?.user?.login) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isGitHubOAuthConfigured(): boolean {
  return Boolean(
    process.env.GITHUB_CLIENT_ID &&
      process.env.GITHUB_CLIENT_SECRET &&
      process.env.GITHUB_CLIENT_ID !== "your_github_oauth_client_id"
  );
}

export function readServerSession(): GitHubUserSession {
  const oauthConfigured = isGitHubOAuthConfigured();
  const cookieStore = cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) {
    return { authenticated: false, oauthConfigured };
  }

  const decoded = decryptSession(raw);
  if (!decoded) {
    return { authenticated: false, oauthConfigured };
  }

  return {
    authenticated: true,
    accessToken: decoded.accessToken,
    authMode: decoded.authMode,
    oauthConfigured,
    user: decoded.user,
  };
}
