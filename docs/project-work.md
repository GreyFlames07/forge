# Project work

> **Local MVP:** Cloud dashboard and remote connector functionality are deferred in `future-updates/cloud-dashboard`; the cloud sections below are historical design context.

Forge provides one **Work** page around the architecture model and the
user's installed Codex or Claude Code CLI. Overview links to it. Tickets have
stable acceptance IDs, model references, test commands, branches and optional PR
links. Testing & validation also displays ticket evidence. No coding provider is
called merely by opening the dashboard.

## Local use

Run `forge launch --local`. Create a ticket, add acceptance criteria, save it as
ready, choose the installed agent, and select Start agent. The native CLI keeps its
own authentication, configured permissions and reasoning loop. Forge does not
supply bypass flags. If the native harness cannot approve a necessary action in
noninteractive mode, inspect the native session and resume in that harness.

One checkout lock covers local and cloud launches. Requests are durably claimed
once; a disconnected or interrupted supervisor is shown as unknown, never silently
reexecuted. Use Reconcile session only after checking that the local agent is no
longer working. It does not terminate an agent. Native logs and prompts are private
under `.forge/local/agent-sessions/REQUEST_ID/`. A completed process means review is
needed, not that the ticket passed or was deployed. Ticket status remains explicit.

Tickets are plain JSON documents in `.forge/tickets/TICKET_ID.json`, matching the
canonical ticket schema. `forge init` creates the tickets directory and preserves
existing records when repeated; private runtime folders are created on first use.
They are suitable for Git and direct agent/editor use.
Dashboard revisions are content fingerprints, so direct edits also invalidate stale
saves. Cloud tickets are read from `.forge/tickets/` at the selected GitHub branch
head. Saving a ticket in the cloud creates a commit on that branch and requires the
user token and installed GitHub App to have repository contents write access; branch
protection can reject direct writes. The saved blob SHA prevents a concurrent edit
from being silently overwritten. The UI labels the target branch before saving.
Refreshes walk only the relevant Git trees and reuse cached unchanged ticket blobs.

Local files reflect the working tree; GitHub reflects committed branch files. Use the
normal Git fetch/pull and commit/push workflow to exchange changes. The connector
refuses to overwrite a differing local ticket, so reconcile it before a launch. Existing
cloud-only ticket files need to be copied to the selected branch before upgrading; the
service checks they match before preserving sessions, evidence and request records in
branch-scoped storage. It retains the original cloud files and refuses migration with
active sessions or differing tickets. Drain old connector outboxes before changing to
an explicit branch. Different branches have independent runtime histories.

## Work workspace and completion review

Work defaults to a shared queue for requested tickets, maintenance incidents and retained proposals.
Filters prioritize Needs attention, Working, Ready for review and Watching recovery, with Backlog
and Completed also available. Failed/unknown agents and declared-done tickets with incomplete
verification remain actionable. An incident and its retained proposal share one queue entry;
imported reviews remain labelled separately. Selection and detail tabs are shareable URL state.

Select work to inspect Activity, Changes, Evidence and Impact. Ticket details preserve the existing
editor, acceptance criteria, native agent launch and session reconciliation. Incident activity uses
its own diagnostic events; retained proposal review preserves exact diffs, reports and architecture
obligations. Maintenance settings retains runner status and compare-and-swap verification mode
controls. Errors in maintenance loading do not hide tickets. Runner liveness and observation
recovery never imply production recovery or authorise a release.

Deployments remains separate. Old Project management, Maintenance and deployment-maintenance
proposal links resolve to Work. This consolidation adds no cloud worker connection or new
merge/deployment controls. Work is intended to become cloud-only. Its current local adapter
is transitional implementation and validation support, not a permanent local/cloud mode.

## Cloud launch

The entry point is `forge launch cloud`. It resolves the
project's configured client-cloud worker, provisions it when absent, otherwise reuses
it, establishes a secure connection and opens Work in the browser. Initial setup must
establish the cloud account, region, resource scope and authentication before provisioning;
the deployment authority implements provider-specific lifecycle, image transport and authentication.

