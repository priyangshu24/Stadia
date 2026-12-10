import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/cn";

export const buttonVariants = cva(
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-[background,box-shadow,transform,color,border-color] duration-200 ease-out active:translate-y-px disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-pitch text-pitch-ink hover:bg-pitch-strong hover:shadow-[var(--glow-pitch)]",
        volt: "bg-volt text-volt-ink hover:bg-volt-strong hover:shadow-[var(--glow-volt)]",
        secondary: "border border-line-strong bg-surface-2 text-fg hover:border-white/25 hover:bg-surface-3",
        ghost: "text-fg-muted hover:bg-white/5 hover:text-fg",
        glass: "glass text-fg hover:border-white/20",
        danger: "border border-danger/40 bg-danger/10 text-danger hover:bg-danger/20",
      },
      size: {
        sm: "h-8 px-3 text-sm",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-[15px]",
        xl: "h-14 px-8 text-base",
        icon: "size-10",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants>;
export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
