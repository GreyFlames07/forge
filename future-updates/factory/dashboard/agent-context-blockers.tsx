export type AgentContextSummary = {
  context_complete: boolean;
  blockers: { code: string; ref: string; detail: string; stage: string }[];
};

// @forge:code
// id: display_agent_context_blockers
// name: Display agent context blockers
// description: Show unresolved context obligations and keep context completeness
//   separate from verification evidence and maintainer approval.
// component: component:dashboard_deployments_view
// symbol: AgentContextBlockers
// @forge:end
export function AgentContextBlockers({ context }: { context?: AgentContextSummary }) {
  if (!context) return null;
  return (
    <section className="space-y-2 text-sm" aria-label="Agent context obligations">
      <h3 className="font-medium">Agent context</h3>
      <p className="text-muted-foreground">
        {context.context_complete
          ? "Model context is complete. Verification and maintainer approval remain separate."
          : `${context.blockers.length} unresolved context obligations. Acceptance remains blocked.`}
      </p>
      {!!context.blockers.length && (
        <details>
          <summary className="cursor-pointer">Review context blockers</summary>
          <ul className="mt-2 max-h-80 divide-y overflow-auto rounded-sm border">
            {context.blockers.map((blocker, index) => (
              <li key={`${blocker.code}-${blocker.ref}-${index}`} className="space-y-1 p-3">
                <p className="font-medium">{blocker.code.replaceAll("_", " ")} · {blocker.stage}</p>
                {blocker.ref && <p className="break-all text-xs">{blocker.ref}</p>}
                <p className="text-muted-foreground">{blocker.detail}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
