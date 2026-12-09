"use client";

import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { COUNTRY_DIAL_CODES } from "@/lib/constants/countries";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils/cn";

interface PhoneInputProps {
  value: string;
  onChange: (fullPhone: string) => void;
  defaultIso2?: string;
  placeholder?: string;
}

const SORTED_BY_DIAL_LEN = [...COUNTRY_DIAL_CODES].sort(
  (a, b) => b.dialCode.length - a.dialCode.length
);

function parsePhoneValue(value: string, defaultIso2 = "IN"): { iso2: string; national: string } {
  const trimmed = value.trim();
  if (!trimmed) {
    return { iso2: defaultIso2, national: "" };
  }
  const matched = SORTED_BY_DIAL_LEN.find((c) => trimmed.startsWith(c.dialCode));
  if (matched) {
    return {
      iso2: matched.iso2,
      national: trimmed.slice(matched.dialCode.length).trim(),
    };
  }
  return { iso2: defaultIso2, national: trimmed.replace(/^\+/, "") };
}

export function PhoneInput({
  value,
  onChange,
  defaultIso2 = "IN",
  placeholder = "98200 12345",
}: PhoneInputProps) {
  const initial = React.useMemo(() => parsePhoneValue(value, defaultIso2), [value, defaultIso2]);
  const [selectedIso2, setSelectedIso2] = React.useState(initial.iso2);

  React.useEffect(() => {
    if (value.trim()) {
      const parsed = parsePhoneValue(value, defaultIso2);
      setSelectedIso2(parsed.iso2);
    } else {
      setSelectedIso2(defaultIso2);
    }
  }, [value, defaultIso2]);

  const currentCountry =
    COUNTRY_DIAL_CODES.find((c) => c.iso2 === selectedIso2) ?? COUNTRY_DIAL_CODES[0]!;

  const { national } = parsePhoneValue(value, selectedIso2);

  const handleCountryChange = (nextIso2: string) => {
    setSelectedIso2(nextIso2);
    const nextCountry = COUNTRY_DIAL_CODES.find((c) => c.iso2 === nextIso2);
    if (!nextCountry) return;
    if (national) {
      onChange(`${nextCountry.dialCode} ${national}`);
    }
  };

  const handleNumberChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9\s-]/g, "");
    if (!cleaned.trim()) {
      onChange("");
      return;
    }
    onChange(`${currentCountry.dialCode} ${cleaned.trimStart()}`);
  };

  return (
    <div className="flex min-w-0 max-w-full gap-2">
      <SelectPrimitive.Root value={currentCountry.iso2} onValueChange={handleCountryChange}>
        <SelectPrimitive.Trigger
          aria-label="Country calling code"
          className="flex h-9 w-24 shrink-0 items-center justify-between gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)] shadow-2xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-gold)] cursor-pointer"
        >
          <span className="tabular-nums font-medium">{currentCountry.dialCode}</span>
          <SelectPrimitive.Icon asChild>
            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={4}
            className="z-50 max-h-72 w-72 overflow-hidden rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-lg"
          >
            <SelectPrimitive.Viewport className="p-1 max-h-72 overflow-y-auto">
              {COUNTRY_DIAL_CODES.map((c) => (
                <SelectPrimitive.Item
                  key={c.iso2}
                  value={c.iso2}
                  className={cn(
                    "relative flex w-full cursor-pointer select-none items-center rounded-sm py-1.5 pl-7 pr-2 text-xs outline-none hover:bg-[var(--bg-subtle)] focus:bg-[var(--bg-subtle)]"
                  )}
                >
                  <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                    <SelectPrimitive.ItemIndicator>
                      <Check className="h-3.5 w-3.5 text-[var(--brand-forest)] dark:text-[var(--brand-gold)]" />
                    </SelectPrimitive.ItemIndicator>
                  </span>
                  <SelectPrimitive.ItemText>
                    <span className="font-mono font-medium">{c.dialCode}</span> — {c.name}
                  </SelectPrimitive.ItemText>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>

      <Input
        type="tel"
        inputMode="tel"
        maxLength={16}
        className="min-w-0 flex-1"
        placeholder={placeholder}
        value={national}
        onChange={(e) => handleNumberChange(e.target.value)}
      />
    </div>
  );
}
