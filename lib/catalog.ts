import type { Runtime } from "./runtimes";

export type Task = {
  slug: string;
  version: number;
  title: string;
  summary: string;
  brief: string;
  difficulty: string;
  minutes: number;
  skill: string;
  runtime?: Runtime;
  starter: string;
  publicExamples: { name: string; input: unknown; expected: unknown }[];
};

export const tasks: Task[] = [
  {
    slug: "repair-a-rest-api", version: 1, title: "Repair a REST API",
    summary: "Fix the logic behind a support ticket endpoint. Get validation, pagination, and response codes right.",
    brief: "Implement solve(event) for a GET /tickets endpoint. The event contains method, path, query, and tickets. Return an object with status and body. Return 404 with {error: \"not_found\"} for any other path, and 405 with {error: \"method_not_allowed\"} for other methods. Query page and limit are optional positive decimal integer strings (defaults 1 and 10, max limit 50). An optional status filters tickets by an exact match and must be open or closed. Invalid query values return 400 with {error: \"invalid_query\"}. Preserve ticket order and return {items, total, page} with status 200. Total counts matching tickets before pagination.",
    difficulty: "Intermediate", minutes: 45, skill: "API Engineering",
    starter: "def solve(event):\n    return {\"status\": 200, \"body\": {\"items\": event[\"tickets\"], \"total\": 0, \"page\": 1}}\n",
    publicExamples: [
      { name: "Default pagination", input: { method: "GET", path: "/tickets", query: {}, tickets: [{ id: 1, status: "open" }] }, expected: { status: 200, body: { items: [{ id: 1, status: "open" }], total: 1, page: 1 } } },
      { name: "Reject a zero page", input: { method: "GET", path: "/tickets", query: { page: "0" }, tickets: [] }, expected: { status: 400, body: { error: "invalid_query" } } },
    ],
  },
  {
    slug: "reconcile-a-ledger", version: 1, title: "Reconcile a ledger",
    summary: "Turn messy payment events into a deterministic ledger with safe retries and exact balances.",
    brief: "Implement solve(events). Each event has id, account, and cents. IDs and accounts are nonempty strings. Cents are signed integers and can be zero. Each ID must be applied at most once, even when a repeat event disagrees with the first. Return {balances, duplicates}. Balances maps each account to its net integer cents, retaining accounts whose balance reaches zero. Duplicates is the number of ignored events.",
    difficulty: "Intermediate", minutes: 35, skill: "Data Processing",
    starter: "def solve(events):\n    return {\"balances\": {}, \"duplicates\": 0}\n",
    publicExamples: [
      { name: "Net balance", input: [{ id: "a", account: "ops", cents: 120 }, { id: "b", account: "ops", cents: -20 }], expected: { balances: { ops: 100 }, duplicates: 0 } },
      { name: "Empty ledger", input: [], expected: { balances: {}, duplicates: 0 } },
    ],
  },
  {
    slug: "build-a-rate-limiter", version: 1, title: "Build a rate limiter",
    summary: "Protect an API from bursts with a per-client sliding window and exact boundary handling.",
    brief: "Implement solve(event). The event has positive integer limit and window plus an ordered requests array of {client, at}, where at is a nonnegative integer timestamp in milliseconds. For each request, return true if fewer than limit previously accepted requests from that client fall in (at - window, at], otherwise false. Rejected requests never consume quota. Return one boolean per request in input order.",
    difficulty: "Advanced", minutes: 50, skill: "Systems Design",
    starter: "def solve(event):\n    return [True for request in event[\"requests\"]]\n",
    publicExamples: [
      { name: "Same-client burst", input: { limit: 1, window: 10, requests: [{ client: "a", at: 0 }, { client: "a", at: 1 }] }, expected: [true, false] },
      { name: "Independent clients", input: { limit: 1, window: 10, requests: [{ client: "a", at: 2 }, { client: "b", at: 2 }] }, expected: [true, true] },
    ],
  },
  {
    slug: "batch-webhook-deliveries", version: 1, title: "Batch webhook deliveries",
    summary: "Deduplicate webhook retries and group deliveries into ordered batches for each destination.",
    brief: "Export a JavaScript function named solve({events, limit}). Each event has a nonempty, case-sensitive endpoint and id. The positive integer limit gives the maximum number of IDs in a batch. Group events by endpoint in first-seen order. Within each endpoint, keep the first occurrence of each ID, preserve arrival order, and split the IDs into nonempty batches. Return an array of {endpoint, batches} objects. An empty event list returns an empty array.",
    difficulty: "Intermediate", minutes: 35, skill: "JavaScript", runtime: "javascript",
    starter: "export function solve({ events, limit }) {\n  return [];\n}\n",
    publicExamples: [
      {
        name: "Group deliveries and ignore retries",
        input: { limit: 2, events: [{ endpoint: "orders", id: "a" }, { endpoint: "billing", id: "a" }, { endpoint: "orders", id: "b" }, { endpoint: "orders", id: "a" }, { endpoint: "orders", id: "c" }] },
        expected: [{ endpoint: "orders", batches: [["a", "b"], ["c"]] }, { endpoint: "billing", batches: [["a"]] }],
      },
      { name: "No deliveries", input: { limit: 5, events: [] }, expected: [] },
    ],
  },
  {
    slug: "build-a-service-status-panel", version: 1, title: "Build a service status panel",
    summary: "Render a readable React status panel with an accessible empty state and safely escaped service names.",
    brief: "Default-export a React component from solution.jsx. It receives {title, services}, where services is an array of {id, name, operational} in display order. Render a section with aria-label=\"Service status\" and an h2 containing title. If there are services, render a ul with one li per service. Each li contains plain text in the format \"Name — Operational\" or \"Name — Degraded\". When there are no services, render a p with role=\"status\" and the text \"No services to display.\" React renders your component on the server. Styling attributes and whitespace between elements do not affect the comparison.",
    difficulty: "Intermediate", minutes: 30, skill: "React", runtime: "react",
    starter: "export default function ServiceStatus({ title, services }) {\n  return <section aria-label=\"Service status\"><h2>{title}</h2></section>;\n}\n",
    publicExamples: [
      {
        name: "Operational and degraded services",
        input: { title: "Service health", services: [{ id: "api", name: "API", operational: true }, { id: "jobs", name: "Jobs", operational: false }] },
        expected: '<section aria-label="Service status"><h2>Service health</h2><ul><li>API — Operational</li><li>Jobs — Degraded</li></ul></section>',
      },
      {
        name: "Accessible empty state", input: { title: "Service health", services: [] },
        expected: '<section aria-label="Service status"><h2>Service health</h2><p role="status">No services to display.</p></section>',
      },
    ],
  },
];

export const dimensions = [
  { key: "correctness", title: "Correctness", weight: 60, detail: "Public checks and hidden edge cases." },
  { key: "quality", title: "Code quality", weight: 20, detail: "Lint and complexity findings." },
  { key: "security", title: "Security", weight: 10, detail: "Static checks for risky patterns." },
  { key: "performance", title: "Performance", weight: 10, detail: "Correct results under bounded workloads." },
] as const;
