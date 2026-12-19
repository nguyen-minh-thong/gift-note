import { NextRequest, NextResponse } from "next/server";
import {
  encryptSession,
  isGitHubOAuthConfigured,
  readServerSession,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = readServerSession();
  return NextResponse.json(session, {
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * Allows connecting with a GitHub Personal Access Token (PAT) stored in the same
 * encrypted HttpOnly session cookie (handy for instant local testing without OAuth setup).
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { token?: string };
    const token = body.token?.trim();
    if (!token) {
      return NextResponse.json({ error: "Missing GitHub token" }, { status: 400 });
    }

    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      cache: "no-store",
    });

    if (!userRes.ok) {
      return NextResponse.json(
        { error: "Token không hợp lệ hoặc đã hết hạn / Invalid GitHub token" },
        { status: 401 }
      );
    }

    const ghUser = (await userRes.json()) as {
      login: string;
      name: string | null;
      avatar_url: string;
      html_url: string;
    };

    const userPayload = {
      login: ghUser.login,
      name: ghUser.name,
      avatarUrl: ghUser.avatar_url,
      htmlUrl: ghUser.html_url,
    };

    const encrypted = encryptSession({
      accessToken: token,
      authMode: "pat",
      user: userPayload,
      issuedAt: Date.now(),
    });

    const response = NextResponse.json({
      authenticated: true,
      accessToken: token,
      authMode: "pat",
      oauthConfigured: isGitHubOAuthConfigured(),
      user: userPayload,
    });

    response.cookies.set(SESSION_COOKIE_NAME, encrypted, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: "Unable to verify GitHub token" },
      { status: 500 }
    );
  }
}
