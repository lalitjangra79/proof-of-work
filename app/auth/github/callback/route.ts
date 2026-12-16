import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { appUrl, cookieOptions, oauthAvailable, oauthCookie, randomToken, returnPath, sessionCookie } from "@/lib/auth";
import { database, sha256 } from "@/lib/db";

export async function GET(request: NextRequest) {
  const failure = NextResponse.redirect(new URL("/sign-in?error=github", appUrl()));
  failure.cookies.set(oauthCookie, "", { ...cookieOptions(), maxAge: 0 });
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  if (!oauthAvailable() || !code || !state) return failure;
  try {
    const flow = z.object({ state: z.string(), verifier: z.string(), next: z.string() })
      .parse(JSON.parse(request.cookies.get(oauthCookie)?.value || "{}"));
    if (flow.state !== state) return failure;
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID, client_secret: process.env.GITHUB_CLIENT_SECRET, code,
        redirect_uri: new URL("/auth/github/callback", appUrl()).href, code_verifier: flow.verifier,
      }), signal: AbortSignal.timeout(8000),
    });
    if (!tokenResponse.ok) return failure;
    const token = z.object({ access_token: z.string().min(1) }).parse(await tokenResponse.json());
    const userResponse = await fetch("https://api.github.com/user", {
      headers: { Authorization: "Bearer " + token.access_token, Accept: "application/vnd.github+json" },
      cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!userResponse.ok) return failure;
    const user = z.object({ id: z.number().int(), login: z.string().max(100), name: z.string().nullable() }).parse(await userResponse.json());
    const tokenValue = randomToken();
    await database().query(`WITH account AS (
      INSERT INTO accounts (github_id, login, name) VALUES ($1, $2, $3)
      ON CONFLICT (github_id) DO UPDATE SET login = EXCLUDED.login, name = EXCLUDED.name RETURNING id
    ) INSERT INTO sessions (token_hash, account_id, expires_at) SELECT $4, id, now() + interval '7 days' FROM account`,
    [user.id, user.login.toLowerCase(), user.name?.trim().slice(0, 100) || user.login, sha256(tokenValue)]);
    const response = NextResponse.redirect(new URL(returnPath(flow.next), appUrl()));
    response.cookies.set(oauthCookie, "", { ...cookieOptions(), maxAge: 0 });
    response.cookies.set(sessionCookie, tokenValue, { ...cookieOptions(), maxAge: 7 * 86400 });
    return response;
  } catch {
    return failure;
  }
}
