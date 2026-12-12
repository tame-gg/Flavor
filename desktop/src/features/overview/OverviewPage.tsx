import { useEffect, useMemo, useState } from "react";
import { Bell, BriefcaseBusiness, ChevronRight, CircleAlert, Loader2, Monitor, Plus } from "lucide-react";
import { useAction } from "../../app/useAction";
import { toast } from "sonner";
import { Capability, NetworkConnectionState as S } from "@gen/flavor/v1/common_pb";
import { ConflictSeverity } from "@gen/flavor/v1/conflicts_pb";
import type { Network } from "@gen/flavor/v1/network_pb";
import { Globe } from "@/ui/Globe";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/popover";
import { useCanMutate, useDaemon } from "../../app/sync/useDaemon";
import { connectNetwork, disconnectNetwork, listConflicts, openAuthUrl } from "../../lib/api/daemon";
import { errorMessage } from "../../lib/api/errors";
import { networkColorIndex, networkColorVar } from "@/lib/networkColor";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { Switch } from "@/ui/switch";
import { StateBadge } from "../networks/StateBadge";
import { NetworkMark } from "../networks/NetworkMark";
import { isActive, isLive, providerName } from "../networks/format";
import type { Sample } from "../traffic/chart";
import { Sparkline } from "../traffic/Sparkline";
import { ThroughputChart } from "../traffic/ThroughputChart";
import { useTraffic } from "../traffic/useTraffic";
import { summarize, type NeedsYou } from "./summary";

type Props = {
  onWorkspaces: () => void;
  onNetworks: () => void;
  onDevices: () => void;
  onOpenNetwork: (id: string) => void;
  onConflicts: () => void;
  onAddNetwork: () => void;
};

