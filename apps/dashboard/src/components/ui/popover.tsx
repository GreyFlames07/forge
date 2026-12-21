import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

const Popover = PopoverPrimitive.Root;
const PopoverTrigger = PopoverPrimitive.Trigger;

function PopoverContent({ className, align = "center", sideOffset = 4, ...props }: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content align={align} sideOffset={sideOffset}
      className={cn("z-50 w-72 rounded-md border bg-popover p-4 text-popover-foreground outline-none", className)}
      {...props} />
  </PopoverPrimitive.Portal>;
}
export { Popover, PopoverTrigger, PopoverContent };
// @forge:code
// id: dashboard_ui_primitives_popover
// name: Dashboard Ui Primitives Popover
// description: Provide the shared popover presentation primitive and its exported variants; authorization
//   remains with callers and services.
// component: component:dashboard_ui_primitives
// verification:
//   required: []
// @forge:end
