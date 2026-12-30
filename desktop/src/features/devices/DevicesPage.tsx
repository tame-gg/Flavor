import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { timestampDate } from "@bufbuild/protobuf/wkt";
import { useVirtualizer } from "@tanstack/react-virtual";
import { CloudOff, Laptop, Monitor, Phone, Search, Server } from "@lunarlabs/canvas-icons/react";
import { useDaemon } from "../../app/sync/useDaemon";
import { cn } from "@/lib/cn";
import { networkColorIndex, networkColorVar } from "@/lib/networkColor";
import { Button } from "@/ui/button";
import { Card } from "@/ui/card";
import { Input } from "@/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/ui/sheet";
import { Skeleton } from "@/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/ui/toggle-group";
import { DeviceBadges, DeviceDetails } from "./DeviceDetails";
import { countByNetwork, deviceRows } from "./filter";
import { deviceBadges, lastSeen } from "./format";
import { moveCursor } from "./nav";

type Props = {
  networkId: string;
  onNetworkChange: (id: string) => void;
  query: string;
  onQueryChange: (q: string) => void;
  selected: string | null;
  onSelect: (key: string | null) => void;
  onInspect: (destination: string) => void;
  onOpenNetwork: (networkId: string) => void;
  canInspect: boolean;
};

const ROW = 168;
const subscribeWidth = (onChange: () => void) => {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
};
const columnCount = () =>
  window.innerWidth >= 1160 ? 4 : window.innerWidth >= 880 ? 3 : window.innerWidth >= 600 ? 2 : 1;

