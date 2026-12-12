import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Copy,
  Grid2X2,
  Info,
  LoaderCircle,
  Pin,
  Route,
  TriangleAlert,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  ConflictType,
  type Conflict,
  type ConflictMember,
  type ListConflictsResponse,
} from "@gen/flavor/v1/conflicts_pb";
import { listConflicts, setDestinationPreference } from "../../lib/api/daemon";
import { errorMessage } from "../../lib/api/errors";
import { useCanMutate, useDaemon } from "../../app/sync/useDaemon";
import { cn } from "@/lib/cn";
import { networkColorIndex, networkColorVar } from "@/lib/networkColor";
import { Alert, AlertDescription, AlertTitle } from "@/ui/alert";
import { NetworkMark } from "../networks/NetworkMark";
import { ToneBadge } from "../networks/StateBadge";
import { providerName } from "../networks/format";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";
import {
  category,
  counts,
  describe,
  filterConflicts,
  groupByKind,
  kindLabel,
  networkCount,
  typeLabel,
  type SeverityFilter,
  type TypeFilter,
} from "./describe";
import { heat, overlapMatrix, shares } from "./overlap";

type Props = {
  onInspect: (destination: string) => void;
  onOpenNetwork: (networkId: string) => void;
  onShowDevice: (networkId: string, nodeId: string) => void;
  canPrefer: boolean;
};

type Pair = [string, string];

type Pending = { id: string; networkId: string; sent: boolean };

const heatTone = ["", "bg-primary/10 text-primary", "bg-primary/20 text-primary", "bg-blue-600 text-white"];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const copy = (text: string) =>
  navigator.clipboard.writeText(text).then(
    () => toast.success(`Copied ${text}`),
    () => toast.error("Could not copy"),
  );

function Swatch({ color }: { color: string }) {
  return <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} aria-hidden="true" />;
}

