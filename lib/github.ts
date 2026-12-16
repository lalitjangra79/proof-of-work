import { createHash } from "node:crypto";
import { z } from "zod";
import type { Account } from "./auth";
import type { SourceFile } from "./runtimes";

export const maxSourceBytes = 80_000;
const objectSha = z.string().regex(/^[a-f0-9]{40}$/i);

async function github(path: string) {
  const response = await fetch(new URL(path, "https://api.github.com"), {
    redirect: "error", signal: AbortSignal.timeout(8000), cache: "no-store",
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
  });
  if (!response.ok || !response.body) throw new Error("GitHub could not read that public repository or commit.");
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 700_000) throw new Error("GitHub response exceeded the import limit.");
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString());
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function loadGitHubSource(repository: string, commit: string, account: Account, filename: SourceFile = "solution.py") {
  if (!/^[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_.-]{1,100}$/.test(repository) || /\/\.{1,2}$/.test(repository)
    || !objectSha.safeParse(commit).success) throw new Error("Use owner/repository and a full 40-character commit SHA.");
  const base = "/repos/" + repository.split("/").map(encodeURIComponent).join("/");
  const repo = z.object({ full_name: z.string(), private: z.boolean(), owner: z.object({ id: z.number() }) }).parse(await github(base));
  if (repo.private || String(repo.owner.id) !== account.github_id) {
    throw new Error("Choose a public repository owned by your signed-in GitHub account.");
  }
  const pinned = z.object({ sha: objectSha, tree: z.object({ sha: objectSha }) }).parse(await github(base + "/git/commits/" + commit));
  if (pinned.sha !== commit.toLowerCase()) throw new Error("GitHub returned a different commit.");
  const listing = z.object({ tree: z.array(z.object({ path: z.string(), mode: z.string(), type: z.string(), sha: objectSha, size: z.number().optional() })) })
    .parse(await github(base + "/git/trees/" + pinned.tree.sha));
  const entry = listing.tree.find(file => file.path === filename && file.type === "blob" && ["100644", "100755"].includes(file.mode));
  if (!entry || !entry.size || entry.size > maxSourceBytes) throw new Error(`Add a regular ${filename} file (1–80,000 bytes) at the repository root.`);
  const blob = z.object({ encoding: z.literal("base64"), content: z.string() }).parse(await github(base + "/git/blobs/" + entry.sha));
  const bytes = Buffer.from(blob.content, "base64");
  const digest = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
  if (bytes.length !== entry.size || digest !== entry.sha) throw new Error("The repository blob could not be verified.");
  return { source: new TextDecoder("utf-8", { fatal: true }).decode(bytes), repo: repo.full_name, commit: pinned.sha };
}
