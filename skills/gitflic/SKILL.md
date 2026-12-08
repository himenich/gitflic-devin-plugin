---
name: gitflic
description: Work with GitFlic projects, repositories, files, branches, commits, issues, merge requests, and CI pipelines through the gitflic MCP tools. Use when the user asks about GitFlic cloud or self-hosted repositories, GitFlic issues/MRs, or project automation.
---

# GitFlic

Use the `mcp__gitflic__*` tools for GitFlic API operations instead of hand-writing curl commands.

## Defaults

- The default instance is the GitFlic cloud API at `https://api.gitflic.ru`.
- A self-hosted instance can be selected with `GITFLIC_API_URL`; either the instance base URL or its `/rest-api` endpoint works.
- Always confirm the owner/project alias with `gitflic_list_projects` or the user when uncertain.
- The MCP server uses `GITFLIC_TOKEN`. If it is absent, it may fall back to a Git credential already stored for the configured API host; never print or commit that token.

## Common workflows

1. **Find a project**: call `gitflic_list_projects` with an optional `q`, then `gitflic_get_project`.
2. **Inspect code**: use `gitflic_list_branches`, `gitflic_list_files`, `gitflic_get_file`, `gitflic_list_commits`, and `gitflic_get_commit`.
3. **Triage issues**: use `gitflic_list_issues`, `gitflic_get_issue`, and `gitflic_list_issue_comments` before creating or editing anything.
4. **Review merge requests**: use `gitflic_list_merge_requests`, `gitflic_get_merge_request`, and `gitflic_get_merge_request_changes`.
5. **CI**: use `gitflic_list_pipelines` and `gitflic_list_pipeline_jobs`.

## Safety

- Read operations are safe. Write operations create or modify real remote objects.
- Before `gitflic_create_issue`, `gitflic_update_issue`, `gitflic_create_issue_comment`, `gitflic_create_merge_request`, or merge-request approve/merge/close/cancel tools, confirm the target project and object ID carefully.
- Treat `gitflic_merge_merge_request`, close/cancel tools, project creation, and `gitflic_api_request` as remote-write operations. Do not use them speculatively.
- Prefer structured tools. Use `gitflic_api_request` only when a needed endpoint is not covered.
- Never print, log, commit, or store the token. If authentication fails, report the HTTP status and endpoint, not credential material.
