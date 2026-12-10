import * as React from "react";
import { cn } from "../lib/cn";

/** Wireframe/loading block. Never used to imply real data. */
export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-white/[0.06]", className)} {...props} />;
}
