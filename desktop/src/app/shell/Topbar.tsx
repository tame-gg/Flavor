import { Activity, ChevronDown, Dashboard, Layers, Monitor, Network as NetworkIcon, Route, Search, Settings, Sliders, Warning, type IconProps } from "@lunarlabs/canvas-icons/react";
import type { ComponentType } from "react";
import { motion } from "motion/react";
import logo from "../../logo.svg";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/ui/dropdown-menu";
import { Button } from "@/ui/button";
import { cn } from "@/lib/cn";
import { macTitlebar, modKey } from "@/lib/platform";
import type { Page } from "../navigation";
import type { DaemonStatus } from "../sync/controller";

export const pageIcons: Record<Page, ComponentType<IconProps>> = {
  overview: Dashboard,
  networks: NetworkIcon,
  workspaces: Layers,
  devices: Monitor,
  inspector: Route,
  conflicts: Warning,
  diagnostics: Activity,
  settings: Settings,
};

const statusText: Record<DaemonStatus, [string, string]> = {
  ready: ["Daemon online", "bg-success"],
  starting: ["Connecting…", "bg-warning"],
  resyncing: ["Refreshing", "bg-warning"],
  unavailable: ["flavord not reachable, retrying", "bg-destructive"],
  incompatible: ["Incompatible flavord", "bg-destructive"],
};

type Props = {
  pages: [Page, string][];
  page: Page;
  onPage: (p: Page) => void;
  counts: Partial<Record<Page, number>>;
  status: DaemonStatus;
  onSearch: () => void;
};

const tools = new Set<Page>(["inspector", "conflicts", "diagnostics"]);

export function Topbar({ pages, page, onPage, counts, status, onSearch }: Props) {
  const [label, dot] = statusText[status];
  const utilities = pages.filter(([id]) => tools.has(id));
  const current = utilities.find(([id]) => id === page);
  const Tool = current ? pageIcons[current[0]] : Sliders;
  return (
    <header className="topbar" data-tauri-drag-region={macTitlebar ? "deep" : undefined}>
      <div className="topbar-row mx-auto flex h-16 w-full max-w-7xl items-center gap-3 px-5 lg:gap-6 lg:px-10">
        <div className="flex items-center gap-2 text-2xl font-bold tracking-[-0.055em]">
          <img src={logo} alt="" draggable={false} className="size-8" />
          <span className="max-[850px]:sr-only">Flavor</span>
        </div>
        <nav aria-label="Sections" className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
          {pages
            .filter(([id]) => id !== "settings" && !tools.has(id))
            .map(([id, text]) => {
              const Icon = pageIcons[id];
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={page === id ? "page" : undefined}
                  onClick={() => onPage(id)}
                  className="destination"
                >
                  {page === id && (
                    <motion.span
                      layoutId="nav-active"
                      className="absolute inset-0 rounded-full bg-white/15 inset-ring inset-ring-white/10"
                      transition={{ type: "spring", stiffness: 480, damping: 38 }}
                    />
                  )}
                  <Icon className="relative size-4 max-lg:hidden" />
                  <span className="relative">{text}</span>
                  {counts[id] !== undefined && <span className="sr-only">{counts[id]}</span>}
                </button>
              );
            })}
          {utilities.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger className="destination" aria-current={current && "page"}>
                <Tool className="size-4 max-lg:hidden" />
                {current ? (page === "inspector" ? "Inspector" : current[1]) : "Tools"}
                <ChevronDown className="size-3.5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="rounded-xl p-1.5" sideOffset={8}>
                {utilities.map(([id, text]) => {
                  const Icon = pageIcons[id];
                  return (
                    <DropdownMenuItem
                      key={id}
                      onSelect={() => onPage(id)}
                      className="cursor-pointer gap-3 rounded-md p-3"
                    >
                      <Icon />
                      {text}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="ghost"
            onClick={onSearch}
            className="destination gap-3 border border-white/10 bg-white/5"
            aria-label="Search"
            title={`Search (${modKey} K)`}
          >
            <Search />
            <kbd className="font-sans text-xs max-[900px]:hidden">{modKey} K</kbd>
          </Button>
          <Button
            aria-label="Settings"
            title="Settings"
            variant="ghost"
            size="icon"
            aria-current={page === "settings" ? "page" : undefined}
            onClick={() => onPage("settings")}
            className="destination"
          >
            <Settings className="size-[18px]" />
          </Button>
          <span role="status" title={label} className="ml-2 grid size-5 place-items-center">
            <span
              className={cn("size-2 rounded-full ring-4 ring-white/10", status === "ready" ? "bg-emerald-300" : dot)}
            />
            <span className="sr-only">{label}</span>
          </span>
        </div>
      </div>
    </header>
  );
}