export function ConflictsPage({ onInspect, onOpenNetwork, onShowDevice, canPrefer }: Props) {
  const { sequence, status, networks } = useDaemon();
  const [data, setData] = useState<ListConflictsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [severity, setSeverity] = useState<SeverityFilter>("all");
  const [type, setType] = useState<TypeFilter>("all");
  const [comparing, setComparing] = useState(false);
  const [pair, setPair] = useState<Pair | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    if (status !== "ready") {
      setPending((p) => (p?.sent ? null : p));
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      setLoading(true);
      listConflicts()
        .then((r) => {
          if (!cancelled) {
            setData(r);
            setError(null);
          }
        })
        .catch((e) => !cancelled && setError(errorMessage(e)))
        .finally(() => {
          if (cancelled) return;
          setLoading(false);
          setPending((p) => (p?.sent ? null : p));
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [sequence, status, attempt]);

  const refocus = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const id = refocus.current;
    if (!id || pending) return;
    refocus.current = null;
    if (!document.activeElement || document.activeElement === document.body) {
      (document.getElementById(`conflict-${id}`) ?? heading.current)?.focus();
    }
  }, [pending]);

  const prefer = async (c: Conflict, networkId: string, name: string) => {
    setPending({ id: c.id, networkId, sent: false });
    try {
      await setDestinationPreference(c.value, networkId);
      setPending({ id: c.id, networkId, sent: true });
      refocus.current = c.id;
      setAttempt((a) => a + 1);
      toast.success(`Flavor now prefers ${name} for ${c.value}`);
    } catch (e) {
      setPending(null);
      toast.error(`Could not prefer ${name}: ${errorMessage(e)}`);
    }
  };

  const colors = useMemo(() => networkColorIndex(networks.values()), [networks]);
  const colorOf = (id: string) => networkColorVar(colors.get(id));
  const nameOf = (id: string) => networks.get(id)?.displayName ?? id;

  const all = data?.conflicts ?? [];
  const n = counts(all);
  const base = filterConflicts(all, severity, type);
  const shown = pair ? base.filter((c) => shares(c, pair[0], pair[1])) : base;
  const clearFilters = () => {
    setSeverity("all");
    setType("all");
    setPair(null);
  };

  const severityOptions: [SeverityFilter, string, number][] = [
    ["all", "All", all.length],
    ["ambiguous", "Ambiguous", n.ambiguous],
    ["expected", "Expected", n.expected],
    ...(canPrefer ? [["resolved", "Resolved", n.resolved] as [SeverityFilter, string, number]] : []),
  ];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 ref={heading} tabIndex={-1} className="outline-none">
            Conflicts
          </h1>
          <p className="text-sm text-muted-foreground">Review shared addresses, names and subnet routes.</p>
        </div>
        <div className="flex items-center gap-3">
          {loading && data && (
            <span role="status" className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
              Updating
            </span>
          )}
          {all.length > 0 && networks.size > 1 && (
            <Popover open={comparing} onOpenChange={setComparing}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="bg-card">
                  <Grid2X2 />
                  Compare networks
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                aria-label="Compare networks"
                className="max-h-(--radix-popover-content-available-height) w-fit max-w-[min(40rem,90vw)] overflow-auto rounded-xl"
              >
                <OverlapMatrix
                  conflicts={base}
                  pair={pair}
                  colorOf={colorOf}
                  onPair={(value) => {
                    setPair(value);
                    setComparing(false);
                  }}
                />
              </PopoverContent>
            </Popover>
          )}
        </div>
      </header>

      {error && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>{data ? "Could not refresh conflicts" : "Could not load conflicts"}</AlertTitle>
          <AlertDescription>
            <p>{error}</p>
            <Button
              size="sm"
              variant="outline"
              className="mt-2 text-foreground"
              disabled={loading}
              onClick={() => {
                heading.current?.focus();
                setAttempt((a) => a + 1);
              }}
            >
              {loading && <LoaderCircle className="animate-spin" aria-hidden="true" />}
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!data ? (
        !error && (
          <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading conflicts">
            <Skeleton className="h-8 w-72" />
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-36 w-full rounded-xl" />
          </div>
        )
      ) : all.length === 0 ? (
        <Card className="items-center gap-2 py-10 text-center">
          <CircleCheck className="size-5 text-success" aria-hidden="true" />
          <p className="text-sm font-medium">Nothing overlaps</p>
          <p className="text-sm text-muted-foreground">Every address and name on your connected networks is unique.</p>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ToggleGroup
              type="single"
              spacing={1}
              className="flex-wrap rounded-lg border bg-card p-1"
              size="sm"
              value={severity}
              onValueChange={(v) => v && setSeverity(v as SeverityFilter)}
              aria-label="Filter by kind"
            >
              {severityOptions.map(([value, label, count]) => (
                <ToggleGroupItem key={value} value={value} aria-label={`${label} ${count}`} className="gap-2 px-3">
                  {label}
                  <span className="text-xs tabular-nums opacity-80">{count}</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Select
              value={String(type)}
              onValueChange={(v) => setType(v === "all" ? "all" : (Number(v) as ConflictType))}
            >
              <SelectTrigger size="sm" aria-label="Conflict type" className="w-40 bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" align="start">
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value={String(ConflictType.ADDRESS_COLLISION)}>Addresses</SelectItem>
                <SelectItem value={String(ConflictType.DNS_NAME_COLLISION)}>DNS names</SelectItem>
                <SelectItem value={String(ConflictType.HOSTNAME_COLLISION)}>Device names</SelectItem>
                <SelectItem value={String(ConflictType.SUBNET_OVERLAP)}>Subnet routes</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {pair && (
            <Button
              size="sm"
              variant="secondary"
              className="max-w-full self-start bg-accent text-primary"
              onClick={() => setPair(null)}
            >
              <span className="sr-only">Clear filter:</span>
              <Swatch color={colorOf(pair[0])} />
              <span className="truncate">{nameOf(pair[0])}</span>
              {pair[0] !== pair[1] && (
                <>
                  <span className="text-muted-foreground">and</span>
                  <Swatch color={colorOf(pair[1])} />
                  <span className="truncate">{nameOf(pair[1])}</span>
                </>
              )}
              <X className="text-muted-foreground" aria-hidden="true" />
            </Button>
          )}
          {shown.length === 0 ? (
            <Card className="items-center gap-3 py-10 text-center">
              <p className="text-sm text-muted-foreground">No conflicts match these filters.</p>
              <Button size="sm" variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            </Card>
          ) : (
            <ul className="flex flex-col gap-3" aria-label="Conflicts">
              {groupByKind(shown)
                .flatMap(([, list]) => list)
                .map((c, i) => (
                  <li key={c.id}>
                    <ConflictCard
                      conflict={c}
                      defaultOpen={i === 0}
                      colors={colors}
                      onInspect={onInspect}
                      onOpenNetwork={onOpenNetwork}
                      onShowDevice={onShowDevice}
                      canPrefer={canPrefer}
                      pending={pending}
                      onPrefer={prefer}
                    />
                  </li>
                ))}
            </ul>
          )}
        </>
      )}

      {data && data.notInspected.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Not checked because {data.notInspected.length === 1 ? "it is" : "they are"} not connected:{" "}
          {data.notInspected.map((x) => x.displayName).join(", ")}.
        </p>
      )}
    </div>
  );
}

function OverlapMatrix({
  conflicts,
  pair,
  onPair,
  colorOf,
}: {
  conflicts: Conflict[];
  pair: Pair | null;
  onPair: (pair: Pair | null) => void;
  colorOf: (id: string) => string;
}) {
  const matrix = overlapMatrix(conflicts);
  const nets = matrix.networks;
  if (!nets.length) return <p className="text-sm text-muted-foreground">No overlaps for these filters.</p>;
  return (
    <section aria-labelledby="overlap-heading" className="flex flex-col gap-2">
      <div className="flex flex-col gap-1">
        <h2 id="overlap-heading" className="text-base font-semibold tracking-tight">
          Overlap between networks
        </h2>
        <p id="overlap-hint" className="text-xs text-muted-foreground">
          Select a count to filter. The diagonal shows overlaps within a network.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-xs" aria-describedby="overlap-hint">
          <thead>
            <tr>
              <td />
              {nets.map((b) => (
                <th key={b.id} scope="col" className="px-1 pb-1 text-left font-medium">
                  <span className="flex max-w-24 items-center gap-1.5" title={b.name}>
                    <Swatch color={colorOf(b.id)} />
                    <span className="truncate">{b.name}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {nets.map((a, i) => (
              <tr key={a.id}>
                <th scope="row" className="sticky left-0 bg-popover pr-3 text-left font-medium">
                  <span className="flex max-w-32 items-center gap-1.5" title={a.name}>
                    <Swatch color={colorOf(a.id)} />
                    <span className="truncate">{a.name}</span>
                  </span>
                </th>
                {nets.map((b, j) => {
                  if (j > i) return <td key={b.id} />;
                  const count = matrix.counts[i][j];
                  const selected =
                    pair !== null && ((pair[0] === a.id && pair[1] === b.id) || (pair[0] === b.id && pair[1] === a.id));
                  const label =
                    i === j
                      ? `${plural(count, "conflict")} inside ${a.name}`
                      : `${plural(count, "conflict")} shared by ${a.name} and ${b.name}`;
                  return (
                    <td key={b.id} className="p-0">
                      {count === 0 ? (
                        <span className="flex h-9 w-full min-w-14 items-center justify-center rounded-md font-mono text-muted-foreground">
                          0
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-pressed={selected}
                          aria-label={label}
                          title={label}
                          onClick={() => onPair(selected ? null : [a.id, b.id])}
                          className={cn(
                            "flex h-9 w-full min-w-14 items-center justify-center rounded-md font-mono text-sm font-medium transition-shadow hover:ring-1 hover:ring-foreground/30 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                            heatTone[heat(count, matrix.max)],
                            selected && "ring-2 ring-foreground hover:ring-2 hover:ring-foreground",
                          )}
                        >
                          {count}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ConflictCard({
  conflict: c,
  defaultOpen,
  colors,
  onInspect,
  onOpenNetwork,
  onShowDevice,
  canPrefer,
  pending,
  onPrefer,
}: {
  conflict: Conflict;
  defaultOpen: boolean;
  colors: Map<string, number>;
  pending: Pending | null;
  onPrefer: (c: Conflict, networkId: string, name: string) => void;
} & Props) {
  const [open, setOpen] = useState(defaultOpen);
  const kind = category(c);
  const preferredName = c.members.find((m) => m.network?.id === c.preferredNetworkId)?.network?.displayName;
  const networks = networkCount(c);
  const subnet = c.type === ConflictType.SUBNET_OVERLAP;
  const target = subnet ? c.sampleAddress : c.value;
  const allowPreference = canPrefer && networks > 1 && !subnet;

  return (
    <Card className="@container gap-0 overflow-hidden p-0">
      <div className="flex items-center gap-3 px-5 py-3 @3xl:py-4">
        <h2 className="min-w-0 flex-1">
          <button
            id={`conflict-${c.id}`}
            aria-expanded={open}
            aria-label={`${c.value} ${kindLabel[kind]}, ${typeLabel[c.type]}, ${plural(networks, "network")}`}
            className="flex w-full items-center gap-3 rounded-md text-left"
            onClick={() => setOpen(!open)}
          >
            <ChevronDown
              className={cn("size-4 shrink-0 text-muted-foreground transition-transform", !open && "-rotate-90")}
            />
            <span className="flex min-w-0 flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-base font-semibold wrap-anywhere">{c.value}</span>
                <ToneBadge tone={kind === "ambiguous" ? "warn" : kind === "resolved" ? "ok" : "neutral"}>
                  {kind === "ambiguous" ? <TriangleAlert /> : kind === "resolved" ? <Check /> : <Info />}
                  {kindLabel[kind]}
                </ToneBadge>
              </span>
              <span className="text-xs text-muted-foreground">
                {typeLabel[c.type]} · {plural(networks, "network")} ·{" "}
                {plural(c.members.length, subnet ? "route" : "device")}
              </span>
            </span>
          </button>
        </h2>
        {target && (
          <Button
            size="sm"
            variant="outline"
            className="bg-card"
            aria-label={`Inspect ${target}`}
            onClick={() => onInspect(target)}
          >
            <Route />
            Inspect{subnet && <span className="hidden font-mono @3xl:inline">{target}</span>}
          </Button>
        )}
      </div>
      {open && (
        <>
          <ul className="divide-y border-t px-5" aria-label={`Devices sharing ${c.value}`}>
            {c.members.map((m) => (
              <MemberRow
                key={`${m.network?.id}:${m.device?.id?.nodeId}:${m.route}`}
                conflict={c}
                member={m}
                index={colors.get(m.network?.id ?? "")}
                canPrefer={allowPreference}
                pending={pending}
                onPrefer={(networkId, name) => onPrefer(c, networkId, name)}
                onOpenNetwork={onOpenNetwork}
                onShowDevice={onShowDevice}
              />
            ))}
          </ul>
          <div className="flex items-start gap-2 border-t bg-muted/50 px-5 py-3 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" />
            <p className="wrap-anywhere">
              {preferredName
                ? `Flavor prefers ${preferredName} for this destination. System routes stay unchanged.`
                : kind === "ambiguous" && allowPreference
                  ? "Choose which network Flavor should use for this destination. System routes stay unchanged."
                  : describe(c)}
            </p>
          </div>
        </>
      )}
    </Card>
  );
}

function MemberRow({
  conflict: c,
  member: m,
  index,
  canPrefer,
  pending,
  onPrefer,
  onOpenNetwork,
  onShowDevice,
}: {
  conflict: Conflict;
  member: ConflictMember;
  index?: number;
  pending: Pending | null;
  onPrefer: (networkId: string, name: string) => void;
} & Omit<Props, "onInspect">) {
  const canMutate = useCanMutate();
  const d = m.device;
  const net = m.network;
  if (!d || !net) return null;
  const name = d.hostname || d.dnsName;
  const preferred = net.id === c.preferredNetworkId;
  const saving = pending?.id === c.id && pending.networkId === net.id;

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3 @3xl:py-4 @xl:grid-cols-[minmax(0,2fr)_auto_minmax(0,3fr)_auto]">
      <button
        className="flex min-w-0 items-center gap-3 rounded-lg text-left hover:text-primary"
        aria-label={`Open ${net.displayName}`}
        onClick={() => onOpenNetwork(net.id)}
      >
        <NetworkMark index={index} />
        <span className="min-w-0">
          <span className="block truncate font-medium" title={net.displayName}>
            {net.displayName}
          </span>
          <span className="block text-xs text-muted-foreground">{providerName(net.provider)}</span>
        </span>
      </button>
      <ArrowRight className="hidden size-4 text-muted-foreground @xl:block" />
      <div className="col-start-1 row-start-2 flex min-w-0 flex-col gap-1 @xl:col-start-auto @xl:row-start-auto">
        <div className="flex min-w-0 items-center gap-2">
          <button
            className="truncate rounded-sm font-medium enabled:hover:text-primary"
            disabled={!d.id?.nodeId}
            title={name}
            aria-label={d.id?.nodeId ? `Show ${name} in Devices` : name}
            onClick={() => d.id && onShowDevice(net.id, d.id.nodeId)}
          >
            {name}
          </button>
          {d.local && <ToneBadge tone="neutral">This device</ToneBadge>}
        </div>
        {m.uniqueName && !m.route && (
          <div className="flex items-center gap-1">
            <span className="truncate font-mono text-xs text-muted-foreground" title={m.uniqueName}>
              {m.uniqueName}
            </span>
            <Button
              size="icon-xs"
              variant="ghost"
              className="-my-1"
              aria-label={`Copy ${m.uniqueName}`}
              onClick={() => void copy(m.uniqueName)}
            >
              <Copy />
            </Button>
          </div>
        )}
        {(m.route || d.addresses.some((ip) => ip !== c.value)) && (
          <span className="truncate font-mono text-xs text-muted-foreground" title={m.route || d.addresses.join(", ")}>
            {m.route || d.addresses.join(", ")}
          </span>
        )}
      </div>
      <div className="col-start-2 row-span-2 row-start-1 flex w-24 justify-end empty:hidden @xl:col-start-auto @xl:row-span-1 @xl:row-start-auto">
        {preferred ? (
          <ToneBadge tone="ok">
            <Check /> Preferred
          </ToneBadge>
        ) : (
          canPrefer && (
            <Button
              size="sm"
              variant="outline"
              className="bg-card"
              disabled={!canMutate || pending !== null}
              aria-busy={saving}
              aria-label={`Prefer ${net.displayName} for ${c.value}`}
              onClick={() => onPrefer(net.id, net.displayName)}
            >
              {saving ? <LoaderCircle className="animate-spin" /> : <Pin />}
              Prefer
            </Button>
          )
        )}
      </div>
    </li>
  );
}
