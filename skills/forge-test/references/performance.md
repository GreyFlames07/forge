# Performance budgets and verification

## Architect: define the claim

Translate “fast” or “scalable” into a user-visible operation, representative dataset, concurrency/arrival pattern and measurable budget. Choose latency percentiles, throughput, error rate, memory, queue lag or cost only where relevant. Include cold/warm conditions and infrastructure limits. Do not invent numerical targets without evidence or a user decision where the trade-off matters.

Record critical constraints in criteria and supporting test/runbook configuration. Distinguish single-request responsiveness from sustained throughput and resource saturation. Define the acceptable degradation/recovery behaviour and load-test stop conditions before affecting a shared environment.

## Build: measure before optimising

Reproduce the bottleneck with profiling, query plans, request traces or resource measurements at the implicated boundary. Separate application work, network/dependency time, persistence and rendering. Fix the measured cause with the smallest change; caching, parallelism and batching introduce correctness/invalidation/rate-limit trade-offs that need verification. Do not trade away access checks or consistency to improve a benchmark.

## Test: comparable evidence

Run bounded tests against authorised representative infrastructure. Record revision/deployment, hardware/service tier, dataset shape, dependency configuration, warmup, workload and measurement method. Keep before/after conditions comparable and disclose changes. Examine distributions and error rates, not just an average or a fastest run; do not discard failed/slow attempts or count failed requests as successful throughput.

Use a load generator capable of producing the intended workload and check that it is not the bottleneck. Include steady-state, boundary/saturation and recovery scenarios where warranted. Keep unit-level complexity/query-count regressions separate from deployed latency claims. A tiny local fixture does not prove production capacity.

## Devops: protect and observe

Agree resource/cost limits, isolation, monitoring and stop thresholds. Stop when the authorised budget or unacceptable impact is reached. Record scaling, throttling, connection/queue pressure and cleanup. Never load-test an external service or production merely because credentials exist. If representative infrastructure is unavailable, report an unverified budget rather than extrapolating unsupported capacity.

## Performance acceptance checks

For applicable checks record the requirement, enforcement owner, evidence and verified/failed/unverified/not-applicable status with rationale.

| ID | Requirement |
|---|---|
| PERF01 | Important operations have workload- and environment-grounded performance expectations. |
| PERF02 | Caching reduces redundant work without unauthorised, incorrectly scoped or unacceptably stale results; verify invalidation and failure recovery. |
| PERF03 | Verification exercises measured bottlenecks and critical operations using representative data and concurrency. |
| PERF04 | Queries, indexing and connection handling support the agreed workload without unacceptable resource exhaustion or degradation. |
