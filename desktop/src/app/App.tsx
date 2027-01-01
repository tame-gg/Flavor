import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Capability } from "@gen/flavor/v1/common_pb";
import { Globe } from "@/ui/Globe";
import { macAppStore, macTitlebar } from "@/lib/platform";
import { Button } from "@/ui/button";
import { ConflictsPage } from "../features/conflicts/ConflictsPage";
import { DevicesPage } from "../features/devices/DevicesPage";
import { DiagnosticsPage } from "../features/diagnostics/DiagnosticsPage";
import { InspectorPage } from "../features/inspector/InspectorPage";
import { NetworksPage } from "../features/networks/NetworksPage";
import { OverviewPage } from "../features/overview/OverviewPage";
import { summarize } from "../features/overview/summary";
import { Welcome } from "../features/onboarding/Welcome";
import { SettingsPage } from "../features/settings/SettingsPage";
import { WorkspacesPage } from "../features/workspaces/WorkspacesPage";
import { getSettings, setSettings, setTraySummary } from "../lib/api/daemon";
import { errorMessage } from "../lib/api/errors";
import type { LoadedSettings, Settings } from "../lib/api/types";
import { CommandPalette } from "./CommandPalette";
import { visiblePages, type Page } from "./navigation";
import { Topbar } from "./shell/Topbar";
import { deviceKey } from "./sync/controller";
import { useDaemon } from "./sync/useDaemon";

