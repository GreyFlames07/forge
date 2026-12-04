# Model evolution example

Three declared containers cover a knowledge documents application, their JSON metadata store and an independent administrative surface. The import preview intentionally has no annotations, so the model reports partial coverage. These are local example functions, not deployed services or evidence of runtime isolation.

Run the reproducible evolution scenario from the repository root:

```sh
packages/model/.venv/bin/python examples/model_evolution/scenario.py
```

The scenario creates a disposable Git repository, changes a requirement, replaces a code identity, supersedes its decision, resolves the historical endpoint, compares revisions, traces the new implementation and records an explicit justified no-change review. Assertions fail if those contracts break. The original example is never modified. Native example tests remain runnable with pytest.
