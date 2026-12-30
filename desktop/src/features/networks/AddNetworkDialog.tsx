import { useId, useState } from "react";
import { ArrowLeft, ArrowRight, Cloud, Server, ShieldCheck } from "@lunarlabs/canvas-icons/react";
import { Spinner } from "@/ui/spinner";
import { motion } from "motion/react";
import { toast } from "sonner";
import type { Network } from "@gen/flavor/v1/network_pb";
import { addNetwork, connectNetwork, enrollNetwork, type Provider } from "../../lib/api/daemon";
import { errorMessage } from "../../lib/api/errors";
import { useCanMutate } from "../../app/sync/useDaemon";
import { useAction } from "../../app/useAction";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/ui/dialog";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Switch } from "@/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/ui/radio-group";

type Props = {
  open: boolean;
  onClose: () => void;
  onAdded: (network: Network, followUpError: string | null) => void;
};

const providers: [Provider, string, string][] = [
  ["tailscale", "Tailscale", "Use your Tailscale account."],
  ["headscale", "Headscale", "Use a self-hosted server."],
];

export const useAddNetwork = () =>
  useAction(async (input: Parameters<typeof addNetwork>[0], key: string, connectNow: boolean) => {
    const network = await addNetwork(input);
    let followUp: string | null = null;
    try {
      if (key) await enrollNetwork(network.id, key);
      else if (connectNow) await connectNetwork(network.id);
    } catch (e) {
      followUp = errorMessage(e);
    }
    return { network, followUp };
  });

export function AddNetworkDialog({ open, onClose, onAdded }: Props) {
  const add = useAddNetwork();
  const close = () => {
    add.clearError();
    onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !add.pending && close()}>
      <DialogContent className="sm:max-w-md" showCloseButton={!add.pending}>
        <AddNetworkForm add={add} onClose={close} onAdded={onAdded} />
      </DialogContent>
    </Dialog>
  );
}

type FormProps = Omit<Props, "open"> & {
  add: ReturnType<typeof useAddNetwork>;
  onboarding?: { step: 1 | 2; onStepChange: (step: 1 | 2) => void };
};

