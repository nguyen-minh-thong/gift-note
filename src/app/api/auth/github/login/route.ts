import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { isGitHubOAuthConfigured, OAUTH_STATE_COOKIE_NAME } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  if (!isGitHubOAuthConfigured()) {
    const fallbackUrl = new URL("/?error=oauth_not_configured", request.url);
    return NextResponse.redirect(fallbackUrl);
  }

  const clientId = process.env.GITHUB_CLIENT_ID!;
  const state = crypto.randomBytes(20).toString("hex");
  const origin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
  const redirectUri = `${origin.replace(/\/$/, "")}/api/auth/github/callback`;

  const authorizeUrl = new URL("https://github.com/login/oauth/authorize");
  authorizeUrl.searchParams.set("client_id", clientId);
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);
  authorizeUrl.searchParams.set("scope", "repo read:user");
  authorizeUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(authorizeUrl.toString());
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 10,
  });

  return response;
}
