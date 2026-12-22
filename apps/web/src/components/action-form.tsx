"use client";

import { Alert, AlertDescription } from "@cone-labs/design/alert";
import { Button, type ButtonProps } from "@cone-labs/design/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "@cone-labs/design/dialog";
import { toast } from "@cone-labs/design/sonner";
import { useState, useTransition } from "react";
import type { ActionResult } from "@lib/action";

type FormAction = (form: FormData) => Promise<ActionResult>;

/** Runs a server action: errors stay next to the form with what was typed, success is a toast. */
export function ActionForm({
  action,
  submit,
  variant,
  onDone,
  children,
}: {
  action: FormAction;
  submit: string;
  variant?: ButtonProps["variant"];
  onDone?: () => void;
  children?: React.ReactNode;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        start(async () => {
          const result = await action(data);
          setError(result.ok ? null : result.message);
          if (!result.ok) return;
          toast({ type: "success", title: result.message });
          form.reset();
          onDone?.();
        });
      }}
    >
      {children}
      <div aria-live="polite">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </div>
      <Button type="submit" size="lg" variant={variant} loading={pending} className="w-full sm:w-auto">
        {submit}
      </Button>
    </form>
  );
}

type ActionButtonProps = Omit<ButtonProps, "onClick" | "loading"> & {
  action: () => Promise<ActionResult>;
  /** Asked first when the action can't be undone. */
  confirm?: string;
};

export function ActionButton({ action, confirm: question, ...props }: ActionButtonProps) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="lg"
      variant="outline"
      {...props}
      loading={pending}
      onClick={() => {
        if (question && !window.confirm(question)) return;
        start(async () => {
          const result = await action();
          toast({ type: result.ok ? "success" : "error", title: result.message });
        });
      }}
    />
  );
}

/** A button that opens a form in a dialog and closes it once the action succeeds. */
export function FormDialog({
  label,
  title,
  description,
  triggerProps,
  ...form
}: {
  label: React.ReactNode;
  title: string;
  description?: string;
  triggerProps?: ButtonProps;
} & Omit<React.ComponentProps<typeof ActionForm>, "onDone">) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button type="button" size="lg" variant="outline" {...triggerProps} />}>
        {label}
      </DialogTrigger>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="pb-6">
          <ActionForm {...form} onDone={() => setOpen(false)} />
        </div>
      </DialogPopup>
    </Dialog>
  );
}
