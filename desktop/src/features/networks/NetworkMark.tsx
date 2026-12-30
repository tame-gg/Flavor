import { Cluster, Compass, Globe, Layers, Molecule, Package, Planet, Star } from "@lunarlabs/canvas-icons/react";
import { networkColorVar } from "@/lib/networkColor";

const marks = [Planet, Layers, Molecule, Package, Compass, Cluster, Globe, Star];

export function NetworkMark({ index }: { index?: number }) {
  const Icon = marks[index ?? marks.length - 1];
  return (
    <span
      aria-hidden="true"
      className="grid size-10 shrink-0 place-items-center rounded-lg bg-current/10"
      style={{ color: networkColorVar(index) }}
    >
      <Icon className="size-5" />
    </span>
  );
}
