# GitFlic Devin Plugin

[Русская версия](README.ru.md)

A Devin plugin that provides a local MCP server for GitFlic. It exposes structured tools for projects, repositories, branches, commits, files, issues, merge requests, and CI/CD pipelines.

The plugin works with:

- **GitFlic Cloud** by default: `https://api.gitflic.ru`
- **Self-hosted GitFlic** when `GITFLIC_API_URL` is set, for example `https://gitflic.example.com` or `https://gitflic.example.com/rest-api`

## Features

- Current user and project lookup
- Project creation
- Branch, commit, file, and directory inspection
- Issue list/get/create/update/comment tools
- Merge request list/get/changes/create/comment/approve/merge/close/cancel tools
- CI/CD pipeline and job inspection
- `gitflic_api_request` for REST endpoints not covered by structured tools
- Dependency-free Node.js MCP stdio server

## Requirements

- Node.js 18 or newer available as `node` on `PATH`
- Devin CLI or Devin Desktop
- A GitFlic access token

Recommended token scopes:

| Purpose | Scopes |
| --- | --- |
| Read-only usage | `USER_READ`, `PROJECT_READ` |
| Issues, merge requests, project editing | `PROJECT_EDIT` in addition to read scopes |
| Creating projects | `PROJECT_WRITE` |
| Using the same token for Git over HTTPS | `REPOSITORY_READ`, `REPOSITORY_WRITE` |

Do not commit the token to any repository.

## Installation order

### 1. Choose the GitFlic instance

For **GitFlic Cloud**:

- `GITFLIC_API_URL` can be empty or set to `https://api.gitflic.ru`
- use a token created on `gitflic.ru`

For **self-hosted GitFlic**:

- set `GITFLIC_API_URL` to the instance base URL or REST API URL
- use a token created on that instance

Examples:

```text
https://gitflic.example.com
https://gitflic.example.com/rest-api
```

### 2. Install the plugin

#### Option A — install from a public git repository

This is the preferred option for Devin CLI/Desktop because updates can be fetched with `devin plugins update`.

```powershell
devin plugins install https://github.com/himenich/gitflic-devin-plugin.git
```

If `devin` is not on `PATH` on Windows, use the bundled CLI path:

```powershell
& "$env:LOCALAPPDATA\Programs\Devin\resources\app\extensions\windsurf\devin\bin\devin.exe" plugins install https://github.com/himenich/gitflic-devin-plugin.git
```

Alternatively, install from the GitFlic mirror:

```powershell
devin plugins install https://gitflic.example.com/project/exampleuser/gitflic-devin-plugin.git
```

If you are not logged in yet:

```powershell
devin auth login
```

Then start a new Devin session.

#### Option B — automated installation script

On Windows PowerShell:

```powershell
.\install.ps1
```

On macOS/Linux:

```bash
./install.sh
```

Both scripts install the plugin from the public GitHub repository. Pass a different git URL as the first argument if needed.

For linked local development on Windows:

```powershell
.\install.ps1 -Local
```

On Windows, `--local` installs require permission to create symlinks. If that fails, install from the git URL instead.

#### Option C — upload a ZIP in Customize

Use this option when you want the plugin to appear in **Customize → Plugins** for cloud sessions, or when Devin Cloud cannot access the git repository.

1. Download the latest plugin ZIP asset from [GitHub Releases](https://github.com/himenich/gitflic-devin-plugin/releases), or build it yourself:

   ```powershell
   .\scripts\package-plugin.ps1
   ```

   On macOS/Linux:

   ```bash
   ./scripts/package-plugin.sh
   ```

2. Open **Customize → Plugins**.
3. Click **+** / **Add plugin → Upload .zip**.
4. Select the downloaded ZIP or the generated file from `dist/`, for example `dist/gitflic-devin-plugin-v0.3.0.zip`.
5. Choose the desired scope, usually **Myself** for personal use.
6. Open **Customize → MCPs**, find **gitflic**, and click **Connect**.

A ZIP upload is a snapshot. After changing the plugin, build and upload a new ZIP.

### 3. Connect the MCP server

In **Customize → MCPs → gitflic → Connect**, configure:

| Field | GitFlic Cloud | Self-hosted GitFlic |
| --- | --- | --- |
| `GITFLIC_TOKEN` | Token from `gitflic.ru` | Token from your self-hosted instance |
| `GITFLIC_API_URL` | Empty or `https://api.gitflic.ru` | `https://gitflic.example.com` or `https://gitflic.example.com/rest-api` |

For this project's original self-hosted installation, the URL is:

```text
https://gitflic.example.com
```

### 4. Verify the installation

Start a new Devin session and run:

```text
/gitflic:gitflic
```

Or ask Devin:

```text
List my GitFlic projects
```

The MCP tools are named `mcp__gitflic__*`.

## Manual MCP configuration

If you do not want to install the plugin but want to run the MCP server directly, copy `mcp_config.example.json`, adjust the absolute path to `scripts/gitflic-mcp.js`, and place the configuration in the appropriate Devin MCP config file.

## Development install

Clone the repository and run:

```powershell
devin plugins install --local <path-to-checkout>
```

Local-folder plugins are linked, so edits apply to the next Devin session. On Windows this requires symlink permission.

## Local validation

```bash
node --check scripts/gitflic-mcp.js
node scripts/smoke-test.mjs
```

By default the smoke tests use the original self-hosted test instance `https://gitflic.example.com/rest-api`. Set `GITFLIC_API_URL` and `GITFLIC_TOKEN` explicitly to test another instance.

Additional validation scripts:

```bash
node scripts/api-smoke-test.mjs
node scripts/write-smoke-test.mjs
```

`write-smoke-test.mjs` creates real test objects in the selected project, comments on them, and closes them. Use it only in a disposable/test project.

## Security notes

- The repository and plugin package contain no credentials.
- `${GITFLIC_TOKEN}` and `${GITFLIC_API_URL}` are placeholders resolved through the plugin/MCP connection setup.
- Write tools perform real remote changes. Merge, close, cancel, project creation, issue creation/editing, and raw API calls should be deliberate.
- `gitflic_api_request` is an escape hatch for the full REST API and can be destructive.
- The optional git-credential fallback only reads an already configured credential for the selected API host; it does not write or display it.

## Repository mirrors

- GitHub: `https://github.com/himenich/gitflic-devin-plugin`
- GitFlic: `https://gitflic.example.com/project/exampleuser/gitflic-devin-plugin`

## License

MIT — see [LICENSE](LICENSE).