export function App() {
  const { status, info, networks, devices, controller } = useDaemon();
  const main = useRef<HTMLElement>(null);
  const [page, setPage] = useState<Page>("overview");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deviceNetwork, setDeviceNetwork] = useState("");
  const [deviceQuery, setDeviceQuery] = useState("");
  const [selectedDevice, setSelectedDevice] = useState<string | null>(null);
  const [inspectorQuery, setInspectorQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [welcomeStep, setWelcomeStep] = useState<0 | 1 | 2 | null>(() =>
    localStorage.getItem("flavor.welcomeDone") === "1" ? null : 0,
  );
  const finishWelcome = () => {
    localStorage.setItem("flavor.welcomeDone", "1");
    setWelcomeStep(null);
  };
  const [settings, setSettingsState] = useState<LoadedSettings>({
    theme: "system",
    closeBehavior: "tray",
    updateChecks: true,
    warning: null,
  });
  const [settingsError, setSettingsError] = useState<string | null>(null);

  useEffect(() => {
    void getSettings().then(setSettingsState);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === "system") delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
  }, [settings.theme]);

  const welcoming = welcomeStep !== null;
  useEffect(() => {
    if (welcoming) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [welcoming]);

  const { headline } = summarize(networks.values(), [], 0);
  const summary =
    status === "unavailable" || status === "incompatible"
      ? "Daemon not reachable"
      : networks.size === 0
        ? "No networks"
        : headline;
  useEffect(() => {
    void setTraySummary(summary);
  }, [summary]);

  const changeSettings = async (next: Settings) => {
    setSettingsError(null);
    try {
      setSettingsState(await setSettings(next));
    } catch (e) {
      setSettingsError(errorMessage(e));
    }
  };

  if (status === "incompatible") {
    return (
      <Gate title="Update required">
        This version of the desktop app cannot talk to the running Flavor daemon (protocol {info?.protocolMajor}).
        Install matching versions of Flavor and flavord.
      </Gate>
    );
  }
  if (!info) {
    return status === "unavailable" ? (
      <Gate
        title="The Flavor daemon is not running"
        action={<Button onClick={() => void controller.resync()}>Try again</Button>}
      >
        {macAppStore ? (
          "Flavor is restarting its network service. If this continues, quit and reopen Flavor."
        ) : (
          <>
            Start <code className="font-mono text-foreground">flavord</code> in a terminal. Flavor keeps retrying in the
            background.
          </>
        )}
      </Gate>
    ) : (
      <Gate title="Connecting to the Flavor daemon" busy />
    );
  }
  const openNetwork = (id: string) => {
    setSelectedDevice(null);
    setSelectedId(id);
    setPage("networks");
  };
  if (welcoming) {
    return (
      <Welcome
        step={welcomeStep}
        onStepChange={setWelcomeStep}
        onLater={finishWelcome}
        onAdded={(network, followUp) => {
          finishWelcome();
          openNetwork(network.id);
          if (followUp) toast.warning("Network added, but not connected", { description: followUp });
        }}
      />
    );
  }

  const showDevice = (networkId: string, nodeId: string) => {
    setDeviceNetwork("");
    setDeviceQuery("");
    setSelectedDevice(deviceKey(networkId, nodeId));
    setPage("devices");
  };
  const inspect = (destination: string) => {
    setSelectedDevice(null);
    setInspectorQuery(destination);
    setPage("inspector");
  };

  const pages = visiblePages(info.capabilities);
  const canInspect = info.capabilities.includes(Capability.CONNECTION_INSPECTOR);

  return (
    <div className="shell flex h-full flex-col text-foreground">
      <Topbar
        pages={pages}
        page={page}
        onPage={setPage}
        counts={{ networks: networks.size, devices: devices.size }}
        status={status}
        onSearch={() => setPaletteOpen(true)}
      />
      <main ref={main} className="page relative min-w-0 flex-1 overflow-auto">
        <AnimatePresence mode="wait" initial={false} onExitComplete={() => main.current?.scrollTo(0, 0)}>
          <motion.div
            key={page}
            className={page === "overview" ? "@container" : "@container mx-auto max-w-7xl px-5 py-6 lg:px-10 lg:py-8"}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            transition={{ duration: 0.24, ease: [0.2, 0.7, 0.2, 1] }}
          >
            {page === "overview" && (
              <OverviewPage
                onWorkspaces={() => setPage("workspaces")}
                onNetworks={() => setPage("networks")}
                onDevices={() => {
                  setDeviceQuery("");
                  setDeviceNetwork("");
                  setSelectedDevice(null);
                  setPage("devices");
                }}
                onOpenNetwork={openNetwork}
                onConflicts={() => setPage("conflicts")}
                onAddNetwork={() => {
                  setPage("networks");
                  setAddOpen(true);
                }}
              />
            )}
            {page === "networks" && (
              <NetworksPage
                selectedId={selectedId}
                onSelect={setSelectedId}
                addOpen={addOpen}
                setAddOpen={setAddOpen}
                onShowDevices={(id) => {
                  setDeviceQuery("");
                  setSelectedDevice(null);
                  setDeviceNetwork(id);
                  setPage("devices");
                }}
              />
            )}
            {page === "workspaces" && info.capabilities.includes(Capability.WORKSPACES) && (
              <WorkspacesPage onOpenNetwork={openNetwork} />
            )}
            {page === "devices" && (
              <DevicesPage
                networkId={deviceNetwork}
                onNetworkChange={setDeviceNetwork}
                query={deviceQuery}
                onQueryChange={setDeviceQuery}
                selected={selectedDevice}
                onSelect={setSelectedDevice}
                onInspect={inspect}
                onOpenNetwork={openNetwork}
                canInspect={canInspect}
              />
            )}
            {page === "inspector" && canInspect && (
              <InspectorPage
                query={inspectorQuery}
                onQueryChange={setInspectorQuery}
                onOpenNetwork={openNetwork}
                onShowDevice={showDevice}
                canPrefer={info.capabilities.includes(Capability.DESTINATION_PREFERENCES)}
              />
            )}
            {page === "conflicts" && info.capabilities.includes(Capability.CONFLICT_CENTER) && (
              <ConflictsPage
                onInspect={inspect}
                onOpenNetwork={openNetwork}
                onShowDevice={showDevice}
                canPrefer={info.capabilities.includes(Capability.DESTINATION_PREFERENCES)}
              />
            )}
            {page === "diagnostics" && <DiagnosticsPage />}
            {page === "settings" && (
              <SettingsPage settings={settings} error={settingsError} onChange={(s) => void changeSettings(s)} />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        pages={pages}
        canInspect={canInspect}
        onPage={setPage}
        onOpenNetwork={openNetwork}
        onShowDevice={showDevice}
        onInspect={inspect}
      />
    </div>
  );
}

function Gate({
  title,
  children,
  action,
  busy,
}: {
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  busy?: boolean;
}) {
  return (
    <main
      data-tauri-drag-region={macTitlebar || undefined}
      className="flex h-full items-center justify-center bg-background p-6 text-foreground"
    >
      <div
        className="flex w-full max-w-md flex-col gap-4 overflow-hidden rounded-xl border bg-card p-6 shadow-sm"
        aria-busy={busy || undefined}
      >
        <div className="sky -mx-6 -mt-6 mb-2 h-28 rounded-none">
          <Globe />
        </div>
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          {busy && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />}
          {title}
        </h1>
        {children && <p className="text-sm text-muted-foreground">{children}</p>}
        {action && <div className="flex gap-2">{action}</div>}
      </div>
    </main>
  );
}
