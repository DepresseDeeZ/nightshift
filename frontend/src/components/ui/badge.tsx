import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-border bg-secondary text-foreground",
        secondary: "border-border bg-muted text-muted-foreground",
        outline: "border-border bg-transparent text-muted-foreground",
        critical:
          "border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-400",
        high:
          "border-orange-500/35 bg-orange-500/12 text-orange-700 dark:text-[#E78A53]",
        medium:
          "border-zinc-500/35 bg-zinc-500/12 text-zinc-700 dark:text-zinc-300",
        low: "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
        success:
          "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
