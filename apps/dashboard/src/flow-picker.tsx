import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandEmpty, CommandItem } from "@/components/ui/command";

interface FlowOption { id: string; name: string; detail?: string }
// @forge:code
// id: select_container_flow
// name: Select Container Flow
// description: Search crawled flows in a bounded keyboard-accessible picker.
// component: component:dashboard_system_context
// symbol: FlowPicker
// verification:
//   required: []
// @forge:end
export function FlowPicker({ flows, value, onChange, label = "Container flow", allowClear = true, searchLabel, emptyLabel, headerControl }: {
  headerControl?: string;
  label?: string;
  searchLabel?: string;
  emptyLabel?: string;
  allowClear?: boolean;
  flows: FlowOption[];
  value?: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <Button data-header-control={headerControl} variant="outline" role="combobox" aria-label={label}
        aria-expanded={open} disabled={!flows.length}
        className="w-full justify-between gap-2 font-normal sm:w-56">
        <span className="truncate">{flows.find((flow) => flow.id === value)?.name ?? (allowClear ? (flows.length ? "No flow selected" : "No flows documented") : "No containers documented")}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" className="max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-2rem)] overflow-hidden p-0 shadow-none">
      <Command className="h-auto max-h-[var(--radix-popover-content-available-height)]" label={searchLabel ?? (allowClear ? "Search flows" : "Search containers")} loop defaultValue={value || "__none__"}
        filter={(id, search, keywords) => {
          const text = [id, ...(keywords ?? [])].join(" ").toLowerCase();
          return search.toLowerCase().trim().split(/\s+/).every((term) => text.includes(term)) ? 1 : 0;
        }}>
        <CommandInput aria-label={searchLabel ?? (allowClear ? "Search flows" : "Search containers")} placeholder={searchLabel ? `${searchLabel}…` : allowClear ? "Search flows…" : "Search containers…"} />
        <CommandList label={label} className="min-h-0 p-1">
          <CommandEmpty>{emptyLabel ?? (allowClear ? "No flows found." : "No containers found.")}</CommandEmpty>
          {allowClear && <CommandItem value="__none__" keywords={["No flow", "Hide arrows"]}
            onSelect={() => { onChange(""); setOpen(false); }}>
            <Check className={`size-4 shrink-0 ${!value ? "opacity-100" : "opacity-0"}`} />
            No flow
          </CommandItem>}
          {flows.map((flow) => (
            <CommandItem key={flow.id} value={flow.id} keywords={[flow.name]}
              onSelect={() => { onChange(flow.id); setOpen(false); }}>
              <Check className={`size-4 shrink-0 ${value === flow.id ? "opacity-100" : "opacity-0"}`} />
              <span className="min-w-0 truncate" title={flow.name}>{flow.name}</span>
              {flow.detail && <span className="ml-auto shrink-0 text-xs text-muted-foreground">{flow.detail}</span>}
            </CommandItem>
          ))}
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>;
}
