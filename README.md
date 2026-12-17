# Proof of Work

Proof of Work evaluates practical engineering tasks and gives candidates evidence they can share with employers. The catalog includes Python, JavaScript, and React challenges.

[Open the live Proof of Work site](https://try-proof-of-work.vercel.app/)

## Run locally

Requirements are Node.js 22+, Docker with Linux containers, and Docker Compose. The stack uses PostgreSQL 17.

```sh
docker build -t proof-of-work-python:local sandbox
docker build -t proof-of-work-node:local sandbox/node
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). The setup service creates the schema and installs the task definitions and rubrics. This layout also supports local frontend development with `npm ci` and `npm run dev`. For a host-side worker, start `docker compose up -d db`, copy `.env.example` to `.env`, then run `npm run db:setup` and `npm run worker` in separate terminals as needed.

Create a GitHub OAuth App with Authorization callback URL `http://localhost:3000/auth/github/callback`. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `.env` and restart the web service. Set `ADMIN_GITHUB_IDS` to comma-separated numeric GitHub account IDs to enable `/admin`. Update `APP_URL` and the callback URL together when serving a different origin. Browsing and public test examples work before OAuth is configured. The web app can also run without PostgreSQL in a read-only catalog preview.

GitHub imports require a public repository owned by the signed-in account, a full commit SHA, and a regular UTF-8 file at the repository root. Use `solution.py` for Python, `solution.js` for JavaScript, and `solution.jsx` for React. The web service verifies the file against GitHub’s Git object metadata. Pasted submissions record a SHA-256 of the source.

## Evaluation

- PostgreSQL leases queued jobs with row locking. Workers report queued, running, passed, failed, or error. Expired leases are reclaimed up to three attempts. A stale worker cannot overwrite a replacement worker’s result.
- Each fixture runs in its own throwaway Docker container with network disabled, a numeric non-root UID, all capabilities dropped, new privileges blocked, a read-only root, a small temporary filesystem and CPU, memory, process, output, and time bounds. Candidate code receives only its source and the current JSON argument. The worker owns the test manifest and compares results outside the container. Candidate pages show aggregate hidden and workload counts. Raw outputs, hidden names, fixture inputs and expected answers stay out of candidate responses. Avoid exposing worker files or Docker images that contain private fixtures through a public deployment pipeline.
- Correctness earns up to 60 points from public and hidden cases. Lint and complexity earn up to 20 points, static security checks up to 10 points, and correctness on bounded workloads up to 10 points. Passing requires every correctness case and the rubric threshold. JavaScript returns JSON from the named `solve` export. React renders the default-exported component on the server and compares normalized markup. Workload points use pass counts within fixed runtime limits. The execution time limit starts inside the sandbox. A Docker command timeout produces an infrastructure error with no score.
- Results persist source and commit identifiers, task and rubric versions, fixture hash, image ID, engine version, per-case outcomes, and file-and-line findings. Task/rubric edits publish new versions. Replaying an older result requires retaining its original evaluator build, persisted fixtures, and sandbox image. Candidate code with explicit nondeterminism and runs near a resource boundary can still vary.
- Similarity uses normalized, hashed token shingles with starter shingles excluded. The worker flags high overlap across accounts for human review. Confirmation removes that evidence from public presentation while preserving the original technical score.
- To enable advisory AI feedback, set `OPENAI_API_KEY` and `OPENAI_MODEL` on the worker. The API receives a fixed vocabulary of static findings and their line numbers. Submission text, private fixtures, and candidate metadata stay local. The worker commits the verdict before calling the model.

The worker’s Docker socket grants it authority over the connected daemon. Keep the worker on a dedicated evaluation host with its own Docker engine, restricted service access, and current kernel/runtime patches before opening submissions to the public. Do not mount the socket into the web service or submission containers. The Compose database password and localhost binding are development configuration.

## Production on Vercel

Use a separate GitHub OAuth app with the production HTTPS origin and an exact `/auth/github/callback` redirect. Configure `APP_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and the production PostgreSQL `DATABASE_URL` in the Vercel project. Run `npm run db:setup` with the production database URL loaded securely to initialize PostgreSQL with the schema and test fixtures. The fixture source is excluded from Vercel deployments.

The Vercel deployment uses a private Queue consumer and the same Docker evaluators as Compose. Build the pinned Python image from `sandbox/` and the pinned JavaScript/React image from `sandbox/node/` in clean Vercel Sandboxes with Docker installed. Stop Docker before snapshotting the image filesystem. Configure `EVALUATOR_SNAPSHOT_ID` and `EVALUATOR_IMAGE_ID` for Python and `EVALUATOR_NODE_SNAPSHOT_ID` and `EVALUATOR_NODE_IMAGE_ID` for JavaScript/React. Each image setting is the full `docker image inspect --format '{{.Id}}'` digest. The consumer restores a fresh non-persistent VM with networking denied and starts Docker without a network bridge. PostgreSQL remains the source of truth for leases, scores, and evidence.

## Verify

```sh
npm test
npm run typecheck
npm run build
```

Set `TEST_DOCKER=1` and rerun `npm test` after building the sandbox image to exercise reproducible grading through Docker.
