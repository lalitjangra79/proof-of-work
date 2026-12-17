import { Github } from "lucide-react";
import { oauthAvailable, returnPath } from "@/lib/auth";
import { MotionLink } from "@/components/motion";
import { Workspace, WorkspaceIntro } from "@/components/workspace";

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const params = await searchParams;
  const destination = returnPath(typeof params.next === "string" ? params.next : null);
  const available = oauthAvailable();
  return <Workspace>
    <WorkspaceIntro label="Candidate account" title="Sign in with GitHub." action={<MotionLink className="text-link" href="/">Home</MotionLink>}>
      <p>Submit solutions, follow evaluation progress, and manage your skill profile.</p>
    </WorkspaceIntro>
    <div className="frame workspace-body studio-account"><div className="panel account-panel">
      {params.error === "github" && <p className="form-error" role="alert">GitHub sign-in did not complete. Try again.</p>}
      {available ? <a className="button button-primary" href={"/auth/github?next=" + encodeURIComponent(destination)}><Github size={17} aria-hidden="true" /> Continue with GitHub</a> :
        <p className="form-note">GitHub sign-in is unavailable on this instance. You can still browse every challenge and its public tests.</p>}
      <MotionLink className="text-link" href="/tasks">Browse challenges</MotionLink>
    </div></div>
  </Workspace>;
}
