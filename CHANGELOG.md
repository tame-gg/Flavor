# Changelog

All notable changes to Flavor are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- A first-launch setup in the desktop app. It opens with an animated welcome, then walks you through choosing Tailscale or Headscale, naming the network and connecting. It appears until you add a network or choose **Set up later**, even if networks already exist.
- A build for the Mac App Store. It runs in the App Sandbox, starts its own bundled `flavord` and leaves updates to the App Store.

### Changed

- The desktop app is redesigned again, with navigation along the top instead of a sidebar, an animated globe on the Overview, a device grid with a details drawer, and a traffic graph that switches between download and upload. The app icon and logo are new.
- The embedded Tailscale client is now v1.106.3 (was v1.90.9). Connections to devices that also run 1.106 or newer use its hybrid post-quantum (ML-KEM-768) WireGuard handshake; older devices keep the classic one. Headscale must be 0.29.8 or newer for this.

### Fixed

- In the desktop app, when the window was shorter than the Overview page, the whole window scrolled instead of the page, cutting off the sidebar and the top of the page.
- On Windows, updating Flavor could leave `flavor-netd` stopped until the next restart if the old program file was still in use. The installer now waits for the file, and starts the previous version again if it cannot replace it.

## [0.1.0-beta.11] - 2026-10-13

### Added

- `flavorctl traffic` shows the current download and upload rate of each connected network, also with `--json`. Flavor measures the rates once a second while something asks for them and keeps the last two minutes.
- The desktop app shows live traffic: Download and Upload on the Overview, a chart of the last two minutes with one line per network, a small graph and the current rate on each network, and a chart per network on its Overview tab. Polling stops while the window is hidden or minimized, and the daemon stops measuring when nothing asks.
- A redesigned desktop app. The new Overview page leads with a health line and a Needs you list that shows why a network is degraded or failed, with one button to fix each item. Each network has its own colour, used throughout the app. Ctrl/Cmd+K opens a palette that jumps to pages, networks and devices and shows which network a name or address goes to as you type. Every page is rebuilt: networks with tabs, a device explorer with keyboard navigation, the connection inspector with suggestions and a path from this computer to the device, conflicts with an overlap matrix between networks, workspaces, diagnostics and settings. Light and dark follow the system or your choice, and animations respect reduced motion.

### Fixed

- On Linux and macOS, subnet routes that other devices advertise are reachable again through `flavorctl forward`, the SOCKS5 proxy and system-wide routes. The embedded Tailscale client only accepts subnet routes by default on Windows, so connections to those addresses timed out everywhere else.
- `flavorctl devices`, `connect`, `disconnect`, `enroll`, `rename` and `remove` accept a network's name as well as its id.
- `flavorctl diag` says why a network is degraded: it lists the warnings the control server reports, and marks the network as a warning instead of ok.

## [0.1.0-beta.10] - 2026-10-12

### Added