An existing stopped worker should be started and reused. An unreachable worker, denied
access or uncertain provisioning result must be reconciled rather than treated as proof
that the worker is absent. Repeated launches must not create duplicate workers. Closing
the CLI/browser connection leaves the persistent worker and maintenance running.

The cloud worker hosts Work and its execution state. A local browser connection does not
make Work a local execution mode. The portable Docker/SSH implementation delegates provisioning to the project-owned authority;
client cloud-provider acceptance remains separate from isolated local Docker acceptance.

## Optional planning views

The optional ticket Board view retains Backlog, Ready, In progress, In review,
Done, Blocked and Cancelled columns. Search and status filters also apply to its
list view. Change a ticket's Status and save to move it between columns. Agent
completion never moves a ticket automatically.

Each card shows the latest agent state and the current acceptance-check count.
Opening a ticket puts its review summary and unit/deployed E2E evidence first.
A declared Done ticket with missing or stale checks explicitly remains unverified.
Checks passed means evidence matches every criterion in both layers at the displayed
clean revision; implementation review and delivery still need human assessment.
The page refreshes evidence alongside work state, so newly attached reports appear
without closing the ticket. Unsaved edits are identified as separate from saved-ticket
evidence. Board changes do not add a new agent orchestrator or completion authority.

## Cloud connector

In the matching local repository, run:

```sh
forge agent connect --url https://dashboard.example.com \
  --repository OWNER/REPO --branch TICKET_BRANCH --name workstation --token-stdin
```

Supply a GitHub user token through stdin, not an argument. Its account must match
the dashboard account and have access to the repository. The token stays in process
memory. This foreground connector checks every five seconds, registers its name,
claims explicit requests and reports process state. Stop it with Ctrl-C when it is
idle. It uses an outbound HTTPS connection; no workstation listener is exposed.
Terminal reports and evidence awaiting delivery remain in a private local outbox and are replayed idempotently on reconnect. Temporary heartbeat failures do not terminate the agent. Expired/revoked credentials fail closed. Restart explicitly after correcting access.
The configured repository must match the checkout's GitHub `origin`.

In the cloud page choose that connector and Start agent. Offline requests remain
queued. Authorization is checked against GitHub on every request. GitHub remains
responsible for checks, review, merge and deployment; Forge displays linked PR
state and checks on explicit refresh. No webhook infrastructure is required.

## Evidence

Use normal native tests and the existing `forge evidence import DIRECTORY` result
contract. Then link the validated run:

```sh
forge work evidence --ticket WORK-123 --run RUN_ID --layer unit
forge work evidence --ticket WORK-123 --run E2E_RUN_ID --layer e2e \
  --deployed-sha TESTED_COMMIT --substitute 'payment provider sandbox'
```

Native test `criteria` mappings use the ticket acceptance IDs. For imported results,
explicit `source_clean: true` is a producer declaration that the tested commit was
clean; absent clean-source information remains unverified. Supply the actual tested
SHA and working-tree fingerprint, never the current checkout's identity by inference.
E2E needs a named environment and deployed revision equal to the tested commit.
Artifact hashes are rechecked when linking. The connector uploads normalized
metadata after the session; raw report files and agent logs remain local.

The dashboard evaluates the latest complete report per layer and configured E2E
environment against the ticket verification intent and displayed model commit. Status, priority and PR-link changes do not invalidate evidence; acceptance, context or test-plan changes do. Skipped cases
are incomplete; substituted dependencies are visible. Dirty displayed source is
stale. An old failure is not combined with a later passing report, and convenient
passing cases are not combined across unrelated runs. Reports are producer evidence,
not independent proof that the stated deployment exists.

## Current branch cache

The hosted backend stores one current model per repository/branch in `FORGE_DATA_DIR`
(default `~/.forge-cloud`; `/data` in the image). Mount a persistent private volume.
It retains current relevant source blobs and annotation parse results, not model
history or old revisions. Treat the volume as private repository data; removing it
clears cached models and cloud work history. Back it up according to customer policy.

