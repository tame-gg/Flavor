import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./index.css";
import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { macAppStore, macTitlebar } from "./lib/platform";
import { listenForFirstPress } from "./lib/firstPress";
import { App } from "./app/App";
import { UpdatePrompt } from "./app/UpdatePrompt";
import { DaemonSyncController } from "./app/sync/controller";
import { DaemonContext } from "./app/sync/useDaemon";
import { getSnapshot, onStreamMessage, watchEvents } from "./lib/api/daemon";
import { Toaster } from "./ui/sonner";

if (import.meta.env.VITE_FAKE_DAEMON === "1") {
  await import("./dev/fakeDaemon");
}

if (macTitlebar) {
  const firstPress = listenForFirstPress();
  import.meta.hot?.dispose(() => void firstPress.then((unlisten) => unlisten()));
}

const controller = new DaemonSyncController({ getSnapshot, watchEvents, onStreamMessage });
void controller.start();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <DaemonContext.Provider value={controller}>
        <App />
        <Toaster position="bottom-right" />
        {!macAppStore && <UpdatePrompt />}
      </DaemonContext.Provider>
    </MotionConfig>
  </StrictMode>,
);
