<a href="https://tame.gg/projects/flavor"><img src="assets/readme/banner.svg" width="100%" alt="Flavor: every tailnet connected, side by side. One computer linked to its work, home and lab networks at the same time."></a>

<div align="center">

# Flavor

**Stay connected to multiple Tailscale and Headscale networks at once.**<br>
Open-source desktop app and CLI for Linux, macOS and Windows.

[Download](https://github.com/tame-gg/Flavor/releases) · [Install](#install) · [Quick start](#quick-start) · [CLI](#command-line) · [Wiki](https://github.com/tame-gg/Flavor/wiki)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/flavor-overview-dark.png">
  <img src="assets/screenshots/flavor-overview-light.png" alt="Flavor Overview showing three of four demo networks connected, traffic over the last two minutes and a sign-in request for Home lab.">
</picture>

Keep your work tailnet connected while you check a server at home. Each network sees your computer as a separate device with its own identity. If two devices share an IP address, Flavor shows you both paths and lets you choose which one to use.

## Install

This guide covers **Flavor 2.0.0**. [Download a release](https://github.com/tame-gg/Flavor/releases) for your platform or [run Flavor from source](CONTRIBUTING.md#run-flavor-from-source).

| Platform | Installation |
| --- | --- |
| [Linux](https://github.com/tame-gg/Flavor/wiki/Install) | Download the `linux-amd64` or `linux-arm64` tarball. [Verify the download](https://github.com/tame-gg/Flavor/wiki/Install#verify-the-download), extract it and run `sudo ./install.sh` from the extracted directory. |
| [Arch Linux](https://github.com/tame-gg/Flavor/wiki/Install#arch-linux) | Install [`flavor-bin`](https://aur.archlinux.org/packages/flavor-bin) from the AUR, or build [`flavor`](https://aur.archlinux.org/packages/flavor) from source. |
| [macOS](https://github.com/tame-gg/Flavor/wiki/macOS) | Follow the [Homebrew instructions](https://github.com/tame-gg/homebrew-tap#install-flavor) for Intel or Apple Silicon. The `flavor` formula provides the daemon and CLI. The `flavor-desktop` cask provides the app. |
| [Windows 11](https://github.com/tame-gg/Flavor/wiki/Windows) | Run the installer ending in `windows-amd64-setup.exe` for x64 or `windows-arm64-setup.exe` for ARM64. It starts the daemon at sign-in. [Scoop](https://github.com/tame-gg/scoop-bucket) is also available. |

On **Linux**, the desktop app needs systemd, glibc 2.39 or newer, WebKitGTK 4.1 and libayatana-appindicator. After installation, start the daemon as your user.

```sh
systemctl --user enable --now flavord
```

The macOS download is ad-hoc signed and unnotarized. The Windows installer is unsigned. Check the platform guides above for verification and first-launch instructions.

## Quick start

1. Open **Flavor** and select **Get started**. If you already see the Overview, select **Add network**.
2. Choose **Tailscale** or **Headscale**. For Headscale, enter your **Control server** URL. Select **Continue**.
3. Name the network. For browser sign-in, leave **Connect now** enabled. To use a pre-auth key instead, paste it into **Pre-auth key**.
4. Select **Add network**. If prompted, select **Open sign-in page** and finish signing in.
5. Add your second network. Open **Devices** to search both networks by hostname, IP address or tag.

Use **Workspaces** to connect a group of networks together. Press <kbd>Ctrl</kbd> + <kbd>K</kbd> (<kbd>⌘</kbd> + <kbd>K</kbd> on macOS) to jump to a device, network or page.

## When two networks use the same IP

Suppose `100.64.0.3` is Grafana on **Staging** and a production API on **Work**. Open **Tools → Connection inspector** and enter the address to see where a connection could go.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/flavor-paths-dark.png">
  <img src="assets/screenshots/flavor-paths-light.png" alt="The inspector finds two equal matches for 100.64.0.3, grafana on Staging and prod-api on Work. Flavor leaves the choice to you.">
</picture>

In **Devices**, select Grafana and copy its **Flavor name**. The network is part of the name, so `grafana.staging.flavor.internal` selects the staging server. If you always want the same network for an address, save a preference in the inspector.

Open **Tools → Conflicts** to review all overlapping addresses, names and subnet routes. Expand a destination to see the devices behind it, or select **Compare networks** to narrow the list to a pair of networks.

## Command line

The desktop app and `flavorctl` share the same daemon. You can inspect the address above from a terminal and forward a local port to Grafana.

```sh
flavorctl explain 100.64.0.3
flavorctl forward --listen 127.0.0.1:13000 grafana.staging.flavor.internal:3000
```

While the forward is running, open `http://127.0.0.1:13000` in your browser. For your own service, substitute its Flavor name and port. Press <kbd>Ctrl</kbd> + <kbd>C</kbd> to stop forwarding.

For several services, run `flavorctl socks` and use the SOCKS5 proxy from another terminal. The `h` in `socks5h` tells curl to send the hostname to Flavor for resolution.

```sh
curl --proxy socks5h://127.0.0.1:1080 http://grafana.staging.flavor.internal:3000/
```

See the [CLI reference](https://github.com/tame-gg/Flavor/wiki/flavorctl-Reference) for network management, exit nodes, subnet routes and JSON output.

## How connections work

- **Separate identities.** The per-user daemon, `flavord`, runs one embedded [`tsnet`](https://pkg.go.dev/tailscale.com/tsnet) node per network. You can use Flavor without installing the official Tailscale client. All nodes share one process.
- **Local access by default.** Port forwards and the proxy listen on loopback and leave system DNS and routes alone. Connecting a network in Flavor does not automatically route other apps through it.
- **Optional system-wide access.** On single-user Linux machines with systemd-resolved, the experimental [`flavor-netd` helper](https://github.com/tame-gg/Flavor/wiki/System-Wide-Names) lets other apps use Flavor names directly. It runs as root and changes routes and DNS for the whole machine. On Windows, the installer offers to set up the helper as a service.
- **Privacy.** Flavor keeps network identities on your device, discards pre-auth keys after enrollment and disables Tailscale log uploads. Your control server receives your device name, public keys and connection details.

Read the [security model](https://github.com/tame-gg/Flavor/wiki/Security-Model) and [architecture guide](https://github.com/tame-gg/Flavor/wiki/Architecture). Flavor has not had an independent security audit.

## Help and development

For connection problems, open **Tools → Diagnostics** or run `flavorctl diag`. Check the [troubleshooting guide](https://github.com/tame-gg/Flavor/wiki/Troubleshooting) or [open an issue](https://github.com/tame-gg/Flavor/issues/new/choose). [Report vulnerabilities privately](SECURITY.md).

[Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)

Flavor is an independent project. Tailscale Inc. and the Headscale project do not sponsor or endorse it. Tailscale is a trademark of Tailscale Inc.
