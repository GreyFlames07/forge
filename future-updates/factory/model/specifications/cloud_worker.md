---
id: cloud_worker_contract
name: Portable cloud worker launch
applies_to:
- container:workbench_cli
- container:dashboard_browser
requirements:
- id: cloud_worker_launch
  name: Launch a client-owned portable cloud worker
  statement: Forge launch cloud packages a Docker runtime and uses the project's deployment authority to provision or reuse its worker, then opens Work over authenticated SSH.
  acceptance_criteria:
  - id: cloud_worker_reuse
    description: Explicit authority observations distinguish absent, running, stopped, pending and unknown resources. Creation intent is durable before provision; repeated launch reuses immutable owned resources, starts stopped resources, rejects ownership changes and never blindly replays uncertain creation.
  - id: cloud_worker_private_access
    description: SSH pins the authority-provided host key, uses a private per-worker client key without agent forwarding, binds only a local loopback port and verifies repository and worker identity before opening Work. The dashboard is not publicly published and cross-origin or foreign Host requests remain rejected.
  - id: cloud_worker_portable_image
    description: Docker image packaging uses installed Forge modules, canonical resources and native agent tools without customer checkout or credential files in the build context. Linux amd64 and arm64 are explicit build targets; provider credentials and image transport belong to the deployment authority.
  - id: cloud_worker_persistent_journey
    description: A connected browser, SSH and deployment-authority journey provisions an owned container, imports only committed project history onto a persistent volume, reads and writes real Work tickets, reconnects and restarts without replacing project changes or identity, and leaves maintenance running after the client connection closes. Local Docker acceptance is labelled separately from a client cloud deployment.
  - id: cloud_checkout_safe_sync
    description: The persistent worker polls the configured origin branch and fast-forwards only a clean idle matching checkout. Dirty files, queued/running/unresolved sessions, held agent leases, worker-only commits, divergence, detached branches and failed fetches never cause reset, stash, forced checkout or lost work. Ticket agents retain independent source candidates under the shared mutation lease. Cloud ticket edits live in private persistent state and do not dirty the source checkout.
  - id: cloud_checkout_visibility
    description: The shared dashboard header exposes the actual served branch and commit and last-fetched sync state on every page, displays pending/failure reasons, supports an explicit same-origin update check and refreshes Work model context when the worker commit changes. Local dashboards report local checkout and cannot auto-update.
  - id: cloud_github_device_login
    description: Cloud launch checks the worker's access to its configured GitHub repository. Missing authentication starts a worker-owned native GitHub CLI device flow and displays the fixed GitHub URL and expiring public code in the client terminal. Interactive clients wait for verified repository access; noninteractive clients return public pending state with clean JSON stdout. Credentials never cross to the client or enter project/image files. Network failures do not silently become authentication failures.
  - id: cloud_github_reconnect
    description: The shared cloud dashboard header displays sign-in-required and expiring device progress and provides Reconnect GitHub through the same-origin protected API on every page. Concurrent requests reuse one native attempt. Denial, timeout, changed remotes and insufficient repository access remain explicit failures; successful authorization configures native Git and resumes guarded synchronization without overwriting worker changes. Local and non-GitHub remotes cannot start the GitHub flow.
  - id: cloud_codex_device_login
    description: Work and launch expose worker-native Codex authentication with a fixed device destination, bounded expiring public code and reconnect action. Duplicate requests share one login; interrupted attempts cannot be reused and native secrets never cross the client transport.
  - id: cloud_task_isolation
    description: Cloud ticket code executes as a dedicated unprivileged identity with private coordinator directories, without coordinator GitHub credentials, the private dashboard socket or a Docker socket. Time/output and process limits bound runs, cancellation stops descendants, restarts retain candidates and never replay interrupted jobs automatically. This is a single-customer worker with outbound network access, not a hostile multi-tenant execution service.
  - id: cloud_ticket_publication
    description: Only a saved ticket delivery permission authorizes coordinator publication. Committed task objects cross into a fresh coordinator repository, baseline ancestry is checked, a generated feature branch is pushed without force, and one draft PR is recorded. Main is never pushed or merged automatically; uncertain publication requires reconciliation.
  - id: cloud_worker_recovery
    description: Operators can inspect actual worker identity, auth and limits; quiesce an owned idle worker for authenticated encrypted backups; restore to a fresh volume without an old worker or client binding after authentication, archive-path, project-identity and queue validation; explicitly activate only an absent Docker target, hold automation until SSH/Work health is verified, and resume a recorded activation without duplicate extraction or allocation; and replace or roll back an immutable runtime while retaining its data and previous container. Real remote-host and GitHub acceptance require explicitly configured targets and account authorization.
---

Worker allocation, local connection records and native authority request IDs are execution
state, not new core architecture record kinds. Authorities own their account/context,
registry transfer, private networking, firewall rules, persistent storage, resource limits,
secret mounts and atomic worker-ID deduplication across client machines. Forge does not
invent provider credentials or quietly fall back to a workstation execution target.
