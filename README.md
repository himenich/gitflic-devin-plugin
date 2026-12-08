# GitFlic Devin Plugin

Devin plugin that provides a local MCP server for GitFlic. It exposes structured tools for projects, branches, commits, files, issues, merge requests, and CI/CD pipelines.

The default API endpoint is the hosted GitFlic cloud service:

```text
https://api.gitflic.ru
```

For a self-hosted instance, set `GITFLIC_API_URL` when connecting the plugin's MCP server. Either the instance base URL or its `/rest-api` URL works, for example:

```text
https://gitflic.example.com
https://gitflic.example.com/rest-api
```

## What is included

- `gitflic_list_projects`, `gitflic_get_project`, `gitflic_create_project`
- `gitflic_list_branches`, `gitflic_list_commits`, `gitflic_get_commit`
- `gitflic_list_files`, `gitflic_get_file`
- issue list/get/create/update/comment tools
- merge request list/get/changes/create/comment/approve/merge/close/cancel tools
- CI pipeline list/job tools
- `gitflic_api_request` for endpoints not covered by structured tools

The MCP server is dependency-free Node.js and implements the MCP stdio protocol directly.

## Authentication

Create a GitFlic API token with the scopes needed for the operations you want:

- `USER_READ`
- `PROJECT_READ`
- `PROJECT_WRITE` and/or `PROJECT_EDIT` for write operations
- `REPOSITORY_READ` and `REPOSITORY_WRITE` if the same token is also used for Git over HTTPS

Do not commit the token.

Resolution order used by `scripts/gitflic-mcp.js`:

1. `GITFLIC_TOKEN` environment variable / plugin credential substitution.
2. On Windows, the git credential stored for the configured API host in Windows Credential Manager.
3. As a fallback on other platforms, `git credential fill` for the configured API host.

`GITFLIC_API_URL` or `GITFLIC_URL` selects the instance. If unset or left as an unresolved plugin placeholder, the server uses `https://api.gitflic.ru`. For self-hosted instances, values may include or omit `/rest-api`. `https://gitflic.ru` is normalized to `https://api.gitflic.ru`.

## Install

Recommended on this machine — install from GitFlic:

```powershell
& "$env:LOCALAPPDATA\Programs\Devin\resources\app\extensions\windsurf\devin\bin\devin.exe" plugins install https://gitflic.example.com/project/exampleuser/gitflic-devin-plugin.git
```

For linked development you can use:

```powershell
devin plugins install --local D:\project\gitflic-devin-plugin
```

On Windows, `--local` requires permission to create symlinks (Developer Mode or an appropriately privileged terminal). Installing from the Git URL does not.

Then start a new Devin session and use `/gitflic:gitflic` or ask Devin to work with GitFlic.

## Security notes

- Write tools perform real remote changes. Merge, close, cancel, project creation, issue creation/editing, and raw API calls should be deliberate.
- `gitflic_api_request` is an escape hatch for the full REST API and can be destructive.
- The plugin contains no credentials. `${GITFLIC_TOKEN}` is a placeholder resolved by the user's plugin/MCP credential setup.
- The Windows fallback only reads the already configured Git credential; it does not write or display it.

## Local smoke test

```bash
node --check scripts/gitflic-mcp.js
```

A protocol-level test can pipe JSON-RPC messages into the server; see `scripts/smoke-test.mjs`.
