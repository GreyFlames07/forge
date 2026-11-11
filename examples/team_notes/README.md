# Team Notes: complete model example

This repository-shaped example is the dashboard's default crawler input. The UI
fetches the Forge crawler's merged snapshot. Its actors, containers, flows and
external dependencies are authored here, not hardcoded in React.

## Model coverage

| Layer | Contents |
| --- | --- |
| C1 | Team Notes; Member, Editor, Reviewer and Digest scheduler; external identity, mail and archive systems |
| C2 | Web client, Application, Delivery worker and Database; local versus illustrative deployment arrangements |
| Container flows | Read, sign in, save draft, submit review, review, publish, daily digest and archive export |
| C3 | Note repository, Publication policy, Delivery policy and Digest policy, extracted from source comments |
| C4 | Executable read, request validation, publication transition, digest selection and delivery-attempt helpers |
| Data | Note, Publication, Review decision, Delivery job, Session and Archive reference; four source-owned structures and the SQLite note-table mapping |
| Requirements | Access isolation, publication/review, delivery reliability and identity/transport boundaries |
| Decisions | Scoped reads, independent review, bounded retries, scoped digests, external identity/archive, a target transactional outbox and local SQLite |
| Knowledge | Scope map, glossary, isolation explanation, delivery recovery, backup/restore and verification map |

## What actually runs

Local tests execute organization-scoped SQLite reads, parallel identifier checks,
publication lifecycle policy, independent approval, optimistic revision checks,
digest filtering and a bounded delivery-attempt policy. Tests use in-memory data
and make no network calls. Source comments map native tests to the criteria they
actually exercise; results are never invented in authored criteria.

The browser client, API transport, production identity verification, durable
publication/review/session/outbox storage, scheduler, SMTP and WebDAV adapters
are **target design**, not implemented integrations. Central descriptions and
flow descriptions identify this distinction. No deployment is claimed. The
SQLite note table is the only implemented persistence mapping; planned entities
are not given fake source-owned storage records.

Five integration criteria intentionally lack mapped tests: atomic outbox commit,
export idempotency, invalid-token rejection, membership revocation and diagnostic
redaction. The crawler reports those gaps. Local policy tests cannot verify them.

## Run and inspect

From the Forge repository root:

```sh
make model-install
packages/model/.venv/bin/forge-model examples/team_notes
packages/model/.venv/bin/pytest examples/team_notes/tests -q
make dashboard-check
```

The dashboard defaults to this project. `Refresh model` reruns the crawler in
development. Production static builds contain a build-time snapshot. Set
`FORGE_MODEL_ROOT` on the dashboard server to inspect a different project.

Architecture shows the full context. Double-click Team Notes to inspect its
containers and the external systems referenced by their flows. External systems
remain outside the owned system boundary. C3/C4 stay beside source; central YAML
does not pretend unimplemented adapters are implemented components.

## Useful traces

- `requirement:tenant_isolation` → `decision:scope_note_reads` → `code:fetch_note`.
- `requirement:independent_review` → `decision:independent_approval` → `code:transition_note`.
- `flow:submit_review` → Application → Database → Delivery worker → Mail delivery.
- `flow:daily_digest` branches to accepted or retry after external mail submission.
- `entity:publication` → `data_structure:publication_record` → `component:publication_policy`.
- `criterion:retry_limit` ← test-owned `verifies` link from `test_case:delivery_retry_test`.

The example is deliberately generic and carries no real users, credentials,
recipient addresses, customer data or external endpoints under our control.
Public documentation URLs describe protocols only; crawling never fetches them.

## Executable monitoring example

The `health_demo` deployment on Application is a separate readiness demonstration,
not the planned business API. From the Forge repository root, prepare dependencies
with `make model-install`, then start the listener in one terminal:

```sh
python3 examples/team_notes/scripts/health_service.py
```

In another terminal, run the deployment verification gate:

```sh
packages/model/.venv/bin/python scripts/track_deployments.py observe \
  --target model --root examples/team_notes --environment health_demo
```

The command exits zero only when all declared checks pass. It checks HTTP 200 and
both expected JSON values; a generic HTML fallback is a failure. Evidence is written
under `examples/team_notes/.forge/local/deployments/` with configuration fingerprints,
observer identity, durations and a 60-second expiry. Stop the listener with Ctrl-C;
repeat observation to see a failed check and nonzero exit. No daemon or schedule is
installed. A deployment workflow should run this command after launching the service
and stop promotion on failure. The repository's tracked local deploy script already
runs declared checks before reporting success.
