# Yule Vault Inherit

One-way inheritance of selected Obsidian settings from a source vault to a chosen destination vault. It is not a note synchronization service and never copies a whole vault.

## Installation (Windows desktop)

Install with BRAT by adding `Yu1e/obsidian-vault-inherit`, or place the release's `main.js` and `manifest.json` in the `.obsidian/plugins/yule-vault-inherit` directory in the **source** vault. Enable the plugin in Community plugins. Keep this plugin in the source only. The current interface is Russian.

1. Open Settings → Yule Vault Inherit, choose the destination vault from the registered vaults.
2. With the source open, check the destination once while open and once while closed.
3. Choose the plugin transfer modes. New plugins are detected automatically; select a mode for each once. The choices can be changed later.
4. Choose whether to inherit hotkeys, specific editor and appearance settings, and the new attachment directory. Unselected settings stay independent.
5. Launch the destination with the ribbon icon or command. Optionally create a Windows desktop shortcut (requires Advanced URI).

The destination must be closed during transfer. If it is already open, the plugin does not synchronize it. Existing files are checked and backed up before writes. An excluded plugin is not uninstalled. Code-only mode leaves data.json untouched; code-and-settings mode replaces data.json with the source copy, so only use it for plugins whose settings should be shared. Individual known plugins have a managed policy option. Auth — Authorship Highlighter supports code-and-settings mode; its authorship database, if present, remains local to each vault. Non-standard additional plugin files are not copied blindly.

Note Toolbar's managed mode follows literal references to supported template and script files in the configured service directories. Templater command registrations are inherited selectively; automatic creation/startup rules are not copied. The plugin cannot infer arbitrary dynamic JavaScript dependencies. Literal Note Toolbar references to files already missing in both vaults are reported as stale rather than blocking launch. Numbered conflict-copy CSS files are ignored only when the canonical styles.css exists.

The plugin's own settings remain in the source vault's local data.json. Updates via BRAT use the same plugin ID and replace the release files, not that data file. This repository contains no vault settings or paths.

## Development

Requires Node.js 20+. Run `node --check main.js` and `node test.cjs`. These tests use temporary directories and mock the Obsidian environment, not a live Windows installation.
