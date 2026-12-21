import * as React from "react";
import { cn } from "@/lib/utils";
import { Label as LabelPrimitive } from "radix-ui";

function Label({
  className,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Label };
// @forge:code
// id: commercial_ui_primitives_label
// name: Commercial Ui Primitives Label
// description: Provide the shared label presentation primitive and its exported variants; authorization
//   remains with callers and services.
// component: component:commercial_ui_primitives
// verification:
//   required: []
//   exceptions:
//   - type: unit.negative
//     reason: This record renders fixed or caller-supplied presentation without a validation or
//       rejection contract. Content/semantics are tested; access decisions and invalid-domain input
//       belong to callers.
//     owner: Forge maintainers
//     review_condition: The record gains input validation, permission logic, external I/O or a failure
//       branch.
// @forge:end
