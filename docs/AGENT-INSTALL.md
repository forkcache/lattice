# Installing Lattice with an AI agent

You are an agent installing **Lattice**, two tool-window extensions for VS Code and Cursor, for the person who pointed you to this file. Follow the steps in order, verify each result and report what you did. The installation requires only the release archive and an editor; no Node.js, build step or repository checkout is needed.

## Extensions installed

| Extension        | ID                    | VSIX in the release archive  |
| ---------------- | --------------------- | ---------------------------- |
| Lattice Git      | `lattice.lattice-git` | `lattice-git-<version>.vsix` |
| Lattice Database | `lattice.lattice-db`  | `lattice-db-<version>.vsix`  |

The release archive is `lattice-<version>.zip` from [GitHub Releases](https://github.com/mustafaulker/lattice/releases/latest), or `dist/lattice-<version>.zip` inside this repository. It contains both VSIX files and both install guides (`INSTALL.md` and `AGENT-INSTALL.md`); both VSIX files share the archive version. Never mix files from different archives. Verify downloads against the release's `SHA256SUMS` file.

The two extensions are independent; install both unless the human requests otherwise. Neither sends telemetry, and neither VSIX contains credentials.

## Before you start

Ask only for information you cannot detect:

1. **Release archive location.** If the human does not specify it, use the latest GitHub release archive; inside this repository, use the latest `dist/lattice-*.zip` when present.
2. **Editor.** Detect it in step 1 and confirm the result.

Do not ask about settings, connection profiles or passwords; none are needed for installation.

## Step 1: Find the editor CLI

Pick the first command that exists and responds to `--version`:

```bash
command -v cursor code codium windsurf
```

If the desktop app is installed but its CLI is not on the `PATH`, call it by absolute path. macOS:

```bash
export CLI="/Applications/Cursor.app/Contents/Resources/app/bin/cursor"
# or: "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code"
"$CLI" --version
```

Linux: `which -a cursor code`; Windows: `where.exe cursor`, `where.exe code`.

A version response proves the CLI works. Do not compare it with a minimum version: Cursor reports its own application version, not the VS Code API version. Lattice requires VS Code **1.96.0 or newer**; older editors reject the installation with a `not compatible` error. Handle that error as described in the playbook and do not work around it.

## Step 2: Unpack and install

The archive contains a single directory, so extract it into a scratch directory and inspect it:

```bash
rm -rf /tmp/lattice-install && mkdir -p /tmp/lattice-install
unzip -q -o /path/to/lattice-<version>.zip -d /tmp/lattice-install
ls /tmp/lattice-install/lattice-<version>
```

```bash
"$CLI" --install-extension /tmp/lattice-install/lattice-<version>/lattice-git-<version>.vsix --force
"$CLI" --install-extension /tmp/lattice-install/lattice-<version>/lattice-db-<version>.vsix --force
```

`--force` turns a rerun into an update instead of an error, so the procedure is safe to repeat. Each install line must print `Extension 'lattice-git-<version>.vsix' was successfully installed.`

## Step 3: Verify

```bash
"$CLI" --list-extensions --show-versions | grep -i lattice
```

Both extension IDs must appear with the archive version:

```text
lattice.lattice-db@<version>
lattice.lattice-git@<version>
```

If a line is missing or shows another version, re-read the install output and follow the failure playbook.

## Step 4: Hand over to the human

The CLI cannot reload a window or open a tool window, so finish by telling the human:

1. Run **Developer: Reload Window** (`Ctrl/Cmd+Shift+P`). Extensions load at window start, so the Command Palette commands are available only after the reload.
2. Pick a command from the table below to open a tool window or run a data action.

`--list-extensions` is the completion check; anything after the reload is the human's verification.

## Optional steps for the human

| Task                                                    | Command                                                    |
| ------------------------------------------------------- | ---------------------------------------------------------- |
| Open the Git window                                     | `Lattice Git: Open Git Tool Window`                        |
| Open the database window                                | `Lattice Database: Open Database Tool Window`              |
| Copy profiles from pgAdmin, JetBrains or a Redis client | `Lattice Database: Import Connections from Another Client` |
| Delete every saved profile, after one confirmation      | `Lattice Database: Remove All Saved Connections`           |

The import reads other clients' files in place (pgAdmin 4, JetBrains IDEs, Another Redis Desktop Manager, RESP.app / Redis Desktop Manager, RedisInsight, `redis://` strings and JSON profiles) and never modifies them. JetBrains profiles include the login name from `dataSources.local.xml` and read passwords from `~/.pgpass` when configured; otherwise they prompt on first connect.

Connection profiles are stored per project or for every window; the import asks which. Passwords are stored in the system keychain through SecretStorage.

Settings an agent may be asked to change live under `lattice.git.*` and `lattice.db.*`: appearance (`ui.density`, `ui.typeScale`, `ui.radius`, `ui.motion`, `ui.fontFamily`, `ui.accent`, `ui.zebra`, `ui.monoValues`), Git-only `lattice.git.ui.relativeDates` and `lattice.git.statusBar`, and `lattice.db.maxRows`, `lattice.db.confirmWrites`, `lattice.db.connectTimeoutMs`, `lattice.db.historyLimit`. Change only the key the human names.

## Guardrails

- Do not edit `settings.json`, workspace files or a `.vscode` folder unless the human asks for a setting by name.
- Do not uninstall anything you did not install. Removing Lattice is `"$CLI" --uninstall-extension lattice.lattice-git` (and `lattice.lattice-db`) and only on request.
- Do not copy, print or upload `pgadmin4.db`, `dataSources.xml`, `~/.rdm` or any file holding a password. The import reads them in place; nothing needs to leave the machine.
- Do not install into an editor the human did not name.

## Failure playbook

| Symptom                                                                         | Cause                                                                       | Fix                                                                                                    |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `cursor: command not found` in Cursor                                           | The CLI shim was never installed                                            | Ask the human to run **Shell Command: Install 'cursor' command**, or use the absolute path from step 1 |
| `EACCES` while installing                                                       | Extensions directory is owned by root                                       | Install as the same user that runs the editor; never `sudo` the CLI                                    |
| `Unable to install extension … because it is not compatible with VS Code '<x>'` | Editor older than 1.96.0                                                    | Update the editor, then rerun step 2                                                                   |
| `Extension '…' was successfully installed` but `--list-extensions` is empty     | Commands went to a different editor (a second install or a remote/WSL host) | Run the same `--version` and `--list-extensions` on that editor or host                                |
| Commands missing after install                                                  | Window not reloaded                                                         | **Developer: Reload Window**                                                                           |
| Extensions installed in a remote window only                                    | Remote host has its own extension store                                     | Install on the remote host too, with the same VSIX                                                     |
| Import finds nothing                                                            | The other client stores its data elsewhere                                  | Point it at an explicit file, or check that client's data path; the picker names the file it read      |
| JetBrains profiles ask for a password                                           | JetBrains encrypts stored passwords                                         | Enter the password once, or configure `~/.pgpass` before importing                                     |

## One-shot run

Pass the release archive as the first argument. The script selects the CLI, stops on the first failed check and is safe to rerun:

```bash
ZIP="${1:?path to lattice-<version>.zip}"
CLI="$(command -v cursor || command -v code || true)"
[ -n "$CLI" ] || { echo "no editor CLI on PATH"; exit 1; }
"$CLI" --version
rm -rf /tmp/lattice-install && mkdir -p /tmp/lattice-install
unzip -q -o "$ZIP" -d /tmp/lattice-install
for vsix in /tmp/lattice-install/lattice-*/lattice-*.vsix; do
  "$CLI" --install-extension "$vsix" --force || exit 1
done
"$CLI" --list-extensions --show-versions | grep -i 'lattice' || exit 1
echo "Installed. Reload the window, then open a Lattice tool window from the Command Palette."
```
