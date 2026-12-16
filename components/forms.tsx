"use client";

import { useActionState, useEffect, useState, type ReactNode, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Code2, FileCode2, Github, SlidersHorizontal } from "lucide-react";
import { createRubric, createTask, submitSolution, type ActionState, type RubricOption } from "@/app/actions";
import { runtimeDetails, runtimes, type Runtime } from "@/lib/runtimes";

function FormMessage({ state }: { state: ActionState }) {
  return <div aria-live="polite" className="form-message">
    {state.error && <p className="form-error" role="alert">{state.error}</p>}
    {state.success && <p className="form-success">{state.success}</p>}
  </div>;
}

export function SolutionForm({ slug, version, starter, runtime = "python" }: { slug: string; version: number; starter: string; runtime?: Runtime }) {
  const { filename, label } = runtimeDetails[runtime];
  const [method, setMethod] = useState<"paste" | "github">("paste");
  const [source, setSource] = useState(starter);
  const [repository, setRepository] = useState("");
  const [commit, setCommit] = useState("");
  const [state, action, pending] = useActionState(submitSolution.bind(null, slug, version), {});
  function preserveInput(event: FormEvent<HTMLFormElement>) {
    if (pending) event.preventDefault();
  }
  return <form className="panel solution-form" action={action} onSubmit={preserveInput}>
    <div className="solution-header">
      <div className="workspace-icon"><FileCode2 size={20} aria-hidden="true" /></div>
      <h2 id="submission-title">Submit your solution</h2>
    </div>
    <fieldset disabled={pending} className="method-select">
      <legend className="sr-only">Submission method</legend>
      <label><input type="radio" name="mode" value="paste" checked={method === "paste"} onChange={() => setMethod("paste")} /><span><Code2 size={17} aria-hidden="true" /> Paste {label}</span></label>
      <label><input type="radio" name="mode" value="github" checked={method === "github"} onChange={() => setMethod("github")} /><span><Github size={17} aria-hidden="true" /> GitHub commit</span></label>
    </fieldset>
    {method === "paste" ? <div className="solution-editor workspace-disclosure">
      <label htmlFor="solution-source"><Code2 size={15} aria-hidden="true" /> {filename}</label>
      <textarea id="solution-source" name="source" rows={12} spellCheck={false} autoCapitalize="none" autoCorrect="off" required value={source} onChange={event => setSource(event.target.value)} />
    </div> :
      <div className="field-grid solution-repository workspace-disclosure">
        <p className="form-note">Use a public repository owned by your GitHub account with <code>{filename}</code> at its root.</p>
        <label>Repository<input name="repository" placeholder="owner/repository" required autoComplete="off" value={repository} onChange={event => setRepository(event.target.value)} /></label>
        <label>Commit SHA<input name="commit" placeholder="Full 40-character SHA" required minLength={40} maxLength={40} autoComplete="off" value={commit} onChange={event => setCommit(event.target.value)} /></label>
      </div>}
    <FormMessage state={state} />
    <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Queuing evaluation…" : "Queue evaluation"} <ArrowRight size={17} aria-hidden="true" /></button>
  </form>;
}

export function RefreshProgress({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [active, router]);
  return null;
}

function AdminForm({ actionFunction, button, children }: {
  actionFunction: (state: ActionState, form: FormData) => Promise<ActionState>; button: string; children: ReactNode;
}) {
  const [state, action, pending] = useActionState(actionFunction, {});
  return <form className="panel admin-form workspace-enter" action={action}>
    {children}<FormMessage state={state} />
    <button className="button button-primary" disabled={pending}>{pending ? "Saving…" : button}</button>
  </form>;
}

export function AdminForms({ rubrics }: { rubrics: RubricOption[] }) {
  const [createdRubrics, setCreatedRubrics] = useState<RubricOption[]>([]);
  const serverIds = new Set(rubrics.map(rubric => rubric.id));
  const availableRubrics = [...createdRubrics.filter(rubric => !serverIds.has(rubric.id)), ...rubrics];

  return <div className="admin-grid">
    <TaskForm rubrics={availableRubrics} />
    <RubricForm onCreated={rubric => setCreatedRubrics(previous => [rubric, ...previous])} />
  </div>;
}

function RubricForm({ onCreated }: { onCreated: (rubric: RubricOption) => void }) {
  async function saveRubric(state: ActionState, form: FormData) {
    const result = await createRubric(state, form);
    if (result.rubric) onCreated(result.rubric);
    return result;
  }

  return <AdminForm actionFunction={saveRubric} button="Create rubric">
    <div className="solution-header"><span className="workspace-icon"><SlidersHorizontal size={20} aria-hidden="true" /></span><h2>Create a rubric version</h2></div>
    <p>Weights are fixed at 60 / 20 / 10 / 10. Passing requires all public and hidden correctness tests.</p>
    <label>Version label<input name="label" required minLength={3} maxLength={100} placeholder="Python rubric v2" /></label>
    <div className="field-grid admin-rule-fields">
      <label>Passing score<input name="pass" type="number" min={60} max={100} defaultValue={75} required /></label>
      <label>Lint penalty<input name="lint" type="number" min={1} max={20} defaultValue={2} required /></label>
      <label>Security penalty<input name="security" type="number" min={1} max={10} defaultValue={5} required /></label>
    </div>
  </AdminForm>;
}

const fixtureTemplate = JSON.stringify([
  { kind: "public", name: "Example", input: [], expected: [] },
  { kind: "hidden", name: "Boundary", input: [0], expected: [0] },
  { kind: "performance", name: "Workload", input: [1, 2, 3], expected: [1, 2, 3] },
], null, 2);

function TaskForm({ rubrics }: { rubrics: RubricOption[] }) {
  return <AdminForm actionFunction={createTask} button="Publish task version">
    <div className="solution-header"><span className="workspace-icon"><FileCode2 size={20} aria-hidden="true" /></span><h2>Publish a task version</h2></div>
    <p>Publishing to an existing slug creates a new version for future submissions.</p>
    <div className="field-grid admin-task-fields">
      <label>Slug<input name="slug" required maxLength={60} placeholder="lowercase-task-slug" /></label>
      <label>Title<input name="title" required maxLength={100} /></label>
      <label>Skill<input name="skill" required maxLength={60} /></label>
      <label>Minutes<input name="minutes" required type="number" min={1} max={480} defaultValue={30} /></label>
      <label>Difficulty<select name="difficulty"><option>Introductory</option><option>Intermediate</option><option>Advanced</option></select></label>
      <label>Runtime<select name="runtime">{runtimes.map(runtime => <option key={runtime} value={runtime}>{runtimeDetails[runtime].label}</option>)}</select></label>
      <label>Rubric<select name="rubric" required>{rubrics.map(rubric => <option key={rubric.id} value={rubric.id}>{rubric.label}</option>)}</select></label>
    </div>
    <label>Summary<input name="summary" required maxLength={240} /></label>
    <label>Brief<textarea name="brief" required rows={3} maxLength={9000} /></label>
    <label>Starter code<textarea name="starter" required spellCheck={false} rows={4} /></label>
    <label>Fixture JSON<textarea name="fixtures" required spellCheck={false} rows={9} placeholder={fixtureTemplate} /></label>
  </AdminForm>;
}
