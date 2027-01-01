import type { SVGProps } from "react";
import { cn } from "@/lib/cn";

export function Spinner({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      aria-hidden="true"
      className={cn("animate-spin motion-reduce:animate-pulse", className)}
      {...props}
    >
      <circle cx="12" cy="12" r="9" strokeDasharray="42 15" />
    </svg>
  );
}