- The desktop app can pick an exit node: open a device that offers itself as an exit node and choose **Use as exit node**, or **Stop using as exit node** to clear it. Devices in use as an exit node show an **Exit node** badge ([#43](https://github.com/tame-gg/Flavor/issues/43)).
- You can offer this machine as an exit node on a network with `flavorctl exit-node offer <network>` and `exit-node stop-offering <network>`, or the **Exit node** switch on the network page. The control server has to approve it. Flavor forwards TCP from devices that use it to public internet addresses only, never to private ranges, the local network or this machine's own addresses; UDP is not forwarded, so games and calls do not go through it. `flavorctl routes list` shows the offer, and changing advertised subnet routes keeps it ([#43](https://github.com/tame-gg/Flavor/issues/43)).
- Subnet routes that other devices advertise can be used system-wide. `flavorctl routes available [network]` lists them, `flavorctl routes use <network> <cidr>...` or `--all` picks them and `routes unuse` drops them; the desktop app has a **Subnet routes** section on the network page. With `flavor-netd` running, Flavor adds the chosen routes to its network adapter, so every program reaches those addresses over TCP and UDP; ping does not work through them. Nothing is used until you pick it. Default routes and Tailscale ranges are never offered, a route can be used from one network at a time, and `flavor-netd` refuses any route that overlaps one this computer already has, such as your LAN. The choice is kept per network. `flavorctl explain <address>` says when every program can reach an address ([#62](https://github.com/tame-gg/Flavor/issues/62)).

### Changed

- Subnet routes this machine advertises no longer forward connections to this machine's own addresses, so devices on the network cannot reach services that listen on this computer through them.

### Fixed

- In the desktop app, a device that stops offering itself as an exit node while you use it keeps its **Stop using as exit node** button.
- On Windows, system-wide names work for standard users. `flavord` checked the `flavor-netd` service by reading its process token, which only administrators may do, so for everyone else it never used the service ([#59](https://github.com/tame-gg/Flavor/issues/59)).
- On Windows, the DNS rule that `flavor-netd` writes lists its nameservers in a form Windows reads. Before, Windows saw no nameservers, so Flavor names did not resolve, and the effective policy could fail for other rules too ([#59](https://github.com/tame-gg/Flavor/issues/59)).

## [0.1.0-beta.9] - 2026-10-12

### Added

- Split DNS and search domains. A name under a domain that a network sends to its own nameservers, such as `wiki.corp.example`, is looked up through that network and resolves in `flavorctl explain`, `flavorctl forward`, the SOCKS5 proxy and system-wide names. Short names are completed with the network's search domains, so `git.intra` finds `git.intra.example.internal`; a name completed this way counts as much as a device hostname, so it is ambiguous next to a device of that name on another network. Nameservers given as DNS-over-HTTPS URLs are skipped ([#47](https://github.com/tame-gg/Flavor/issues/47)).
- `flavorctl dns [network]` lists each network's published names, split DNS domains with their nameservers, and search domains, also with `--json`. The desktop app shows the same on the network page.
- `flavorctl conflicts` and the Conflict Center list published names that more than one network uses.

### Fixed

- With system-wide names, a published name that points at an address outside the tailnet, such as a LAN address behind a subnet router, now resolves instead of returning no address.

## [0.1.0-beta.8] - 2026-10-12

### Added

- You can pick an exit node per network with `flavorctl exit-node list`, `set <network> <device>` and `clear <network>`. Destinations that match no device or route on any network, such as `203.0.113.7` or `example.com`, now leave through the exit node in `flavorctl forward` and the SOCKS5 proxy. Tailnet addresses and Flavor names never do. When two networks have an exit node, such destinations are ambiguous until `--network` or a preference picks one. `flavorctl devices` shows an `EXIT` column.
- You can advertise subnet routes per network with `flavorctl routes list`, `advertise <network> <cidr>...` and `withdraw <network> <cidr>...`, so devices on the network reach your LAN through this machine. Flavor forwards TCP connections for them; UDP is not forwarded. Each route shows as approved once the control server reports it; Headscale does not report subnet route approvals to the advertising machine. Default routes and ranges that overlap Tailscale addresses are refused. The chosen exit node and the advertised routes are kept across reconnects and daemon restarts ([#43](https://github.com/tame-gg/Flavor/issues/43)).
- Names that a network's DNS settings publish, such as Headscale `extra_records`, now resolve in `flavorctl explain`, `flavorctl forward`, the SOCKS5 proxy and the Connection Inspector, and they point at the network that published them. A name that two networks both publish is ambiguous, as for devices, and `--network` or a preference picks one. Split DNS and search domains are not covered yet ([#47](https://github.com/tame-gg/Flavor/issues/47)).
- On Windows, device names and published names such as `git.example.internal` now work in browsers and every other app, not only through `flavorctl forward` and the SOCKS5 proxy. The installer asks once for administrator rights to set up `flavor-netd`, a small Windows service that adds a Flavor network adapter and tells Windows to ask Flavor about those names. If you decline, everything else works as before; run `flavor-netd.exe install` from an administrator terminal later to add it. Uninstalling Flavor removes the service.
- The system-wide names helper now routes every device name and published name of your connected networks, not only `*.flavor.internal`, and keeps the list current as devices come and go.

## [0.1.0-beta.7] - 2026-10-10

### Fixed

- The Windows installer lists the publisher as tame-gg instead of lunarlabs. When you upgrade from v0.1.0-beta.6 by running the installer, it can't uninstall the old version first and says so; choose to install without uninstalling and continue. Silent upgrades, such as through winget, aren't affected.

## [0.1.0-beta.6] - 2026-10-09

### Added

- Windows support on x64 and ARM64 ([#32](https://github.com/tame-gg/Flavor/issues/32)):
  - `flavord` and `flavorctl` run on Windows. They talk over a named pipe that only your user account can open, and each side checks that the other runs as you. Port forwarding and the SOCKS5 proxy accept only connections from your own user, as on Linux ([#33](https://github.com/tame-gg/Flavor/pull/33)).
  - `flavord` runs without a console window and logs to `%LOCALAPPDATA%\flavor\flavord.log` ([#34](https://github.com/tame-gg/Flavor/pull/34)).
  - The desktop app runs on Windows, with a tray icon in the notification area ([#35](https://github.com/tame-gg/Flavor/pull/35), [#39](https://github.com/tame-gg/Flavor/pull/39)).
  - Releases include a per-user installer and a zip for each architecture, covered by the same SBOMs, checksums, signatures and attestations as the other downloads. The installer needs no administrator rights, starts `flavord` at sign-in, and is not code-signed yet ([#36](https://github.com/tame-gg/Flavor/pull/36)). The [Windows guide](https://github.com/tame-gg/Flavor/wiki/Windows) covers installing, upgrading and uninstalling.
  - On Windows, Flavor keeps its data and settings in `%LOCALAPPDATA%\flavor`, and `flavorctl diag` reports Windows Credential Manager as the secret store.
- `flavord --log-file PATH` appends the daemon log to a file instead of standard error, on every platform.
- CI runs the Go and Rust test suites on Windows (x64 and ARM64), and every release build installs, upgrades and uninstalls the Windows installer before publishing ([#37](https://github.com/tame-gg/Flavor/pull/37), [#40](https://github.com/tame-gg/Flavor/pull/40)).

### Fixed

- `flavord` on Windows accepts data folders owned by the Administrators group or SYSTEM instead of refusing to start with `unexpected owner` ([#38](https://github.com/tame-gg/Flavor/pull/38)).

## [0.1.0-beta.5] - 2026-10-09

### Added

- The daemon log records connect and disconnect requests per network, forward listeners starting and stopping with their network and target, SOCKS5 listeners starting and stopping, refused connections with the reason, including connections from another local user and failed upstream dials, and, at debug level, each connection opening and closing ([#20](https://github.com/tame-gg/Flavor/issues/20)).
- A [Homebrew tap](https://github.com/tame-gg/homebrew-tap) for macOS: `brew install tame-gg/tap/flavor` for the daemon and CLI, and `brew install --cask tame-gg/tap/flavor-desktop` for the app.

### Changed

- A Headscale control server address without a scheme, such as `vpn.example.com`, now means `https://vpn.example.com` instead of failing with `INVALID_CONTROL_URL`. `http://` is never assumed ([#18](https://github.com/tame-gg/Flavor/issues/18)).

### Fixed

- tsnet lines in the debug log show their values again instead of raw format strings. Sign-in links, auth keys and other key material are replaced with `[REDACTED]` ([#19](https://github.com/tame-gg/Flavor/issues/19)).

## [0.1.0-beta.4] - 2026-10-08

### Added

- macOS support on Intel and Apple Silicon ([#15](https://github.com/tame-gg/Flavor/issues/15)):
  - `flavord` and `flavorctl` run on macOS. The IPC socket accepts only your own user, and port forwarding and the SOCKS5 proxy accept only connections from your own user, as on Linux ([#17](https://github.com/tame-gg/Flavor/pull/17)).
  - The desktop app runs on macOS, with a menu bar icon that follows light and dark mode. With close-to-tray, clicking the app in the Dock shows the window again ([#22](https://github.com/tame-gg/Flavor/pull/22)).
  - A LaunchAgent starts `flavord` at login ([#21](https://github.com/tame-gg/Flavor/pull/21)).
  - Releases include `darwin-amd64` and `darwin-arm64` tarballs with `flavord`, `flavorctl`, `Flavor.app` and the LaunchAgent, covered by the same SBOMs, checksums, signatures and attestations as the Linux tarballs ([#23](https://github.com/tame-gg/Flavor/pull/23)). The app is ad-hoc signed but not notarized yet. The [macOS guide](https://github.com/tame-gg/Flavor/wiki/macOS) shows how to open it.
  - On macOS, Flavor keeps its data, settings and socket in `~/Library/Application Support/flavor`, and `flavorctl diag` reports the Keychain as the secret store.
- CI runs the Go and Rust test suites on macOS (Intel and Apple Silicon).

### Changed

- `flavord --synthetic-helper` stops at startup with a clear error on platforms other than Linux. System-wide names remain Linux-only.

### Fixed

- The `flavor` AUR package no longer builds an empty `flavor-debug` package ([#16](https://github.com/tame-gg/Flavor/pull/16)).

## [0.1.0-beta.3] - 2026-10-08

### Added

- `flavorctl --version`. Both `flavorctl --version` and `flavord --version` now print the version, the build commit and the protocol, for example `flavord 0.1.0-beta.3 (commit 1a2b3c4) protocol 1.3` ([#4](https://github.com/tame-gg/Flavor/issues/4)).
- Arch Linux packages on the AUR: [`flavor-bin`](https://aur.archlinux.org/packages/flavor-bin) repackages the signed release and [`flavor`](https://aur.archlinux.org/packages/flavor) builds from the signed tag.
- Documentation in the [project wiki](https://github.com/tame-gg/Flavor/wiki): install and verification, getting started, names and routing decisions, the `flavorctl` reference, system-wide names, troubleshooting, the security model and the architecture.
- `SECURITY.md` with private vulnerability reporting, `CONTRIBUTING.md`, a code of conduct, and issue and pull request templates.

### Changed

- `flavord`, `flavorctl` and `flavor-netd` are built as position-independent executables with full RELRO, and the desktop binary is stripped of its symbol table ([#1](https://github.com/tame-gg/Flavor/issues/1)). The Go binaries now need the system's dynamic loader, but still no shared libraries.
- The release workflow pins every GitHub Action to a commit SHA, runs on Node 24 actions, and builds without the Go and npm caches ([#2](https://github.com/tame-gg/Flavor/issues/2)).
- CI runs on Ubuntu 24.04, the same image as the release builds ([#3](https://github.com/tame-gg/Flavor/issues/3)).

### Fixed

- `scripts/generate-proto.sh` stops if `go env` fails instead of continuing with a broken `PATH` ([#5](https://github.com/tame-gg/Flavor/issues/5)).

## [0.1.0-beta.2] - 2026-10-08

### Changed

- The project is renamed from Lattice to Flavor. Binaries, paths, the polkit action, the SELinux and AppArmor policies, Flavor names (`*.flavor.internal`) and environment variables all use the new name.

### Added

- Upgrading from Lattice keeps everything: `install.sh` removes the Lattice installation first, and `flavord` moves `~/.local/share/lattice` and `~/.config/lattice` to the Flavor paths on its first start, including the database and every device identity.

## [0.1.0-beta.1] - 2026-10-08

First public beta, released as Lattice.

### Added

- Several Tailscale and Headscale networks at once, each as its own embedded Tailscale node with its own identity, managed by a per-user daemon (`flavord`), a desktop app and a CLI (`flavorctl`).
- One device list across networks, the Connection Inspector, the Conflict Center, network-qualified names, destination preferences and workspaces.
- Local port forwarding and a SOCKS5 proxy that reach services on a chosen network without root.
- Experimental system-wide names through the optional `flavor-netd` helper, confined by systemd sandboxing, polkit, AppArmor and SELinux.
- Release tarballs for x86_64 and arm64 with an installer and uninstaller, SBOMs, and `SHA256SUMS` signed with Sigstore and GPG, plus GitHub build-provenance attestations.

[Unreleased]: https://github.com/tame-gg/Flavor/compare/v0.1.0-beta.11...HEAD
[0.1.0-beta.11]: https://github.com/tame-gg/Flavor/compare/v0.1.0-beta.10...v0.1.0-beta.11
[0.1.0-beta.10]: https://github.com/tame-gg/Flavor/compare/v0.1.0-beta.9...v0.1.0-beta.10
[0.1.0-beta.9]: https://github.com/tame-gg/Flavor/compare/v0.1.0-beta.8...v0.1.0-beta.9
[0.1.0-beta.8]: https://github.com/tame-gg/Flavor/compare/v0.1.0-beta.7...v0.1.0-beta.8
[0.1.0-beta.7]: https://github.com/tame-gg/Flavor/compare/v0.1.0-beta.6...v0.1.0-beta.7
[0.1.0-beta.6]: https://github.com/tame-gg/Flavor/compare/v0.1.0-beta.5...v0.1.0-beta.6
[0.1.0-beta.5]: https://github.com/tame-gg/Flavor/compare/v0.1.0-beta.4...v0.1.0-beta.5
[0.1.0-beta.4]: https://github.com/tame-gg/Flavor/compare/v0.1.0-beta.3...v0.1.0-beta.4
[0.1.0-beta.3]: https://github.com/tame-gg/Flavor/compare/v0.1.0-beta.2...v0.1.0-beta.3
[0.1.0-beta.2]: https://github.com/tame-gg/Flavor/compare/v0.1.0-beta.1...v0.1.0-beta.2
[0.1.0-beta.1]: https://github.com/tame-gg/Flavor/releases/tag/v0.1.0-beta.1