export function AddNetworkForm({ add, onClose, onAdded, onboarding }: FormProps) {
  const canMutate = useCanMutate();
  const id = useId();
  const [dialogStep, setDialogStep] = useState<1 | 2>(1);
  const step = onboarding?.step ?? dialogStep;
  const setStep = onboarding?.onStepChange ?? setDialogStep;
  const [provider, setProvider] = useState<Provider>("tailscale");
  const [name, setName] = useState("");
  const [controlUrl, setControlUrl] = useState("");
  const [preAuthKey, setPreAuthKey] = useState("");
  const [autoConnect, setAutoConnect] = useState(true);
  const [connectNow, setConnectNow] = useState(true);

  const Toggle = onboarding ? Switch : Checkbox;
  const hostReady = provider === "tailscale" || controlUrl.trim() !== "";
  const valid = name.trim() !== "" && hostReady;
  const providerLabel = provider === "tailscale" ? "Tailscale" : "Headscale";
  const title = step === 2 ? `Set up ${providerLabel}` : onboarding ? "Choose your provider" : "Add network";
  const description =
    step === 2
      ? "Name your network and choose how to connect."
      : onboarding
        ? "You can add more networks anytime."
        : "Choose your network provider.";

  const submit = async () => {
    const key = preAuthKey.trim();
    setPreAuthKey("");
    const res = await add.run(
      {
        displayName: name.trim(),
        provider,
        controlUrl: provider === "headscale" ? controlUrl.trim() : "",
        autoConnect,
      },
      key,
      connectNow,
    );
    if (!res.ok) return;
    if (!res.value.followUp) toast.success(`Added ${res.value.network.displayName}`);
    onAdded(res.value.network, res.value.followUp);
  };

  const back = () => {
    add.clearError();
    setPreAuthKey("");
    if (step === 1) onClose();
    else setStep(1);
  };

  return (
    <form
      className="flex flex-col gap-6"
      aria-busy={add.pending}
      onKeyDownCapture={(e) => {
        if (
          onboarding &&
          step === 1 &&
          e.key === "Enter" &&
          (e.target as HTMLElement).getAttribute("role") === "radio"
        ) {
          e.preventDefault();
          if (hostReady) setStep(2);
        }
        if (onboarding && e.key === "Escape" && !e.nativeEvent.isComposing && !add.pending) {
          e.preventDefault();
          back();
        }
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (step === 1) {
          if (hostReady) setStep(2);
        } else if (valid && canMutate && !add.pending) void submit();
      }}
    >
      {onboarding ? (
        <header key={`header-${step}`} className="flex flex-col gap-2 text-center" aria-live="polite">
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
      ) : (
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
          <div
            className="mt-2 h-1 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="Setup step"
            aria-valuenow={step}
            aria-valuemax={2}
          >
            <div
              className="h-full origin-left rounded-full bg-linear-to-r from-blue-600 to-sky-400 transition-transform duration-300"
              style={{ transform: `scaleX(${step / 2})` }}
            />
          </div>
        </DialogHeader>
      )}

      <motion.div
        key={step}
        initial={{ opacity: 0, x: step === 1 ? -12 : 12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: onboarding ? 0.28 : 0.16, ease: "easeOut" }}
        className="flex flex-col gap-4"
        inert={add.pending}
      >
        {step === 1 ? (
          <>
            <RadioGroup
              value={provider}
              onValueChange={(v) => setProvider(v as Provider)}
              aria-label="Provider"
              className="grid-cols-2 gap-3"
            >
              {providers.map(([value, title, description]) => (
                <Label
                  key={value}
                  htmlFor={`${id}-${value}`}
                  className="relative cursor-pointer flex-col items-start gap-4 rounded-lg border border-border p-4 font-normal transition-colors hover:bg-accent/60 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
                >
                  <RadioGroupItem
                    id={`${id}-${value}`}
                    value={value}
                    className="absolute top-4 right-4"
                    autoFocus={provider === value}
                  />
                  <span className="grid size-10 place-items-center rounded-lg bg-accent text-primary">
                    {value === "tailscale" ? <Cloud className="size-5" /> : <Server className="size-5" />}
                  </span>
                  <span className="flex flex-col gap-1 leading-normal">
                    <span className="text-sm font-medium">{title}</span>
                    <span className="text-xs text-muted-foreground">{description}</span>
                  </span>
                </Label>
              ))}
            </RadioGroup>
            <div
              className="-mt-4 grid grid-rows-[1fr] transition-[grid-template-rows] duration-300 inert:grid-rows-[0fr]"
              inert={provider !== "headscale"}
            >
              <div className="overflow-hidden -mx-1">
                <div className="flex flex-col gap-2 px-1 pt-4 pb-1">
                  <Label htmlFor={`${id}-url`}>Control server</Label>
                  <Input
                    id={`${id}-url`}
                    value={controlUrl}
                    onChange={(e) => setControlUrl(e.target.value)}
                    placeholder="https://headscale.example.com"
                    inputMode="url"
                    disabled={provider !== "headscale"}
                    spellCheck={false}
                    required
                  />
                </div>
              </div>
            </div>
            {onboarding && (
              <div className="flex items-start gap-2 text-left text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="size-4 shrink-0 text-primary" />
                <p>
                  Your control server receives your device name, public keys and connection details. Flavor keeps
                  network identities on this device and disables Tailscale log uploads.
                </p>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-name`}>Network name</Label>
              <Input
                id={`${id}-name`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={128}
                placeholder="Home lab"
                required
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-key`}>
                Pre-auth key <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id={`${id}-key`}
                type="password"
                value={preAuthKey}
                onChange={(e) => setPreAuthKey(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                aria-describedby={`${id}-key-hint`}
              />
              <p id={`${id}-key-hint`} className="text-xs text-muted-foreground">
                Used once to join, then discarded. Leave empty to sign in with your browser.
              </p>
            </div>
            <div className={onboarding ? "welcome-options" : "flex flex-col gap-3"}>
              <div className="flex items-center gap-2">
                <Toggle id={`${id}-auto`} checked={autoConnect} onCheckedChange={(v) => setAutoConnect(v === true)} />
                <Label htmlFor={`${id}-auto`} className="font-normal">
                  Connect automatically when Flavor starts
                </Label>
              </div>
              {!preAuthKey.trim() && (
                <div className="flex items-center gap-2">
                  <Toggle id={`${id}-now`} checked={connectNow} onCheckedChange={(v) => setConnectNow(v === true)} />
                  <Label htmlFor={`${id}-now`} className="font-normal">
                    Connect now
                  </Label>
                </div>
              )}
            </div>
            {onboarding && !canMutate && (
              <p role="status" className="text-sm text-warning">
                Waiting for the Flavor daemon to reconnect…
              </p>
            )}
            {add.error && (
              <p role="alert" className="text-sm text-destructive">
                {add.error}
              </p>
            )}
          </>
        )}
      </motion.div>

      <DialogFooter className={onboarding ? "sm:justify-center" : undefined}>
        <Button type="button" variant="outline" disabled={add.pending} onClick={back}>
          {step === 1 && !onboarding ? (
            "Cancel"
          ) : (
            <>
              <ArrowLeft /> Back
            </>
          )}
        </Button>
        {step === 1 ? (
          <Button key="continue" type="submit" disabled={!hostReady}>
            Continue
            <ArrowRight />
          </Button>
        ) : (
          <Button key="add" type="submit" disabled={!valid || !canMutate || add.pending}>
            {add.pending && <Spinner />}
            {add.pending ? "Adding…" : "Add network"}
          </Button>
        )}
      </DialogFooter>
    </form>
  );
}
