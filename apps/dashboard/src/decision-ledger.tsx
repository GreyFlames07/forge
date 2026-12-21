import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { Item } from "./data";
import type { DecisionLink } from "./decision-model";

// @forge:code
// id: render_decision_ledger
// name: Inline decision trace ledger
// description: Render motivation, reasoning and affected records with inline context and disabled unresolved endpoints.
// component: component:dashboard_decisions_view
// symbol: DecisionLedger
// verification:
//   required: []
// @forge:end

/** Scan decisions first; open source context only when it is needed. */
export function DecisionLedger({ links, selected, inspect, details }: {
  links: DecisionLink[]; selected?: DecisionLink;
  inspect: (link: DecisionLink, endpoint?: Item) => void;
  details: ReactNode;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const endpoint = (link: DecisionLink, item: Item | undefined, ref: string) => <button
    type="button" className="decision-ledger-endpoint" title={`${item?.kind ?? "Record"}: ${ref}`}
    aria-label={item ? `Inspect ${item.name}` : ref}
    onClick={() => { setExpanded(link.item.id); inspect(link, item); }} disabled={!item}
  >{item?.name ?? (link.supersededBy.length ? "Historical record unavailable" : "Unresolved reference")}</button>;
  return <div className="decision-ledger min-h-0 flex-1 overflow-auto" aria-label="Decision trace ledger">
    <div className="decision-ledger-head sticky top-0 z-10 border-b bg-background px-5 py-3 text-xs text-muted-foreground"><span>Motivation</span><span>Decision</span><span>Affects</span></div>
    {links.map(link => {
      const open = selected?.item.id === link.item.id && expanded === link.item.id;
      return <article key={link.item.id} className="decision-ledger-entry border-b last:border-b-0" aria-label={`Decision ${link.item.name}`}>
        <div className="decision-ledger-chain px-5 py-4">
          <div className="min-w-0"><span className="decision-ledger-mobile-label">Motivation</span>{endpoint(link, link.source, link.from)}</div>
          <button type="button" aria-expanded={open} aria-controls={`decision-details-${link.item.id}`}
            onClick={() => { setExpanded(open ? null : link.item.id); inspect(link); }} className="decision-ledger-choice">
            <span className="flex items-start gap-2"><span className="min-w-0 flex-1 break-words text-sm font-medium">{link.item.name}</span>{open ? <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground"/> : <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground"/>}</span>
            <span className="mt-1 line-clamp-2 break-words text-xs leading-5 text-muted-foreground">{link.item.description || "No reasoning documented."}</span>
            {link.supersededBy.length > 0 && <span className="mt-1 block text-xs text-muted-foreground">Superseded</span>}
          </button>
          <div className="min-w-0"><span className="decision-ledger-mobile-label">Affects</span>{endpoint(link, link.target, link.to)}</div>
        </div>
        {open && <div id={`decision-details-${link.item.id}`} className="decision-ledger-context border-t bg-muted/20 px-5 py-4">{details}</div>}
      </article>;
    })}
  </div>;
}
