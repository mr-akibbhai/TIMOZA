import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { X, Plus, Inbox } from "lucide-react";
import { countdown } from "@timoza/core";
export const cn = (...values: ClassValue[]) => twMerge(clsx(values));
const buttonVariants = cva("button", {
  variants: {
    variant: {
      default: "button-primary",
      secondary: "button-secondary",
      ghost: "button-ghost",
      danger: "button-danger",
    },
    size: { default: "", sm: "button-sm", icon: "button-icon" },
  },
  defaultVariants: { variant: "default", size: "default" },
});
export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> &
    VariantProps<typeof buttonVariants> & { asChild?: boolean }
>(({ className, variant, size, asChild, ...props }, ref) => {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
});
Button.displayName = "Button";
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="modal-overlay" />
        <DialogPrimitive.Content
          className={cn("modal", wide && "modal-wide")}
          aria-describedby={description ? "modal-description" : undefined}
        >
          <div className="modal-heading">
            <div>
              <DialogPrimitive.Title>{title}</DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description id="modal-description">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close dialog">
                <X size={20} />
              </Button>
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
export function Empty({
  title = "A little space for your next big thing",
  text = "Add a task and give your time a little direction.",
  action,
}: {
  title?: string;
  text?: string;
  action?: () => void;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Inbox size={25} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action && (
        <Button variant="secondary" onClick={action}>
          <Plus size={16} />
          Create a task
        </Button>
      )}
    </div>
  );
}
export function Countdown({
  deadline,
  now,
  large = false,
}: {
  deadline: string;
  now: number;
  large?: boolean;
}) {
  const c = countdown(deadline, now);
  return (
    <div
      className={cn(
        "countdown",
        large && "countdown-large",
        c.overdue && "countdown-overdue",
      )}
      aria-label={
        c.overdue
          ? "Overdue"
          : `${c.days} days ${c.hours} hours ${c.minutes} minutes ${c.seconds} seconds remaining`
      }
    >
      {c.overdue ? (
        <span className="expired">Deadline passed</span>
      ) : (
        [
          ["days", c.days],
          ["hrs", c.hours],
          ["min", c.minutes],
          ["sec", c.seconds],
        ].map(([label, value], i) => (
          <React.Fragment key={label}>
            <span className="countdown-unit">
              <strong>{String(value).padStart(2, "0")}</strong>
              <small>{label}</small>
            </span>
            {i < 3 && <span className="countdown-colon">:</span>}
          </React.Fragment>
        ))
      )}
    </div>
  );
}