export function OverviewPage({ onWorkspaces, onNetworks, onDevices, onOpenNetwork, onConflicts, onAddNetwork }: Props) {
  const { networks, devices, workspaces, activeWorkspaceId, sequence, status, info } = useDaemon();
  const [ambiguous, setAmbiguous] = useState(0);
  const canConflicts = info?.capabilities.includes(Capability.CONFLICT_CENTER) ?? false;

  useEffect(() => {
    if (status !== "ready" || !canConflicts) return;
    let cancelled = false;
    const t = setTimeout(() => {
      listConflicts()
        .then(
          (r) =>
            !cancelled && setAmbiguous(r.conflicts.filter((c) => c.severity === ConflictSeverity.AMBIGUOUS).length),
        )
        .catch(() => {});
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [sequence, status, canConflicts]);

  const overview = useMemo(
    () => summarize(networks.values(), devices.values(), ambiguous),
    [networks, devices, ambiguous],
  );
  const colors = useMemo(() => networkColorIndex(networks.values()), [networks]);
  const sorted = [...networks.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
  const canMutate = useCanMutate();
  const traffic = useTraffic();
  const workspace = workspaces.get(activeWorkspaceId);

  const runNeed = (item: NeedsYou) => {
    if (item.action === "conflicts") return onConflicts();
    const n = item.networkId ? networks.get(item.networkId) : undefined;
    if (item.action === "sign-in" && n?.authentication?.flowId) {
      openAuthUrl(n.id, n.authentication.flowId).catch((e) => toast.error(errorMessage(e)));
      return;
    }
    if (item.networkId) onOpenNetwork(item.networkId);
  };

  const chart = traffic && overview.connected > 0;
  return (
    <div>
      <section className="sky dashboard-sky" aria-label="Network overview">
        <div className="relative mx-auto flex min-h-[272px] max-w-7xl flex-col items-start justify-center gap-5 px-5 pb-10 lg:px-10">
          <Globe />
          <div className="flex items-center gap-3 text-sm text-blue-100">
            {workspace && (
              <button
                className="flex max-w-48 items-center gap-2 rounded hover:text-white focus-visible:outline-white"
                onClick={onWorkspaces}
              >
                <BriefcaseBusiness className="size-4" />
                <span className="truncate">{workspace.name}</span>
                <ChevronRight className="size-3" />
              </button>
            )}
            <button
              className="flex items-center gap-2 rounded hover:text-white focus-visible:outline-white"
              onClick={onDevices}
            >
              <Monitor className="size-4" />
              {status === "ready"
                ? `${overview.devicesOnline} of ${overview.devicesTotal} devices online`
                : "Last known devices"}
            </button>
          </div>
          <h1 className="text-[clamp(1.75rem,3.7vw,3rem)] leading-tight font-semibold tracking-[-0.05em]">
            {status === "unavailable" ? "Daemon offline" : overview.headline}
          </h1>
          <div className="flex items-center gap-3">
            <Button
              className="bg-white bg-none text-blue-950 hover:bg-blue-50"
              disabled={!canMutate}
              onClick={onAddNetwork}
            >
              <Plus /> Add network
            </Button>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white dark:border-white/20 dark:bg-white/10"
                  aria-label={`Notifications (${overview.needsYou.length})`}
                >
                  <Bell className="size-[18px]" />
                  {overview.needsYou.length > 0
                    ? `${overview.needsYou.length} alert${overview.needsYou.length === 1 ? "" : "s"}`
                    : "No alerts"}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="max-h-96 w-96 overflow-auto rounded-xl p-0"
                aria-label="Notifications"
              >
                <h2 className="px-4 py-3 font-semibold">Notifications</h2>
                {overview.needsYou.length === 0 && (
                  <p className="px-4 pb-4 text-muted-foreground">Nothing needs your attention.</p>
                )}
                {overview.needsYou.map((item) => (
                  <button
                    key={item.key}
                    disabled={!canMutate && item.action === "sign-in"}
                    onClick={() => runNeed(item)}
                    className="flex w-full items-center gap-3 border-t p-4 text-left transition-colors hover:bg-muted"
                  >
                    <CircleAlert
                      className={item.tone === "danger" ? "size-4 text-destructive" : "size-4 text-warning"}
                    />
                    <span className="min-w-0 flex-1 wrap-anywhere">
                      <strong className="block font-medium">{item.title}</strong>
                      <span className="text-xs text-muted-foreground">{item.detail}</span>
                    </span>
                    <span className="text-xs font-medium text-primary">
                      {item.action === "sign-in" ? "Sign in" : item.action === "conflicts" ? "Review" : "Open"}
                    </span>
                  </button>
                ))}
              </PopoverContent>
            </Popover>
          </div>
        </div>
      </section>
      <div className="relative mx-auto -mt-9 max-w-7xl px-5 pb-8 lg:px-10">
        <div className={chart ? "grid items-start gap-5 @2xl:grid-cols-2 @4xl:grid-cols-[1.1fr_1fr]" : ""}>
          <Card spotlight="var(--ui-net-1)" className="@container/list min-w-0 gap-0 overflow-hidden py-0">
            <div className="flex h-16 items-center justify-between px-5">
              <h2 className="text-base font-semibold tracking-tight">Networks</h2>
              <Button variant="link" size="sm" className="gap-1 px-0 text-xs" onClick={onNetworks}>
                View all <ChevronRight />
              </Button>
            </div>
            {sorted.length === 0 && (
              <p className="px-5 pb-6 text-muted-foreground">Add a Tailscale or Headscale network to get started.</p>
            )}
            {sorted.map((n) => {
              const peers = [...devices.values()].filter((d) => d.id?.networkId === n.id && !d.local);
              return (
                <NetworkRow
                  key={n.id}
                  network={n}
                  index={colors.get(n.id)}
                  online={peers.filter((d) => d.online).length}
                  total={peers.length}
                  exitNode={peers.find((d) => d.exitNode)?.hostname}
                  samples={traffic?.get(n.id)}
                  onOpen={() => onOpenNetwork(n.id)}
                />
              );
            })}
          </Card>
          {chart && (
            <Card className="row-start-1 min-w-0 gap-0 py-0">
              <ThroughputChart
                title="Traffic"
                series={sorted
                  .filter((n) => isLive(n.state))
                  .map((n) => ({
                    id: n.id,
                    name: n.displayName,
                    color: networkColorVar(colors.get(n.id)),
                    samples: traffic.get(n.id) ?? [],
                  }))}
              />
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function NetworkRow({
  network: n,
  index,
  online,
  total,
  exitNode,
  samples,
  onOpen,
}: {
  network: Network;
  index?: number;
  online: number;
  total: number;
  exitNode?: string;
  samples?: Sample[];
  onOpen: () => void;
}) {
  const canMutate = useCanMutate();
  const isOn = isActive(n.state);
  const toggle = useAction(() => (isOn ? disconnectNetwork(n.id) : connectNetwork(n.id)));
  return (
    <div className="flex items-center gap-2 border-t px-3 transition-colors @sm/list:gap-3 @sm/list:px-5 hover:bg-muted/60">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-[78px] min-w-0 flex-1 items-center gap-2 @sm/list:gap-3 rounded-lg py-3 text-left"
      >
        <NetworkMark index={index} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{n.displayName}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {providerName(n.provider)}
            {isLive(n.state) && ` · ${online}/${total} online`}
            {exitNode && ` · via ${exitNode}`}
          </span>
        </span>
        {isLive(n.state) && samples && samples.length > 0 && (
          <span className="hidden @xl/list:block">
            <Sparkline samples={samples} color={networkColorVar(index)} />
          </span>
        )}
        <StateBadge state={n.state} />
      </button>
      <span className="relative flex items-center justify-center">
        {toggle.pending && <Loader2 className="absolute size-4 animate-spin text-primary" />}
        <Switch
          checked={isOn}
          className={toggle.pending ? "opacity-0" : undefined}
          aria-busy={toggle.pending}
          aria-disabled={toggle.pending}
          disabled={!canMutate || n.state === S.REMOVING}
          onCheckedChange={async () => {
            if (toggle.pending) return;
            const result = await toggle.run();
            if (!result.ok) toast.error(`${n.displayName}: ${result.error}`);
          }}
          aria-label={`${isOn ? "Disconnect" : "Connect"} ${n.displayName}`}
        />
      </span>
    </div>
  );
}
