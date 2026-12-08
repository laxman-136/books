"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  confirmTextMatch?: string;
  confirmTextLabel?: string;
  onConfirm: () => void | Promise<void>;
  children?: React.ReactNode;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  loading = false,
  confirmTextMatch,
  confirmTextLabel,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  const [typedConfirm, setTypedConfirm] = React.useState("");

  React.useEffect(() => {
    if (!open) setTypedConfirm("");
  }, [open]);

  const matchRequired = Boolean(confirmTextMatch && confirmTextMatch.length > 0);
  const isMatched = !matchRequired || typedConfirm.trim() === confirmTextMatch?.trim();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        {matchRequired ? (
          <div className="space-y-1.5 rounded-md border border-red-600/20 bg-red-500/5 p-3">
            <Label className="text-xs">
              {confirmTextLabel ?? (
                <>
                  Type <span className="font-semibold text-[var(--text-primary)]">{confirmTextMatch}</span> to confirm
                </>
              )}
            </Label>
            <Input
              autoFocus
              value={typedConfirm}
              onChange={(e) => setTypedConfirm(e.target.value)}
              placeholder={confirmTextMatch}
            />
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            onClick={() => void onConfirm()}
            disabled={loading || !isMatched}
          >
            {loading ? "Processing..." : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
