import type { ReactNode } from "react";
import type { NetworkConnectionState } from "@gen/flavor/v1/common_pb";
import { stateLabel } from "@/lib/networkState";
import { Badge } from "@/ui/badge";
import { stateTone, type Tone } from "./format";

const toneClass: Record<Tone, string> = {
  ok: "bg-success/10 text-success",
  warn: "bg-warning/10 text-warning",
  danger: "bg-destructive/10 text-destructive",
  info: "bg-primary/10 text-primary",
  neutral: "bg-muted text-muted-foreground",
};

export function ToneBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <Badge variant="secondary" className={toneClass[tone]}>
      {children}
    </Badge>
  );
}

export function StateBadge({ state }: { state: NetworkConnectionState }) {
  return (
    <ToneBadge tone={stateTone(state)}>
      <span className="size-1.5 rounded-full bg-current" />
      {stateLabel(state)}
    </ToneBadge>
  );
}
