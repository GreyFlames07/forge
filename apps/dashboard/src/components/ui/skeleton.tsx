import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-md bg-accent", className)}
      {...props}
    />
  );
}

export { Skeleton };

// @forge:code
// id: dashboard_ui_primitives_skeleton
// name: Dashboard Ui Primitives Skeleton
// description: Provide the shared skeleton presentation primitive and its exported variants; authorization
//   remains with callers and services.
// component: component:dashboard_ui_primitives
// @forge:end
