import { Select } from "./ui/select";
import { useEffect, useState } from "react";
import { Link } from "./navigation";
import { useIdentity } from "./accounts";
import { accountApi } from "@/lib/accounts";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./ui/dialog";
import {
  ArrowUpRight,
  Folder,
  Terminal,
  Users,
  Check,
  ShieldCheck,
} from "lucide-react";

type Workspace = { id: string; name: string; role: string };
type Project = { id: string; name: string };
type Invite = {
  id: string;
  organization_name: string;
  project_name: string | null;
  role: string;
};
/** Organisation and project management uses the same verified website account. */
export function WorkspacesPage() {
  const { session, loading } = useIdentity();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]),
    [selected, setSelected] = useState("");
  const [projects, setProjects] = useState<Project[]>([]),
    [invitations, setInvitations] = useState<Invite[]>([]);
  const [members, setMembers] = useState<{ user_id: string; role: string }[]>(
    [],
  );
  const [sentInvites, setSentInvites] = useState<
    {
      id: string;
      email: string;
      role: string;
      accepted_by: string | null;
      revoked_at: string | null;
    }[]
  >([]);
  const [sessions, setSessions] = useState<
    { id: string; created_at: string; revoked_at: string | null }[]
  >([]);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [title, setTitle] = useState(""),
    [email, setEmail] = useState(""),
    [target, setTarget] = useState(""),
    [role, setRole] = useState("member");
  const [seats, setSeats] = useState<{

      used: number;
      subscription_status: string;
    } | null>(null);
  const [confirmation, setConfirmation] = useState<{
    title: string;
    description: string;
    label: string;
    action: () => Promise<void>;
  } | null>(null);
  const current = workspaces.find((w) => w.id === selected),
    admin = ["owner", "admin"].includes(current?.role ?? "");
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function mutate(path: string, body: Record<string, unknown>) {
    const key = "forge.request." + session!.user.id + "." + path;
    const prior = sessionStorage.getItem(key);
    const request = prior
      ? JSON.parse(prior)
      : { requestId: crypto.randomUUID(), body };
    if (JSON.stringify(request.body) !== JSON.stringify(body))
      throw new Error(
        "A previous request is pending. Retry its original inputs first.",
      );
    sessionStorage.setItem(key, JSON.stringify(request));
    const result = await accountApi(path, "POST", {
      ...body,
      requestId: request.requestId,
    });
    sessionStorage.removeItem(key);
    return result;
  }
  async function load() {
    const data = await accountApi<{ workspaces: Workspace[] }>("/workspaces");
    setWorkspaces(data.workspaces);
    setSessions(
      (
        await accountApi<{
          sessions: {
            id: string;
            created_at: string;
            revoked_at: string | null;
          }[];
        }>("/cli/sessions")
      ).sessions ?? [],
    );
    setSelected((old) =>
      data.workspaces.some((w) => w.id === old)
        ? old
        : (data.workspaces[0]?.id ?? ""),
    );
    setInvitations(
      (await accountApi<{ invitations: Invite[] }>("/invitations")).invitations,
    );
  }
  async function loadWorkspace() {
    if (!selected) return;
    setProjects(
      (
        await accountApi<{ projects: Project[] }>(
          `/workspaces/${selected}/projects`,
        )
      ).projects,
    );
    if (admin) {
      setSentInvites(
        (
          await accountApi<{ invitations: typeof sentInvites }>(
            `/workspaces/${selected}/invitations`,
          )
        ).invitations ?? [],
      );
      const s = await accountApi<{

        used: number;
        subscription_status: string;
      }>(`/workspaces/${selected}/subscription`);
      setSeats(s);
      setMembers(
        (
          await accountApi<{ members: { user_id: string; role: string }[] }>(
            `/workspaces/${selected}/members`,
          )
        ).members,
      );
    } else {
      setSentInvites([]);
      setSeats(null);
      setMembers([]);
    }
  }
  useEffect(() => {
    if (session) void run(load);
  }, [session?.user.id]);
  useEffect(() => {
    setProjects([]);
    setTarget("");
    setRole("member");
    void run(loadWorkspace);
  }, [selected, admin]);
  if (loading)
    return (
      <section className="wrap workspace-page">
        <p role="status">Loading your workspaces…</p>
      </section>
    );
  if (!session)
    return (
      <section className="wrap workspace-page">
        <header className="workspace-heading">
          <div>
            <h1>Your workspaces</h1>
            <p>Sign in to manage your projects, team and subscription.</p>
          </div>
        </header>
        <Button asChild>
          <Link to="/sign-in">Sign In to Manage Workspaces</Link>
        </Button>
      </section>
    );
  return (
    <section className="wrap workspace-page">
      <header className="workspace-heading">
        <div>
          <h1>Workspaces and projects</h1>
          <p>
            Manage your projects, the people you work with and their access.
          </p>
        </div>
        {current?.role === "owner" && (
          <Button variant="outline" asChild>
            <Link
              to="/account"
              onClick={() =>
                sessionStorage.setItem(
                  "forge.workspace." + session.user.id,
                  selected,
                )
              }
            >
              Manage Billing <ArrowUpRight aria-hidden="true" />
            </Link>
          </Button>
        )}
      </header>
      {error && (
        <p className="workspace-feedback workspace-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="workspace-feedback" role="status">
          {notice}
        </p>
      )}
      <div className="workspace-toolbar">
        <label className="workspace-field workspace-selector">
          Workspace
          <Select
            label="Workspace"
            value={selected}
            disabled={busy || !workspaces.length}
            placeholder="Loading workspaces…"
            onValueChange={(value) => {
              setSelected(value);
              setNotice("");
              sessionStorage.setItem(
                "forge.workspace." + session.user.id,
                value,
              );
            }}
            options={workspaces.map((w) => ({
              value: w.id,
              label: `${w.name} (${w.role})`,
            }))}
          />
        </label>
        <form
          className="workspace-inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await mutate("/workspaces", { name: title });
              setTitle("");
              await load();
            });
          }}
        >
          <label className="workspace-field">
            New organisation name
            <Input
              required
              maxLength={120}
              placeholder="Organisation name"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <Button variant="outline" disabled={busy}>
            Create Organisation
          </Button>
        </form>
      </div>
      <div className="workspace-layout">
        <div className="workspace-main">
          <section
            className="workspace-section"
            aria-labelledby="workspace-projects"
          >
            <div className="workspace-section-heading">
              <div>
                <h2 id="workspace-projects">Projects</h2>
                <p>One shared identity for each project, wherever you work.</p>
              </div>
              <Folder aria-hidden="true" />
            </div>
            {projects.length ? (
              <ul className="workspace-list">
                {projects.map((p) => (
                  <li key={p.id} className="workspace-row">
                    <div>
                      <strong>{p.name}</strong>
                      <code>{p.id}</code>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="workspace-empty">
                {busy
                  ? "Loading projects…"
                  : current?.role === "guest"
                    ? "Projects shared with you will appear here."
                    : "No projects yet. Create your first project below or use forge init from your CLI."}
              </p>
            )}
            {current && current.role !== "guest" && (
              <form
                className="workspace-inline-form workspace-section-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const name = String(new FormData(form).get("name"));
                  void run(async () => {
                    await mutate(`/workspaces/${selected}/projects`, { name });
                    form.reset();
                    await loadWorkspace();
                  });
                }}
              >
                <label className="workspace-field">
                  Project name
                  <Input
                    name="name"
                    required
                    maxLength={120}
                    placeholder="My project"
                  />
                </label>
                <Button disabled={busy}>Create Project</Button>
              </form>
            )}
          </section>
          {admin && (
            <section
              className="workspace-section"
              aria-labelledby="workspace-people"
            >
              <div className="workspace-section-heading">
                <div>
                  <h2 id="workspace-people">People and access</h2>
                  <p>
                    Invite people to the organisation or to a specific project.
                  </p>
                </div>
                <Users aria-hidden="true" />
              </div>
              <h3>Members</h3>
              <ul className="workspace-list">
                {members.map((m) => (
                  <li className="workspace-row" key={m.user_id}>
                    <div>
                      <strong>
                        {m.user_id === session.user.id
                          ? session.user.email || "You"
                          : "Member"}
                      </strong>
                      {m.user_id !== session.user.id && (
                        <code>{m.user_id}</code>
                      )}
                      <span className="workspace-meta">
                        {m.role}
                        {m.user_id === session.user.id ? " · You" : ""}
                      </span>
                    </div>
                    {m.role !== "owner" && (
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          setConfirmation({
                            title: "Remove this member?",
                            description:
                              "They will lose access to this organisation and its projects.",
                            label: "Remove Member",
                            action: async () => {
                              await accountApi(
                                `/workspaces/${selected}/members/${m.user_id}`,
                                "DELETE",
                              );
                              await loadWorkspace();
                            },
                          })
                        }
                      >
                        Remove Member
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              <div className="workspace-invite-form">
                <h3>Invite someone</h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(async () => {
                      await mutate(`/workspaces/${selected}/invitations`, {
                        email,
                        role,
                        projectId: target || null,
                      });
                      setEmail("");
                      setNotice(
                        "Invitation created. Ask them to sign in and open Workspaces to accept. No email was sent.",
                      );
                      await loadWorkspace();
                    });
                  }}
                >
                  <div className="workspace-invite-fields">
                    <label className="workspace-field">
                      Email
                      <Input
                        type="email"
                        required
                        placeholder="name@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </label>
                    <label className="workspace-field">
                      Access
                      <Select
                        label="Access"
                        value={target}
                        disabled={busy}
                        onValueChange={(value) => {
                          setTarget(value);
                          setRole(value ? "viewer" : "member");
                        }}
                        options={[
                          { value: "", label: "Organisation" },
                          ...projects.map((p) => ({
                            value: p.id,
                            label: p.name,
                          })),
                        ]}
                      />
                    </label>
                    <label className="workspace-field">
                      Role
                      <Select
                        label="Role"
                        value={role}
                        disabled={busy}
                        onValueChange={setRole}
                        options={(target
                          ? ["viewer", "contributor", "admin"]
                          : current?.role === "owner"
                            ? ["member", "admin"]
                            : ["member"]
                        ).map((r) => ({
                          value: r,
                          label: r[0].toUpperCase() + r.slice(1),
                        }))}
                      />
                    </label>
                  </div>
                  <div className="workspace-form-footer">
                    <p>
                      Invitations appear in their account. Email delivery is not
                      enabled yet.
                    </p>
                    <Button disabled={busy}>Create Invitation</Button>
                  </div>
                </form>
              </div>
              <h3>Sent invitations</h3>
              {!sentInvites.length && (
                <p className="workspace-empty">
                  No invitations sent from this workspace.
                </p>
              )}
              <ul className="workspace-list">
                {sentInvites.map((i) => (
                  <li className="workspace-row" key={i.id}>
                    <div>
                      <strong>{i.email}</strong>
                      <span className="workspace-meta">
                        {i.role} ·{" "}
                        {i.revoked_at
                          ? "Revoked"
                          : i.accepted_by
                            ? "Accepted"
                            : "Pending"}
                      </span>
                    </div>
                    {!i.revoked_at && !i.accepted_by && (
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          setConfirmation({
                            title: "Revoke this invitation?",
                            description: `${i.email} will no longer be able to accept this invitation.`,
                            label: "Revoke Invitation",
                            action: async () => {
                              await accountApi(
                                `/workspaces/${selected}/invitations/${i.id}`,
                                "DELETE",
                              );
                              await loadWorkspace();
                            },
                          })
                        }
                      >
                        Revoke Invitation
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <aside
          className="workspace-aside"
          aria-label="Workspace subscription and account access"
        >
          {seats && (
            <section
              className="workspace-section workspace-seat-panel"
              aria-labelledby="workspace-seats"
            >
              <div className="workspace-section-heading">
                <h2 id="workspace-seats">Subscription</h2>
                <span className="workspace-badge">
                  {seats.subscription_status}
                </span>
              </div>
              <p className="workspace-meta">{seats.used} {seats.used === 1 ? "member" : "members"}</p>
              <p className="workspace-help">One subscription covers your workspace. Adding collaborators does not change the price.</p>
            </section>
          )}
          <section
            className="workspace-section"
            aria-labelledby="workspace-invitations"
          >
            <h2 id="workspace-invitations">Your invitations</h2>
            <p className="workspace-help">
              Invitations to other organisations and projects.
            </p>
            {!invitations.length && (
              <p className="workspace-empty">
                You have no pending invitations.
              </p>
            )}
            <ul className="workspace-list">
              {invitations.map((i) => (
                <li className="workspace-row workspace-stacked-row" key={i.id}>
                  <div>
                    <strong>{i.organization_name}</strong>
                    <span className="workspace-meta">
                      {i.project_name ?? "Organisation"} · {i.role}
                    </span>
                  </div>
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await accountApi(`/invitations/${i.id}/accept`, "POST");
                        await load();
                      })
                    }
                  >
                    Accept
                  </Button>
                </li>
              ))}
            </ul>
          </section>
          <section
            className="workspace-section"
            aria-labelledby="workspace-sessions"
          >
            <div className="workspace-section-heading">
              <h2 id="workspace-sessions">CLI sessions</h2>
              <Terminal aria-hidden="true" />
            </div>
            <p className="workspace-help">
              Manage command-line access to your account across all workspaces.
            </p>
            {!sessions.length && (
              <p className="workspace-empty">
                No CLI sessions yet. Run <code>forge login</code> to connect.
              </p>
            )}
            <ul className="workspace-list">
              {sessions.map((s) => (
                <li className="workspace-row workspace-stacked-row" key={s.id}>
                  <div>
                    <strong>
                      {s.revoked_at ? "Revoked session" : "Active session"}
                    </strong>
                    <span className="workspace-meta">
                      {new Date(s.created_at).toLocaleString()}
                    </span>
                  </div>
                  {!s.revoked_at && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        setConfirmation({
                          title: "Revoke this CLI session?",
                          description:
                            "This CLI session will lose account access. You can connect again with forge login.",
                          label: "Revoke CLI Session",
                          action: async () => {
                            await accountApi(`/cli/sessions/${s.id}`, "DELETE");
                            await load();
                          },
                        })
                      }
                    >
                      Revoke CLI Session
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
      <Dialog
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setConfirmation(null);
            setError("");
          }
        }}
      >
        <DialogContent
          className="workspace-dialog"
          showCloseButton={!busy}
          onEscapeKeyDown={(e) => {
            if (busy) e.preventDefault();
          }}
          onInteractOutside={(e) => {
            if (busy) e.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>{confirmation?.title}</DialogTitle>
            <DialogDescription>{confirmation?.description}</DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="workspace-error">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setConfirmation(null);
                setError("");
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await confirmation?.action();
                  setConfirmation(null);
                })
              }
            >
              {busy ? "Saving…" : confirmation?.label}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
export function CliAuthorizePage() {
  const { session, loading } = useIdentity();
  const [code, setCode] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState<"approve" | "deny" | null>(null);
  async function decide(decision: "approve" | "deny") {
    setBusy(true);
    setMessage("");
    try {
      await accountApi("/cli/approve", "POST", {
        userCode: code.trim().toUpperCase(),
        decision,
      });
      setComplete(decision);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (loading)
    return (
      <section className="wrap cli-approval-page">
        <p role="status">Loading your account…</p>
      </section>
    );
  return (
    <section className="wrap cli-approval-page">
      <header className="cli-approval-intro">
        <h1>Connect your CLI.</h1>
        <p>
          Use your Forge account from the terminal, with access to your
          workspaces and projects.
        </p>
        <div className="cli-approval-guidance">
          <ShieldCheck aria-hidden="true" />
          <p>
            Only approve a code from a <code>forge login</code> request you
            started.
          </p>
        </div>
      </header>
      <div className="cli-approval-card">
        {complete ? (
          <div className="cli-approval-result">
            <Check aria-hidden="true" />
            <h2>
              {complete === "approve"
                ? "Your CLI is connected."
                : "Request denied."}
            </h2>
            <p role="status">
              {complete === "approve"
                ? "CLI approved. Return to your terminal."
                : "No access was granted. You can start a new login from your terminal."}
            </p>
            <Button variant="outline" asChild>
              <Link to="/workspaces">Back to Workspaces</Link>
            </Button>
          </div>
        ) : !session ? (
          <>
            <h2>Sign in to continue</h2>
            <p>Use the same account you use on the Forge website.</p>
            <Button asChild>
              <Link
                to="/sign-in"
                onClick={() =>
                  sessionStorage.setItem("forge.auth.return", "/cli/authorize")
                }
              >
                Sign In to Continue
              </Link>
            </Button>
          </>
        ) : (
          <>
            <h2>Authorise Forge CLI</h2>
            <div className="cli-approval-identity">
              <span>Signed in as</span>
              <strong>{session.user.email}</strong>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (/^[a-fA-F0-9]{12}$/.test(code.trim()))
                  void decide("approve");
              }}
            >
              <label className="workspace-field">
                Code from your terminal
                <Input
                  className="cli-code-input"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="ABCDEF123456"
                  value={code}
                  maxLength={12}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  aria-describedby="cli-code-help"
                />
              </label>
              <p id="cli-code-help" className="workspace-help">
                Enter the 12-character code shown by Forge. Approval grants
                account and project access as you.
              </p>
              {message && (
                <p role="alert" className="workspace-feedback workspace-error">
                  {message}
                </p>
              )}
              <div className="cli-approval-actions">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !/^[a-fA-F0-9]{12}$/.test(code.trim())}
                  onClick={() => void decide("deny")}
                >
                  Deny
                </Button>
                <Button
                  type="submit"
                  disabled={busy || !/^[a-fA-F0-9]{12}$/.test(code.trim())}
                >
                  {busy ? "Authorising…" : "Approve CLI"}
                </Button>
              </div>
            </form>
          </>
        )}
      </div>
    </section>
  );
}

// @forge:component
// id: workspace_management_ui
// name: Workspace Management
// description: Manage organisations, projects, subscriptions and invitations through
//   the authoritative account API.
// container: container:commercial_browser
// responsibilities:
// - Present explicit membership, billing and CLI authorisation actions.
// @forge:end

// @forge:code
// id: approve_cli_browser
// name: Approve CLI in Browser
// description: Reuse the current Supabase website session, require the terminal code
//   and explicit approve/deny, and never expose CLI secrets in URLs.
// component: component:workspace_management_ui
// symbol: CliAuthorizePage
// @forge:end

// @forge:code
// id: render_workspace_management
// name: Render Workspace Management
// description: Render organization, project, invitation, subscription and CLI-session controls; require
//   explicit confirmation for billing and revocation.
// component: component:workspace_management_ui
// symbol: WorkspacesPage
// @forge:end
