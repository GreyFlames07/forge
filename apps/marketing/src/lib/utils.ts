import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
// @forge:code
// id: commercial_ui_primitives_classes
// name: Commercial Ui Primitives Classes
// description: Merge conditional Tailwind class names for shared presentation controls.
// component: component:commercial_ui_primitives
// verification:
//   required: []
// @forge:end
