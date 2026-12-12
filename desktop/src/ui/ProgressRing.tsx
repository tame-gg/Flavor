import { motion, useReducedMotion } from "motion/react";

export function ProgressRing({ value, total }: { value: number; total: number }) {
  const reduced = useReducedMotion();
  return (
    <span className="relative grid size-24 shrink-0 place-items-center rounded-full bg-card font-semibold tabular-nums">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r="44" fill="none" strokeWidth="7" className="stroke-muted" />
        <motion.circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          initial={reduced ? false : { pathLength: 0 }}
          animate={{ pathLength: total ? value / total : 0 }}
          transition={{ duration: reduced ? 0 : 0.65, ease: "easeOut" }}
          className={value === total ? "stroke-success" : "stroke-primary"}
        />
      </svg>
      <span className="text-2xl tracking-tight">
        {value}
        <span className="text-sm text-muted-foreground"> / {total}</span>
      </span>
    </span>
  );
}
