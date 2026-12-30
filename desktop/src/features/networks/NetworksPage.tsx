import { useMemo, useState } from "react";
import { Plus } from "@lunarlabs/canvas-icons/react";
import { motion } from "motion/react";
import type { Network } from "@gen/flavor/v1/network_pb";
import { useCanMutate, useDaemon } from "../../app/sync/useDaemon";
import { cn } from "@/lib/cn";
import { networkColorIndex, networkColorVar } from "@/lib/networkColor";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { AddNetworkDialog } from "./AddNetworkDialog";
import { NetworkMark } from "./NetworkMark";
import { NetworkDetail } from "./NetworkDetail";
import { RemoveNetworkDialog } from "./RemoveNetworkDialog";
import { isLive, providerName } from "./format";
import { StateBadge } from "./StateBadge";

type Props = {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onShowDevices: (networkId: string) => void;
  addOpen: boolean;
  setAddOpen: (open: boolean) => void;
};

export function NetworksPage({ selectedId, onSelect, onShowDevices, addOpen, setAddOpen }: Props) {
  const { networks, devices } = useDaemon();
  const canMutate = useCanMutate();
  const [removing, setRemoving] = useState<Network | null>(null);
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(null);
  const [tab, setTab] = useState("overview");

  const list = useMemo(
    () => [...networks.values()].sort((a, b) => a.displayName.localeCompare(b.displayName) || a.id.localeCompare(b.id)),
    [networks],
  );
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of devices.values()) {
      const id = d.id?.networkId ?? "";
      m.set(id, (m.get(id) ?? 0) + 1);
    }
    return m;
  }, [devices]);
  const colors = useMemo(() => networkColorIndex(networks.values()), [networks]);
  const selected = (selectedId && networks.get(selectedId)) || list[0] || null;
  const noticed = notice && networks.get(notice.id);
  if (noticed && isLive(noticed.state)) setNotice(null);

  return (
    <div className="flex w-full flex-col gap-5">
      <header className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1>Networks</h1>
          <p className="text-sm text-muted-foreground">Manage connections, routes and DNS for each network.</p>
        </div>
        <Button disabled={!canMutate} onClick={() => setAddOpen(true)}>
          <Plus />
          Add network
        </Button>
      </header>

      {list.length === 0 ? (
        <Card className="items-center gap-3 px-6 py-10 text-center">
          <h2 className="text-base font-semibold">No networks yet</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            Add a Tailscale account or a Headscale server. You can join several at once; each keeps its own devices and
            addresses.
          </p>
          <Button disabled={!canMutate} onClick={() => setAddOpen(true)}>
            <Plus />
            Add your first network
          </Button>
        </Card>
      ) : (
        <>
          <nav aria-label="Networks" className="max-h-72 overflow-auto">
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-3">
              {list.map((n, i) => {
                const current = selected?.id === n.id;
                return (
                  <motion.li
                    key={n.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i, 5) * 0.03, duration: 0.18 }}
                  >
                    <Card
                      spotlight={networkColorVar(colors.get(n.id))}
                      className={cn("p-0 transition-colors", current && "border-primary/70 bg-accent")}
                    >
                      <button
                        type="button"
                        aria-current={current ? "true" : undefined}
                        onClick={() => {
                          if (n.id !== selectedId) setTab("overview");
                          onSelect(n.id);
                        }}
                        className="flex w-full flex-col items-stretch gap-3 rounded-xl p-4 text-left focus-visible:outline-offset-[-3px]"
                      >
                        <span className="flex items-center justify-between gap-2">
                          <NetworkMark index={colors.get(n.id)} />
                          <StateBadge state={n.state} />
                        </span>
                        <span>
                          <span className="block truncate text-base font-semibold tracking-tight">{n.displayName}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {providerName(n.provider)} · {counts.get(n.id) ?? 0} devices
                          </span>
                        </span>
                      </button>
                    </Card>
                  </motion.li>
                );
              })}
            </ul>
          </nav>
          {selected && (
            <NetworkDetail
              key={selected.id}
              network={selected}
              deviceCount={counts.get(selected.id) ?? 0}
              notice={notice?.id === selected.id ? notice.text : null}
              onShowDevices={() => onShowDevices(selected.id)}
              onRemove={() => setRemoving(selected)}
              tab={tab}
              onTabChange={setTab}
            />
          )}
        </>
      )}

      <AddNetworkDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdded={(n, followUp) => {
          setAddOpen(false);
          onSelect(n.id);
          setTab("overview");
          setNotice(followUp ? { id: n.id, text: followUp } : null);
        }}
      />
      <RemoveNetworkDialog
        network={removing}
        onClose={() => setRemoving(null)}
        onRemoved={() => {
          setRemoving(null);
          onSelect(null);
        }}
      />
    </div>
  );
}
