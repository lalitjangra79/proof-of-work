import { handleCallback } from "@vercel/queue";
import { z } from "zod";
import { evaluateSubmission } from "@/lib/evaluator/hosted";

const job = z.object({ id: z.uuid() });

export const runtime = "nodejs";
export const maxDuration = 300;
export const POST = handleCallback(async message => {
  const parsed = job.safeParse(message);
  if (parsed.success) await evaluateSubmission(parsed.data.id);
}, {
  visibilityTimeoutSeconds: 360,
  retry: (_error, metadata) => ({ afterSeconds: metadata.deliveryCount < 3 ? 5 : 60 }),
});
