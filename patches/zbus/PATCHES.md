# zbus 5.19.0 patch

This directory contains zbus 5.19.0 from crates.io, patched for
[RUSTSEC-2026-0724](https://rustsec.org/advisories/RUSTSEC-2026-0724) /
[GHSA-pw6x-mf6v-82h4](https://github.com/advisories/GHSA-pw6x-mf6v-82h4).

The advisory is fixed in zbus 6.9.0. `tauri-plugin-opener` and
`tauri-plugin-single-instance` currently require zbus 5.x, and the 5.x series
has no fixed release yet ([zbus#2264](https://github.com/z-galaxy/zbus/issues/2264)).

Changes from the crates.io release:

- Ignore header fields whose codes are unknown, and keep rejecting code 0,
  adapted from [zbus#2251](https://github.com/z-galaxy/zbus/pull/2251).
- Ignore unknown message header flag bits instead of rejecting the message,
  matching zbus 6.x.

Remove this patched copy and the `[patch.crates-io]` / `exclude` entries in
the root `Cargo.toml` once a fixed zbus 5.x release is available or the Tauri
plugins move to zbus 6.

It lives under `patches/` rather than `vendor/` because Go treats a top-level
`vendor/` directory as vendored Go dependencies.
