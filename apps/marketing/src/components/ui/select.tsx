import { Select as SelectPrimitive } from "radix-ui";
import { Check, ChevronDown, ChevronUp } from "lucide-react";

const emptyValue = "__forge_empty__";

/** A themed, keyboard-accessible single-choice menu. */
export function Select({
  value,
  onValueChange,
  options,
  label,
  disabled = false,
  placeholder = "Choose an Option",
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: { value: string; label: string }[];
  label: string;
  disabled?: boolean;
  placeholder?: string;
}) {
  const selected = options.some((option) => option.value === value);
  return (
    <SelectPrimitive.Root
      value={selected ? value || emptyValue : ""}
      onValueChange={(next) => onValueChange(next === emptyValue ? "" : next)}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        className="forge-select-trigger"
        aria-label={label}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon asChild>
          <ChevronDown aria-hidden="true" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          className="forge-select-content"
          position="popper"
          sideOffset={6}
          collisionPadding={16}
        >
          <SelectPrimitive.ScrollUpButton className="forge-select-scroll">
            <ChevronUp aria-hidden="true" />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport className="forge-select-viewport">
            {options.map((option) => (
              <SelectPrimitive.Item
                className="forge-select-item"
                key={option.value}
                value={option.value || emptyValue}
              >
                <SelectPrimitive.ItemText>
                  {option.label}
                </SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="forge-select-check">
                  <Check aria-hidden="true" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="forge-select-scroll">
            <ChevronDown aria-hidden="true" />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
// @forge:code
// id: commercial_ui_primitives_select
// name: Commercial Ui Primitives Select
// description: Provide the shared select presentation primitive and its exported variants; authorization
//   remains with callers and services.
// component: component:commercial_ui_primitives
// verification:
//   required: []
// @forge:end
