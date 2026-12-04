# Forge workspace reference

An isolated Forge model example: project knowledge, architecture review, agent
context and verification retry policies. The root `.forge/` model describes the
shipped product. This teaching fixture is not the dashboard default.

| Area | Executable here | Illustrative only |
| --- | --- | --- |
| Knowledge | Project-scoped reads of real temporary JSON files | Production index lifecycle |
| Change review | Independent approval and optimistic revisions | Durable review UI and workflow |
| Agent context | Deterministic selection of approved project knowledge | Agent invocation |
| Verification | Bounded job acceptance/retry policy | Native runner and artifact adapters |
| Monitoring | Local readiness listener and observation command | Production configuration |

Annotations link Python helpers, structures, filesystem storage and tests to the
model. The logical JSON storage container is not a SQL database server. Authored
knowledge belongs in `.forge/knowledge/`; the JSON example represents a derived
index under `.forge/local/knowledge-index/`. Integration gaps remain unverified.

From the Forge repository root:

```sh
make model-install
packages/model/.venv/bin/forge-model examples/forge_workspace
packages/model/.venv/bin/pytest examples/forge_workspace/tests -q
```

For a connected maintenance journey through installed Forge commands, Git
worktrees, native JSON tickets, replay protection and recovery:

```sh
packages/cli/.venv/bin/forge test --maintenance --json
```

This uses a controlled coding-agent executable by default. Add `-- --live-agent`
to exercise the configured real coding CLI. Policy unit tests are separate evidence.

For optional readiness observation, start
`python3 examples/forge_workspace/scripts/health_service.py`, then run:

```sh
packages/model/.venv/bin/python scripts/track_deployments.py observe \
  --target model --root examples/forge_workspace --environment health_demo
```

The command checks the HTTP/JSON contract and records expiring local evidence.
Stop the listener and repeat to observe failure. No customer data is used.
