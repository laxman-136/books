"use client";

import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const EMPTY_SENTINEL = "__NAGATERRA_EMPTY__";

interface ParsedOption {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

function extractOptions(children: React.ReactNode): ParsedOption[] {
  const result: ParsedOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) {
      const fragProps = child.props as { children?: React.ReactNode };
      result.push(...extractOptions(fragProps.children));
      return;
    }
    if (child.type === "option") {
      const props = child.props as React.OptionHTMLAttributes<HTMLOptionElement>;
      const rawVal = props.value !== undefined ? String(props.value) : String(props.children ?? "");
      result.push({
        value: rawVal === "" ? EMPTY_SENTINEL : rawVal,
        label: props.children,
        disabled: props.disabled,
      });
    }
  });
  return result;
}

export interface SelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "value" | "defaultValue"> {
  value?: string;
  defaultValue?: string;
}

export const Select = React.forwardRef<HTMLButtonElement, SelectProps>(
  ({ className, children, value, defaultValue, onChange, disabled, ...rest }, ref) => {
    const options = React.useMemo(() => extractOptions(children), [children]);

    const encodeValue = (v: string | undefined): string | undefined => {
      if (v === undefined) return undefined;
      if (v === "") {
        return options.some((o) => o.value === EMPTY_SENTINEL) ? EMPTY_SENTINEL : undefined;
      }
      return v;
    };

    const handleValueChange = (nextVal: string) => {
      const decoded = nextVal === EMPTY_SENTINEL ? "" : nextVal;
      if (onChange) {
        const syntheticEvent = {
          target: { value: decoded, name: rest.name ?? "" },
          currentTarget: { value: decoded, name: rest.name ?? "" },
        } as unknown as React.ChangeEvent<HTMLSelectElement>;
        onChange(syntheticEvent);
      }
    };

    return (
      <SelectPrimitive.Root
        value={encodeValue(value)}
        defaultValue={encodeValue(defaultValue)}
        onValueChange={handleValueChange}
        disabled={disabled}
      >
        <SelectPrimitive.Trigger
          ref={ref}
          aria-label={rest["aria-label"]}
          className={cn(
            "flex h-9 w-full min-w-0 max-w-full items-center justify-between gap-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 text-left text-sm text-[var(--text-primary)] shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-gold)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer [&>span]:min-w-0 [&>span]:truncate",
            className
          )}
        >
          <SelectPrimitive.Value placeholder="Select..." />
          <SelectPrimitive.Icon asChild>
            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>

        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={4}
            className="z-50 max-h-72 min-w-[var(--radix-select-trigger-width)] max-w-sm overflow-hidden rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-lg"
          >
            <SelectPrimitive.Viewport className="max-h-72 overflow-y-auto p-1">
              {options.map((opt) => (
                <SelectPrimitive.Item
                  key={opt.value}
                  value={opt.value}
                  disabled={opt.disabled}
                  className="relative flex w-full cursor-pointer select-none items-center rounded-sm py-1.5 pl-7 pr-3 text-sm outline-none hover:bg-[var(--bg-subtle)] focus:bg-[var(--bg-subtle)] data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                >
                  <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                    <SelectPrimitive.ItemIndicator>
                      <Check className="h-3.5 w-3.5 text-[var(--brand-forest)] dark:text-[var(--brand-gold)]" />
                    </SelectPrimitive.ItemIndicator>
                  </span>
                  <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    );
  }
);
Select.displayName = "Select";
