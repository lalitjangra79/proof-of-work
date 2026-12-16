import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { database, sha256 } from "./db";

export const sessionCookie = "pow_session";
export const oauthCookie = "pow_oauth";
export const appUrl = () => new URL(process.env.APP_URL || "http://localhost:3000");
export const oauthAvailable = () => Boolean(process.env.DATABASE_URL && process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
export const cookieOptions = () => ({ httpOnly: true, secure: appUrl().protocol === "https:", sameSite: "lax" as const, path: "/" });

export type Account = { id: string; github_id: string; login: string; name: string; published: boolean };
export const isAdmin = (account: Account) => (process.env.ADMIN_GITHUB_IDS ?? "").split(",").map(value => value.trim()).includes(account.github_id);
export const randomToken = () => randomBytes(32).toString("base64url");
export const challengeFor = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
export const returnPath = (value: string | null) => value && /^\/(?:tasks(?:\/[a-z0-9-]+)?|dashboard|admin)$/.test(value) ? value : "/dashboard";

export async function session() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token || !process.env.DATABASE_URL) return null;
  const result = await database().query<Account>(`SELECT a.* FROM accounts a JOIN sessions s ON s.account_id = a.id
    WHERE s.token_hash = $1 AND s.expires_at > now()`, [sha256(token)]);
  return result.rows[0] ?? null;
}
