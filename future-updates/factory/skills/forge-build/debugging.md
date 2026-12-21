# Debugging and regression repair

Use for a concrete defect or unexplained test failure. For an active deployed incident, coordinate containment and external state with [devops incident response](../../forge-devops/references/incidents.md).

1. Establish expected versus observed behaviour, affected users/inputs, first known bad revision and reproducibility. Preserve the failing command, redacted output and relevant source/environment identity before changing anything. Separate a code defect from configuration, dependency, data or test-oracle failure.
2. Reduce to the smallest faithful reproduction at the failing boundary. Keep the real dependency when it is implicated; a mocked database cannot reproduce locking or constraint failures. If reproduction is unavailable, state that and gather targeted evidence rather than guessing a fix.
3. Form a falsifiable hypothesis and identify the observation that would confirm or refute it. Follow data/control flow through actual callers and state transitions. Compare a known-good baseline when available; use temporary instrumentation sparingly and keep secrets out of logs.
4. Change one causal factor at a time. Diagnose the root cause rather than adding sleeps, swallowing errors, disabling validation or widening retries. A workaround can be appropriate for urgent containment, but label its limitations and remaining root-cause work.
5. Add a regression test with an independent expected result. Demonstrate failure on the defective behaviour where practical, then verify the fix and neighbouring paths. Avoid asserting only the changed implementation detail.
6. Remove temporary instrumentation and reconcile relevant model/docs. Report root cause, why the fix addresses it, evidence, affected boundaries and residual uncertainty. If a hypothesis fails, use that evidence to select the next one; do not loop through speculative edits without a diagnostic stopping point.

Do not redesign unrelated code during diagnosis. A genuine requirement conflict returns to architect; a faulty oracle returns to test. Preserve customer data and unrelated work when bisecting or using temporary checkouts.