Each model load/refresh authorizes the branch and resolves its head. An unchanged
head reuses the stored model. A changed head reads Git tree hashes, fetches only
changed relevant blobs, handles deletions, reassembles and revalidates the model,
and commits atomically. Engine/schema changes invalidate parsed/model caches.
Referenced contract documents are fetched even outside configured source roots.
Truncated recursive trees fall back to subtree traversal. Inputs retain the engine's
2 MB per-file limit and cloud limits of 20,000 selected files / 128 MB input bytes.

While the cloud dashboard is visible, it checks the branch head every minute and when the tab returns to the foreground. Only a changed SHA triggers model retrieval. Load and explicit refresh also check the head; no webhook subscription is needed. Automatic model updates preserve an open ticket editor. Deployment topology currently requires one shared local
filesystem for the model database and file locks; independent replicas need a
coordinated storage design before scaling out. No production deployment is performed by this feature.


GitHub role authorization uses the user's repository role through the
[repository permission API](https://docs.github.com/en/rest/collaborators/collaborators#get-repository-permissions-for-a-user),
The dashboard App also needs contents write access for cloud ticket saves. Existing
installations must approve the applicable contents, PR, checks and status permissions.


## Agent activity viewer

Each ticket shows an Agent activity panel for its latest launch, with older sessions
available to select. Local activity refreshes every three seconds while a session
is queued, running or has lost its heartbeat. Completed sessions remain inspectable.
Messages appear newest first; command output expands on demand. Collapsing the panel
stops its activity polling. Read failures preserve and label the last retrieved output.

The viewer reads only registered local launch logs, keeps at most 100 events from
the last 1 MiB, and limits each displayed field to 6,000 characters. It excludes
prompt and reasoning protocol records and redacts common credential assignments;
redaction is best effort, so native logs and displayed command output remain private
project data. No HTML or terminal escape sequences are executed. Claude launches
use native stream-json output so completed assistant/tool events arrive during a run.

Cloud dashboards show connector-reported lifecycle status and the latest heartbeat.
Detailed native logs are not uploaded; inspect `.forge/local/agent-sessions/` on the
executing machine. This is a read-only activity viewer, not an interactive terminal
or a separate agent orchestration service.


## File storage and migration

| Record | Local path |
| --- | --- |
| Ticket | `.forge/tickets/TICKET_ID.json` |
| Agent session metadata, prompt and output | `.forge/local/agent-sessions/REQUEST_ID/` |
| Run metadata and native artifacts | `.forge/local/runs/RUN_ID/` (`run.json` holds metadata) |
| Ticket evidence links | `.forge/local/work/evidence/*.json` |
| Connector heartbeats | `.forge/local/work/connectors/*.json` |
| Agent request reservations | `.forge/local/work/requests/*.json` |
| Script request reservations | `.forge/local/run-requests/*.json` |

Completed run/session directories can be copied or moved to another file store.
Keep their request reservations locally: these prevent replay of an archived request.
A script request whose results were moved reports that its run is archived; an agent
request retains its original identity without creating a second session. Ticket
linked evidence can be archived separately, together with the native run it references.
Never move active directories or delete lock files while processes are running.
The storage backend expects a local/shared POSIX filesystem with working advisory
locks and atomic rename; object stores are archive destinations, not live backends.

Upgrade with old dashboards, CLI supervisors and connectors stopped. Finish active
runs or reconcile them in the old version first; migration refuses active records.
The first new access exports existing SQLite records under a lock, verifies conflicting
destination files and writes a completion marker only after all records are present.
Interrupted migration resumes; differing files cause an error rather than overwrites.
Original databases are retained unchanged for recovery and are never written by the
new runtime. Do not run old and new writers together. After cutover, rollback requires
exporting newer file records; restoring an old database alone would lose later work.

Active local Forge ticket, session and maintenance records use JSON files. SQLite
imports in active CLI code are confined to the read-only migration adapter.
The earlier cloud cache and GitHub ticket architecture is deferred under
`future-updates/`; it does not describe the current local runtime.
