import type { Fixture } from "../lib/evaluation";

export type { Fixture } from "../lib/evaluation";
const tickets = Array.from({ length: 6000 }, (_, id) => ({ id, status: id % 2 ? "closed" : "open" }));
const open = tickets.filter(ticket => ticket.status === "open");
const events = Array.from({ length: 5000 }, (_, index) => ({ id: String(index), account: "ops", cents: index % 2 ? -1 : 3 }));
const requests = Array.from({ length: 6000 }, (_, at) => ({ client: "batch", at }));
const api = (query = {}, method = "GET", path = "/tickets", rows = tickets.slice(0, 8)) => ({ query, method, path, tickets: rows });
const error = (status: number, message: string) => ({ status, body: { error: message } });
const webhookIds = Array.from({ length: 4200 }, (_, index) => String(index));
const webhookEvents = webhookIds.map(id => ({ endpoint: "bulk", id }));
const webhookBatches = Array.from({ length: 140 }, (_, index) => webhookIds.slice(index * 30, index * 30 + 30));
const services = Array.from({ length: 280 }, (_, index) => ({ id: String(index), name: "Service " + index, operational: index % 3 !== 0 }));
const statusPanel = (heading: string, content: string) => '<section aria-label="Service status"><h2>' + heading + "</h2>" + content + "</section>";

export const privateFixtures: Record<string, Fixture[]> = {
  "repair-a-rest-api": [
    { kind: "hidden", name: "Missing route", input: api({}, "GET", "/unknown"), expected: error(404, "not_found") },
    { kind: "hidden", name: "Unsupported method", input: api({}, "DELETE"), expected: error(405, "method_not_allowed") },
    { kind: "hidden", name: "Invalid status filter", input: api({ status: "archived" }), expected: error(400, "invalid_query") },
    { kind: "hidden", name: "Invalid limit", input: api({ limit: "51" }), expected: error(400, "invalid_query") },
    { kind: "hidden", name: "Malformed page", input: api({ page: "1.5" }), expected: error(400, "invalid_query") },
    { kind: "hidden", name: "Filter then paginate", input: api({ status: "closed", limit: "2", page: "2" }), expected: { status: 200, body: { items: [tickets[5], tickets[7]], total: 4, page: 2 } } },
    { kind: "performance", name: "Ticket workload", input: api({ status: "open", page: "100", limit: "25" }, "GET", "/tickets", tickets), expected: { status: 200, body: { items: open.slice(2475, 2500), total: 3000, page: 100 } } },
  ],
  "reconcile-a-ledger": [
    { kind: "hidden", name: "Cross-account duplicate", input: [{ id: "q", account: "a", cents: 10 }, { id: "q", account: "b", cents: 40 }], expected: { balances: { a: 10 }, duplicates: 1 } },
    { kind: "hidden", name: "Zero balance retained", input: [{ id: "a", account: "z", cents: 2 }, { id: "b", account: "z", cents: -2 }], expected: { balances: { z: 0 }, duplicates: 0 } },
    { kind: "hidden", name: "Multiple retries", input: [{ id: "x", account: "a", cents: -10 }, { id: "y", account: "b", cents: 12 }, { id: "x", account: "a", cents: 4 }, { id: "x", account: "a", cents: 1 }], expected: { balances: { a: -10, b: 12 }, duplicates: 2 } },
    { kind: "hidden", name: "Literal account keys", input: [{ id: "x", account: "__proto__", cents: 0 }, { id: "y", account: "é", cents: 600000000000 }], expected: { balances: { ["__proto__"]: 0, "é": 600000000000 }, duplicates: 0 } },
    { kind: "performance", name: "Ledger workload", input: [...events, ...events], expected: { balances: { ops: 5000 }, duplicates: 5000 } },
  ],
  "build-a-rate-limiter": [
    { kind: "hidden", name: "Exact expiration", input: { limit: 1, window: 10, requests: [0, 9, 10, 19, 20].map(at => ({ at, client: "x" })) }, expected: [true, false, true, false, true] },
    { kind: "hidden", name: "Simultaneous arrival", input: { limit: 2, window: 100, requests: [7, 7, 7, 107, 107].map(at => ({ at, client: "x" })) }, expected: [true, true, false, true, true] },
    { kind: "hidden", name: "Empty traffic", input: { limit: 2, window: 9, requests: [] }, expected: [] },
    { kind: "hidden", name: "Independent quota recovery", input: { limit: 1, window: 5, requests: [{ client: "x", at: 0 }, { client: "y", at: 2 }, { client: "y", at: 5 }, { client: "x", at: 5 }, { client: "y", at: 7 }] }, expected: [true, true, false, true, true] },
    { kind: "performance", name: "Burst workload", input: { limit: 100, window: 500, requests }, expected: requests.map(({ at }) => at % 500 < 100) },
  ],
  "batch-webhook-deliveries": [
    {
      kind: "hidden", name: "Independent endpoint batches",
      input: { limit: 1, events: [{ endpoint: "beta", id: "1" }, { endpoint: "alpha", id: "1" }, { endpoint: "beta", id: "1" }, { endpoint: "alpha", id: "2" }] },
      expected: [{ endpoint: "beta", batches: [["1"]] }, { endpoint: "alpha", batches: [["1"], ["2"]] }],
    },
    {
      kind: "hidden", name: "Exact endpoint and delivery identifiers",
      input: { limit: 4, events: [{ endpoint: "__proto__", id: "k" }, { endpoint: "constructor", id: "K" }, { endpoint: "__proto__", id: "K" }] },
      expected: [{ endpoint: "__proto__", batches: [["k", "K"]] }, { endpoint: "constructor", batches: [["K"]] }],
    },
    {
      kind: "hidden", name: "Full final batch",
      input: { limit: 2, events: ["a", "b", "a", "c", "d", "d"].map(id => ({ endpoint: "orders", id })) },
      expected: [{ endpoint: "orders", batches: [["a", "b"], ["c", "d"]] }],
    },
    {
      kind: "performance", name: "Bulk webhook workload",
      input: { limit: 30, events: [...webhookEvents, ...webhookEvents] },
      expected: [{ endpoint: "bulk", batches: webhookBatches }],
    },
  ],
  "build-a-service-status-panel": [
    {
      kind: "hidden", name: "Escaped service names and heading",
      input: { title: "Infra <Status> & Updates", services: [{ id: "gateway", name: "Edge <Gateway> & Auth", operational: false }] },
      expected: statusPanel("Infra &lt;Status&gt; &amp; Updates", "<ul><li>Edge &lt;Gateway&gt; &amp; Auth — Degraded</li></ul>"),
    },
    {
      kind: "hidden", name: "Service order and duplicate labels",
      input: { title: "Daily status", services: [{ id: "secondary", name: "API", operational: false }, { id: "edge", name: "Edge", operational: true }, { id: "primary", name: "API", operational: true }] },
      expected: statusPanel("Daily status", "<ul><li>API — Degraded</li><li>Edge — Operational</li><li>API — Operational</li></ul>"),
    },
    {
      kind: "hidden", name: "Empty state with a custom heading",
      input: { title: "Scheduled maintenance", services: [] },
      expected: statusPanel("Scheduled maintenance", '<p role="status">No services to display.</p>'),
    },
    {
      kind: "performance", name: "Service fleet workload",
      input: { title: "Fleet status", services },
      expected: statusPanel("Fleet status", "<ul>" + services.map(service =>
        "<li>" + service.name + " — " + (service.operational ? "Operational" : "Degraded") + "</li>",
      ).join("") + "</ul>"),
    },
  ],
};
