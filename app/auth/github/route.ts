import { NextRequest, NextResponse } from "next/server";
import { appUrl, challengeFor, cookieOptions, oauthAvailable, oauthCookie, randomToken, returnPath } from "@/lib/auth";

export async function GET(request: NextRequest) {
  if (!oauthAvailable()) return NextResponse.redirect(new URL("/sign-in?error=unconfigured", appUrl()));
  const state = randomToken();
  const verifier = randomToken();
  const next = returnPath(request.nextUrl.searchParams.get("next"));
  const authorize = new URL("https://github.com/login/oauth/authorize");
  authorize.search = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID!, redirect_uri: new URL("/auth/github/callback", appUrl()).href,
    state, code_challenge: challengeFor(verifier), code_challenge_method: "S256",
  }).toString();
  const response = NextResponse.redirect(authorize);
  response.cookies.set(oauthCookie, JSON.stringify({ state, verifier, next }), { ...cookieOptions(), maxAge: 600 });
  return response;
}
