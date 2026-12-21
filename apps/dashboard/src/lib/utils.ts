import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
// @forge:code
// id: dashboard_ui_primitives_classes
// name: Dashboard Ui Primitives Classes
// description: Merge conditional Tailwind class names for shared presentation controls.
// component: component:dashboard_ui_primitives
// verification:
//   required: []
// @forge:end