export function DevicesPage({
  networkId,
  onNetworkChange,
  query,
  onQueryChange,
  selected,
  onSelect,
  onInspect,
  onOpenNetwork,
  canInspect,
}: Props) {
  const { devices, networks, status } = useDaemon();
  const columns = useSyncExternalStore(subscribeWidth, columnCount);
  const matching = useMemo(() => deviceRows(devices, networks, "", query), [devices, networks, query]);
  const rows = useMemo(
    () => (networkId ? matching.filter((r) => r.device.id?.networkId === networkId) : matching),
    [matching, networkId],
  );
  const counts = useMemo(() => countByNetwork(matching), [matching]);
  const colors = useMemo(() => networkColorIndex(networks.values()), [networks]);
  const sortedNetworks = [...networks.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));

  const scroller = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<number | null>(null);
  const [cursor, setCursor] = useState(0);
  const virtual = useVirtualizer({
    count: rows.length,
    lanes: columns,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW,
    overscan: 12,
    getItemKey: (i) => rows[i].key,
  });
  const items = virtual.getVirtualItems();
  const active = Math.min(cursor, rows.length - 1);
  const range = virtual.range;
  const shown = !!range && active >= range.startIndex && active <= range.endIndex;
  const tabbable = shown ? active : (range?.startIndex ?? items[0]?.index ?? -1);

  const rowElement = (i: number) => scroller.current?.querySelector<HTMLElement>(`[data-index="${i}"]`);
  const focusRow = (i: number) => {
    setCursor(i);
    virtual.scrollToIndex(i);
    const el = rowElement(i);
    if (el) el.focus({ preventScroll: true });
    else pendingFocus.current = i;
  };

  useEffect(() => {
    if (pendingFocus.current === null) return;
    const el = rowElement(pendingFocus.current);
    if (!el) return;
    pendingFocus.current = null;
    el.focus({ preventScroll: true });
  });

  const revealed = useRef<string | null>(null);
  useEffect(() => {
    if (!selected) {
      revealed.current = null;
      return;
    }
    if (revealed.current === selected) return;
    const i = rows.findIndex((r) => r.key === selected);
    if (i < 0) return;
    revealed.current = selected;
    setCursor(i);
    virtual.scrollToIndex(i);
  }, [selected, rows]);

  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && selected) {
      e.preventDefault();
      onSelect(null);
      return;
    }
    const from = Number((e.target as HTMLElement).dataset.index ?? active);
    const next = moveCursor(e.key, from, rows.length, columns);
    if (next === null) return;
    e.preventDefault();
    focusRow(next);
  };

  const loading = devices.size === 0 && (status === "starting" || status === "resyncing");
  const search = query.trim();
  const filtered = search !== "" || networkId !== "";
  const filterName = networks.get(networkId)?.displayName ?? "This network";
  const details = selected && (
    <DeviceDetails
      key={selected}
      deviceKey={selected}
      onClose={() => onSelect(null)}
      onInspect={onInspect}
      onOpenNetwork={onOpenNetwork}
      canInspect={canInspect}
    />
  );
  const selectedName = selected ? devices.get(selected)?.hostname || "Device" : "";
  const countLabel = loading
    ? "Loading devices"
    : rows.length === devices.size
      ? `${devices.size} ${devices.size === 1 ? "device" : "devices"}`
      : `${rows.length} of ${devices.size} devices`;

  return (
    <div className="mx-auto flex h-[calc(100dvh-7rem)] min-h-96 w-full flex-col gap-4 lg:h-[calc(100dvh-8rem)]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1>Devices</h1>
          <span role="status" className="text-sm text-muted-foreground">
            {countLabel}
          </span>
        </div>
        <div className="relative w-full max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search devices"
            className="h-10 pl-9"
            placeholder="Try is:online, os:linux or tag:db"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
        </div>
      </header>
      <div className="flex flex-col gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={2}
          aria-label="Filter by network"
          className="max-h-28 w-full flex-wrap overflow-auto"
          value={networkId || "all"}
          onValueChange={(v) => onNetworkChange(v === "all" ? "" : v)}
        >
          <ToggleGroupItem value="all" className={chip}>
            All networks
            <Count value={matching.length} />
          </ToggleGroupItem>
          {sortedNetworks.map((n) => (
            <ToggleGroupItem key={n.id} value={n.id} className={chip}>
              <span
                className="size-2.5 shrink-0 rounded-[3px]"
                style={{ background: networkColorVar(colors.get(n.id)) }}
                aria-hidden="true"
              />
              <span className="max-w-44 truncate">{n.displayName}</span>
              <Count value={counts.get(n.id) ?? 0} />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {status === "unavailable" && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <CloudOff className="size-4 shrink-0" aria-hidden="true" />
            flavord is not reachable. Showing the last known devices.
          </p>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton className="h-36 rounded-xl" key={i} />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center">
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-medium">{filtered ? "No matching devices" : "No devices yet"}</h2>
            <p className="text-sm text-muted-foreground">
              {!filtered
                ? "Devices appear here once a network is connected."
                : search && networkId
                  ? `No device on ${filterName} matches “${search}”.`
                  : search
                    ? `No device matches “${search}”.`
                    : `${filterName} has no devices to show.`}
            </p>
          </div>
          {filtered && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onQueryChange("");
                onNetworkChange("");
              }}
            >
              {search && networkId ? "Clear search and filter" : search ? "Clear search" : "Show all networks"}
            </Button>
          )}
        </div>
      ) : (
        <div
          ref={scroller}
          role="group"
          aria-label="Devices"
          className="min-h-44 flex-1 overflow-y-auto [scrollbar-gutter:stable]"
          onKeyDown={onListKey}
        >
          <div className="relative w-full" style={{ height: virtual.getTotalSize() }}>
            {items.map((item) => {
              const { key, device: d, networkName } = rows[item.index];
              const seen = d.online ? null : lastSeen(d.lastSeen ? timestampDate(d.lastSeen) : undefined);
              const dns = d.dnsName.replace(/\.$/, "");
              const color = networkColorVar(colors.get(d.id?.networkId ?? ""));
              const Icon = /ios|android/i.test(d.os)
                ? Phone
                : /mac/i.test(d.os)
                  ? Laptop
                  : /linux/i.test(d.os)
                    ? Server
                    : Monitor;
              return (
                <Card
                  key={item.key}
                  spotlight={color}
                  className="absolute top-0 h-[152px] gap-0 p-0 transition-shadow focus-within:ring-2 focus-within:ring-ring hover:shadow-md"
                  style={{
                    width: `calc((100% - ${(columns - 1) * 16 + 8}px) / ${columns})`,
                    insetInlineStart: `calc(${(item.lane * 100) / columns}% + ${4 + (item.lane * 8) / columns}px)`,
                    transform: `translateY(${item.start + 4}px)`,
                  }}
                >
                  <button
                    type="button"
                    data-index={item.index}
                    tabIndex={item.index === tabbable ? 0 : -1}
                    aria-current={selected === key ? "true" : undefined}
                    onClick={() => onSelect(key)}
                    onFocus={() => setCursor(item.index)}
                    className="flex h-full min-w-0 flex-col gap-2 rounded-xl p-4 text-left outline-none"
                  >
                    <span className="flex w-full items-center gap-2">
                      <span
                        className="grid size-9 shrink-0 place-items-center rounded-md bg-current/10"
                        style={{ color }}
                      >
                        <Icon className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{d.hostname || dns}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {networkName} · {d.os || "Unknown OS"}
                        </span>
                      </span>
                    </span>
                    <span className="flex w-full items-center gap-2 pt-1">
                      <span className="truncate font-mono text-sm" title={d.addresses.join(", ")}>
                        {d.addresses[0] || "No address"}
                      </span>
                      {d.addresses.length > 1 && (
                        <span className="text-xs text-muted-foreground">+{d.addresses.length - 1}</span>
                      )}
                    </span>
                    <span className="w-full truncate text-xs text-muted-foreground">{dns}</span>
                    <span className="mt-auto flex w-full items-center gap-2 overflow-hidden text-xs">
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          d.online ? "bg-emerald-500" : "bg-muted-foreground/50",
                        )}
                      />
                      <span className="shrink-0">{d.online ? "Online" : "Offline"}</span>
                      {seen && <span className="truncate text-muted-foreground">{seen}</span>}
                      <DeviceBadges badges={deviceBadges(d)} />
                    </span>
                  </button>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <Sheet open={!!selected} onOpenChange={(open) => !open && onSelect(null)}>
        <SheetContent
          showCloseButton={false}
          aria-describedby={undefined}
          className="w-full gap-0 bg-card data-[state=closed]:duration-150 data-[state=open]:duration-200 sm:max-w-sm"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (active >= 0) focusRow(active);
          }}
        >
          <SheetTitle className="sr-only">{selectedName}</SheetTitle>
          {details}
        </SheetContent>
      </Sheet>
    </div>
  );
}

const chip =
  "h-8 gap-1.5 rounded-full border-border bg-card px-2.5 text-xs font-medium data-[state=on]:border-primary/30";

function Count({ value }: { value: number }) {
  return <span className="font-mono text-xs text-muted-foreground">{value}</span>;
}
