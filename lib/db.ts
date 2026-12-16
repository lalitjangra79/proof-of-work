import { createHash } from "node:crypto";
import { Pool } from "pg";

const globalDatabase = globalThis as typeof globalThis & { proofPool?: Pool };

export function database() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is missing");
  return globalDatabase.proofPool ??= new Pool({ connectionString, connectionTimeoutMillis: 3000 });
}

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
