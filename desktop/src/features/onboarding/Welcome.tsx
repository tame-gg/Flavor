import type { ComponentProps } from "react";
import { ArrowRight, Cloud, Laptop, Phone, Server } from "@lunarlabs/canvas-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { macTitlebar } from "@/lib/platform";
import { Button } from "@/ui/button";
import { AddNetworkForm, useAddNetwork } from "../networks/AddNetworkDialog";
import waves from "./waves.svg";

type Props = {
  step: 0 | 1 | 2;
  onStepChange: (step: 0 | 1 | 2) => void;
  onLater: () => void;
  onAdded: ComponentProps<typeof AddNetworkForm>["onAdded"];
};

const devices = [
  { Icon: Laptop, x: -184, y: -52, tilt: -10 },
  { Icon: Phone, x: 196, y: 44, tilt: 9 },
  { Icon: Server, x: -256, y: 48, tilt: 8 },
  { Icon: Cloud, x: 248, y: -60, tilt: -8 },
];

export function Welcome({ step, onStepChange, onLater, onAdded }: Props) {
  const add = useAddNetwork();
  const reduced = useReducedMotion();
  const intro = step === 0;

  return (
    <main className="welcome" data-step={step} data-tauri-drag-region={macTitlebar || undefined}>
      <img className="welcome-waves" src={waves} alt="" />
      <div className="welcome-content">
        <motion.div
          layout="position"
          className="welcome-art"
          aria-hidden="true"
          transition={{ type: "spring", stiffness: 180, damping: 24 }}
        >
          <div className="welcome-orbits">
            {[0, 1, 2].map((i) => (
              <span key={i} />
            ))}
            {devices.map(({ Icon, x, y, tilt }, i) => (
              <motion.div
                key={x}
                className="welcome-device"
                initial={reduced ? false : { opacity: 0, scale: 0.6 }}
                animate={intro ? { opacity: 1, x, y, scale: 1, rotate: tilt } : { opacity: 0, x: 0, y: 0, scale: 0.5 }}
                transition={{
                  type: "spring",
                  stiffness: 112,
                  damping: 17,
                  delay: intro && !reduced ? 0.12 + i * 0.06 : 0,
                }}
              >
                <Icon strokeWidth={1.7} />
              </motion.div>
            ))}
          </div>
          <motion.div
            className="welcome-icon"
            initial={reduced ? false : { opacity: 0, scale: 0.5, rotate: -12 }}
            animate={{ opacity: 1, scale: intro ? 1 : 0.5, rotate: 0 }}
            transition={{ type: "spring", stiffness: 180, damping: 18 }}
          />
        </motion.div>
        {intro ? (
          <div className="welcome-intro">
            <h1>Welcome to Flavor v2</h1>
            <p>Connect to multiple Tailscale and Headscale networks at the same time.</p>
            <Button type="button" autoFocus onClick={() => onStepChange(1)}>
              Get started <ArrowRight />
            </Button>
            <Button variant="ghost" onClick={onLater}>
              Set up later
            </Button>
          </div>
        ) : (
          <AddNetworkForm
            add={add}
            onboarding={{ step, onStepChange }}
            onClose={() => onStepChange(0)}
            onAdded={onAdded}
          />
        )}
      </div>
      <div
        className="welcome-progress"
        role="progressbar"
        aria-label="Setup step"
        aria-valuemin={1}
        aria-valuemax={3}
        aria-valuenow={step + 1}
      >
        {[0, 1, 2].map((i) => (
          <span key={i} data-active={step === i} />
        ))}
      </div>
    </main>
  );
}
