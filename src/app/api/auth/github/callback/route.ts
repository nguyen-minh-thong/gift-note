import { NextRequest, NextResponse } from "next/server";
import {
  encryptSession,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const savedState = request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;

  const origin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
  const homeUrl = `${origin.replace(/\/$/, "")}/`;

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(`${homeUrl}?error=invalid_oauth_state`);
  }

  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${homeUrl}?error=oauth_not_configured`);
  }

  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
      }),
      cache: "no-store",
    });

    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      error?: string;
    };

    if (!tokenJson.access_token) {
      return NextResponse.redirect(
        `${homeUrl}?error=${encodeURIComponent(tokenJson.error || "token_exchange_failed")}`
      );
    }

    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      cache: "no-store",
    });

    if (!userRes.ok) {
      return NextResponse.redirect(`${homeUrl}?error=github_user_fetch_failed`);
    }

    const ghUser = (await userRes.json()) as {
      login: string;
      name: string | null;
      avatar_url: string;
      html_url: string;
    };

    const encrypted = encryptSession({
      accessToken: tokenJson.access_token,
      authMode: "oauth",
      user: {
        login: ghUser.login,
        name: ghUser.name,
        avatarUrl: ghUser.avatar_url,
        htmlUrl: ghUser.html_url,
      },
      issuedAt: Date.now(),
    });

    const response = NextResponse.redirect(homeUrl);
    response.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    response.cookies.set(SESSION_COOKIE_NAME, encrypted, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return response;
  } catch {
    return NextResponse.redirect(`${homeUrl}?error=oauth_unexpected_error`);
  }
}
