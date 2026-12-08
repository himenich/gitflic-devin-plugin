#!/usr/bin/env node
'use strict';

const { spawnSync } = require('child_process');

const SERVER = { name: 'gitflic-mcp', version: '0.3.1' };
const DEFAULT_API = 'https://api.gitflic.ru';
let cachedToken = null;
let inputBuffer = Buffer.alloc(0);
let framing = null;

function apiBase() {
  const configured = [process.env.GITFLIC_API_URL, process.env.GITFLIC_URL]
    .find(value => value && !value.includes('${'));
  const raw = (configured || DEFAULT_API).replace(/\/+$/, '');
  let url;
  try { url = new URL(raw); } catch { return raw.endsWith('/rest-api') ? raw : `${raw}/rest-api`; }
  if (url.host === 'api.gitflic.ru') return `${url.protocol}//${url.host}${url.pathname === '/' ? '' : url.pathname}`.replace(/\/+$/, '');
  if (url.host === 'gitflic.ru' || url.host === 'www.gitflic.ru') return 'https://api.gitflic.ru';
  return raw.endsWith('/rest-api') ? raw : `${raw}/rest-api`;
}

function apiHost() {
  try { return new URL(apiBase()).host; } catch { return 'api.gitflic.ru'; }
}

function usableToken(value) {
  return value && !value.includes('${') ? value.trim() : '';
}

function tokenFromGitCredential() {
  const host = apiHost();
  const input = `protocol=https\nhost=${host}\n\n`;
  const attempts = [];
  if (process.platform === 'win32') {
    attempts.push(['git', ['-c', 'credential.helper=', '-c', 'credential.helper=wincred', 'credential', 'fill']]);
  }
  attempts.push(['git', ['credential', 'fill']]);

  for (const [cmd, args] of attempts) {
    try {
      const p = spawnSync(cmd, args, { input, encoding: 'utf8', timeout: 5000, windowsHide: true });
      if (p.error || p.status !== 0 || !p.stdout) continue;
      const fields = {};
      for (const line of p.stdout.split(/\r?\n/)) {
        const i = line.indexOf('=');
        if (i > 0) fields[line.slice(0, i)] = line.slice(i + 1);
      }
      if (fields.password) return fields.password.trim();
    } catch {}
  }
  return '';
}

function getToken() {
  if (cachedToken) return cachedToken;
  cachedToken = usableToken(process.env.GITFLIC_TOKEN) || tokenFromGitCredential();
  if (!cachedToken) {
    throw new Error('GitFlic token not found. Set GITFLIC_TOKEN or store a git credential for https://' + apiHost() + '.');
  }
  return cachedToken;
}

function qs(query = {}) {
  const p = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    p.set(key, String(value));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

function encodePathPart(value) {
  return encodeURIComponent(String(value));
}

function projectPath(ownerAlias, projectAlias) {
  return `/project/${encodePathPart(ownerAlias)}/${encodePathPart(projectAlias)}`;
}

async function api(method, path, options = {}) {
  if (!path.startsWith('/')) throw new Error('API path must start with /');
  const url = apiBase() + path + qs(options.query);
  const headers = { Authorization: `token ${getToken()}` };
  let body;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const response = await fetch(url, { method, headers, body });
  const text = await response.text();
  if (!response.ok) {
    const detail = text.replace(/\s+/g, ' ').slice(0, 500);
    throw new Error(`GitFlic API ${response.status} ${response.statusText}: ${detail}`);
  }
  if (!text) return null;
  const type = response.headers.get('content-type') || '';
  if (type.includes('json') || /^[\[{]/.test(text.trim())) {
    try { return JSON.parse(text); } catch {}
  }
  return text;
}

function unwrap(data) {
  if (!data) return data;
  if (data._embedded && typeof data._embedded === 'object') {
    for (const value of Object.values(data._embedded)) {
      if (Array.isArray(value)) return value;
    }
  }
  return data;
}

function page(args = {}) {
  return { page: args.page ?? 0, size: args.size ?? 30 };
}

function asObjects(ids) {
  return Array.isArray(ids) ? ids.map(id => ({ id })) : undefined;
}

function result(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

function required(value, name) {
  if (value === undefined || value === null || value === '') throw new Error(`Missing required argument: ${name}`);
  return value;
}

async function resolveCommitHash(ownerAlias, projectAlias, ref) {
  ref = ref || 'HEAD';
  if (/^[0-9a-f]{40}$/i.test(ref)) return ref;
  const branches = unwrap(await api('GET', `${projectPath(ownerAlias, projectAlias)}/branch`, { query: { size: 100 } }));
  const list = Array.isArray(branches) ? branches : [];
  const branch = list.find(b => b && (b.id === ref || b.title === ref || b.name === ref));
  if (!branch) {
    if (ref === 'HEAD') {
      const project = await api('GET', projectPath(ownerAlias, projectAlias));
      const fallback = project && (project.workBranch || project.defaultBranch);
      if (fallback && fallback !== ref) return resolveCommitHash(ownerAlias, projectAlias, fallback);
    }
    throw new Error(`Branch/ref not found: ${ref}`);
  }
  return branch.hash || branch.alias || branch.id;
}

const owner = { type: 'string', description: 'Project owner alias (user or team), for example myusername' };
const project = { type: 'string', description: 'Project alias, for example my-project' };
const paging = {
  page: { type: 'integer', minimum: 0, default: 0 },
  size: { type: 'integer', minimum: 1, maximum: 100, default: 30 }
};
const projectArgs = {
  type: 'object',
  properties: { ownerAlias: owner, projectAlias: project },
  required: ['ownerAlias', 'projectAlias'],
  additionalProperties: false
};

function withPaging(base) {
  return {
    type: 'object',
    properties: { ...base.properties, ...paging },
    required: base.required,
    additionalProperties: false
  };
}

const tools = [
  {
    name: 'gitflic_get_current_user',
    description: 'Get the authenticated GitFlic user. Useful for verifying token identity and scopes.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async () => result(await api('GET', '/user/me'))
  },
  {
    name: 'gitflic_list_projects',
    description: 'List GitFlic projects owned by the authenticated user, optionally filtered by title.',
    inputSchema: { type: 'object', properties: { q: { type: 'string' }, ...paging }, additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', '/project/my', { query: { q: a.q, ...page(a) } }))
  },
  {
    name: 'gitflic_get_project',
    description: 'Get detailed information about a GitFlic project.',
    inputSchema: projectArgs,
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', projectPath(required(a.ownerAlias, 'ownerAlias'), required(a.projectAlias, 'projectAlias'))))
  },
  {
    name: 'gitflic_create_project',
    description: 'Create a GitFlic project. This creates a real remote repository/project.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' }, alias: { type: 'string' },
        ownerAlias: { type: 'string', description: 'Owner user/team alias. Defaults to the authenticated user.' },
        ownerAliasType: { type: 'string', enum: ['USER', 'TEAM', 'COMPANY'], default: 'USER' },
        language: { type: 'string', default: 'markdown' }, description: { type: 'string' },
        isPrivate: { type: 'boolean', default: true }
      },
      required: ['title', 'alias'], additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: async a => {
      let ownerAlias = a.ownerAlias;
      if (!ownerAlias) {
        const me = await api('GET', '/user/me');
        ownerAlias = me && me.username;
        if (!ownerAlias) throw new Error('Could not resolve the authenticated user; pass ownerAlias explicitly.');
      }
      return result(await api('POST', '/project', { body: {
        title: required(a.title, 'title'), alias: required(a.alias, 'alias'), ownerAlias,
        ownerAliasType: a.ownerAliasType || 'USER', language: a.language || 'markdown', description: a.description || '',
        isPrivate: a.isPrivate !== false
      } }));
    }
  },
  {
    name: 'gitflic_list_branches',
    description: 'List branches in a GitFlic project.',
    inputSchema: withPaging(projectArgs),
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/branch`, { query: page(a) }))
  },
  {
    name: 'gitflic_list_commits',
    description: 'List commits in a GitFlic project, optionally restricted to a branch.',
    inputSchema: {
      type: 'object', properties: { ...projectArgs.properties, branch: { type: 'string' }, ...paging },
      required: projectArgs.required, additionalProperties: false
    },
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/commits`, { query: { branch: a.branch, ...page(a) } }))
  },
  {
    name: 'gitflic_get_commit',
    description: 'Get details for a commit by hash.',
    inputSchema: { type: 'object', properties: { ...projectArgs.properties, hash: { type: 'string' } }, required: ['ownerAlias', 'projectAlias', 'hash'], additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/commit/${encodePathPart(required(a.hash, 'hash'))}`))
  },
  {
    name: 'gitflic_list_files',
    description: 'List files/directories in a project path at a branch.',
    inputSchema: {
      type: 'object', properties: { ...projectArgs.properties, filepath: { type: 'string', default: '' }, branch: { type: 'string' }, ...paging },
      required: projectArgs.required, additionalProperties: false
    },
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/files`, { query: { filepath: a.filepath || '', branch: a.branch, ...page(a) } }))
  },
  {
    name: 'gitflic_get_file',
    description: 'Read a text file from a project at a branch or commit. Binary and very large files are rejected by the GitFlic API.',
    inputSchema: {
      type: 'object', properties: { ...projectArgs.properties, path: { type: 'string' }, ref: { type: 'string', default: 'HEAD' } },
      required: ['ownerAlias', 'projectAlias', 'path'], additionalProperties: false
    },
    annotations: { readOnlyHint: true },
    handler: async a => {
      const hash = await resolveCommitHash(a.ownerAlias, a.projectAlias, a.ref || 'HEAD');
      const content = await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/blob`, { query: { commitHash: hash, file: required(a.path, 'path') } });
      return result({ path: a.path, ref: a.ref || 'HEAD', commitHash: hash, encoding: 'utf8', content: String(content ?? '') });
    }
  },
  {
    name: 'gitflic_list_issues',
    description: 'List issues in a GitFlic project.',
    inputSchema: withPaging(projectArgs),
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/issue`, { query: page(a) }))
  },
  {
    name: 'gitflic_get_issue',
    description: 'Get an issue by project-local numeric ID.',
    inputSchema: { type: 'object', properties: { ...projectArgs.properties, localId: { type: 'integer' } }, required: ['ownerAlias', 'projectAlias', 'localId'], additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/issue/${a.localId}`))
  },
  {
    name: 'gitflic_create_issue',
    description: 'Create an issue in a GitFlic project.',
    inputSchema: {
      type: 'object', properties: { ...projectArgs.properties, title: { type: 'string' }, description: { type: 'string' }, status: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'CLOSED', 'COMPLETED'], default: 'OPEN' }, assignedUserIds: { type: 'array', items: { type: 'string' } }, labelIds: { type: 'array', items: { type: 'string' } } },
      required: ['ownerAlias', 'projectAlias', 'title', 'description'], additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: async a => result(await api('POST', `${projectPath(a.ownerAlias, a.projectAlias)}/issue`, { body: {
      title: required(a.title, 'title'), description: required(a.description, 'description'), status: { id: a.status || 'OPEN' },
      assignedUsers: asObjects(a.assignedUserIds) || [],
      labels: asObjects(a.labelIds) || []
    } }))
  },
  {
    name: 'gitflic_update_issue',
    description: 'Edit issue title, description, status, assignees, or labels.',
    inputSchema: {
      type: 'object', properties: { ...projectArgs.properties, localId: { type: 'integer' }, title: { type: 'string' }, description: { type: 'string' }, status: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'CLOSED', 'COMPLETED'] }, assignedUserIds: { type: 'array', items: { type: 'string' } }, labelIds: { type: 'array', items: { type: 'string' } } },
      required: ['ownerAlias', 'projectAlias', 'localId'], additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: async a => {
      const pp = projectPath(a.ownerAlias, a.projectAlias);
      const existing = await api('GET', `${pp}/issue/${a.localId}`);
      const body = {
        title: a.title !== undefined ? a.title : existing.title,
        description: a.description !== undefined ? a.description : existing.description,
        status: a.status !== undefined ? { id: a.status } : existing.status,
        assignedUsers: a.assignedUserIds !== undefined ? asObjects(a.assignedUserIds) : (existing.assignedUsers || []),
        labels: a.labelIds !== undefined ? asObjects(a.labelIds) : (existing.labels || [])
      };
      return result(await api('PUT', `${pp}/issue/${a.localId}/edit`, { body }));
    }
  },
  {
    name: 'gitflic_list_issue_comments',
    description: 'List comments for an issue.',
    inputSchema: { type: 'object', properties: { ...projectArgs.properties, localId: { type: 'integer' }, ...paging }, required: ['ownerAlias', 'projectAlias', 'localId'], additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/issue-discussion/${a.localId}`, { query: page(a) }))
  },
  {
    name: 'gitflic_create_issue_comment',
    description: 'Add a comment to an issue.',
    inputSchema: { type: 'object', properties: { ...projectArgs.properties, localId: { type: 'integer' }, note: { type: 'string' } }, required: ['ownerAlias', 'projectAlias', 'localId', 'note'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: async a => result(await api('POST', `${projectPath(a.ownerAlias, a.projectAlias)}/issue-discussion/${a.localId}/create`, { body: { note: required(a.note, 'note') } }))
  },
  {
    name: 'gitflic_list_merge_requests',
    description: 'List merge requests in a project.',
    inputSchema: withPaging(projectArgs),
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/merge-request/list`, { query: page(a) }))
  },
  {
    name: 'gitflic_get_merge_request',
    description: 'Get a merge request by project-local numeric ID.',
    inputSchema: { type: 'object', properties: { ...projectArgs.properties, localId: { type: 'integer' } }, required: ['ownerAlias', 'projectAlias', 'localId'], additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/merge-request/${a.localId}`))
  },
  {
    name: 'gitflic_get_merge_request_changes',
    description: 'Get changed files/diff metadata for a merge request.',
    inputSchema: { type: 'object', properties: { ...projectArgs.properties, localId: { type: 'integer' } }, required: ['ownerAlias', 'projectAlias', 'localId'], additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/merge-request/${a.localId}/changes`))
  },
  {
    name: 'gitflic_create_merge_request',
    description: 'Create a merge request. Branch values are branch names; project UUIDs are inferred when omitted.',
    inputSchema: {
      type: 'object', properties: { ...projectArgs.properties, title: { type: 'string' }, description: { type: 'string' }, sourceBranch: { type: 'string' }, targetBranch: { type: 'string' }, sourceProjectUuid: { type: 'string' }, targetProjectUuid: { type: 'string' }, squashCommit: { type: 'boolean' }, removeSourceBranch: { type: 'boolean' }, assignedUserIds: { type: 'array', items: { type: 'string' } } },
      required: ['ownerAlias', 'projectAlias', 'title', 'description', 'sourceBranch', 'targetBranch'], additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: async a => {
      let projectUuid = a.targetProjectUuid || a.sourceProjectUuid;
      if (!projectUuid) projectUuid = (await api('GET', projectPath(a.ownerAlias, a.projectAlias))).id;
      return result(await api('POST', `${projectPath(a.ownerAlias, a.projectAlias)}/merge-request`, { body: {
        title: required(a.title, 'title'), description: required(a.description, 'description'),
        sourceBranch: { id: required(a.sourceBranch, 'sourceBranch') }, targetBranch: { id: required(a.targetBranch, 'targetBranch') },
        sourceProject: { id: a.sourceProjectUuid || projectUuid }, targetProject: { id: a.targetProjectUuid || projectUuid },
        squashCommit: Boolean(a.squashCommit), removeSourceBranch: Boolean(a.removeSourceBranch),
        ...(asObjects(a.assignedUserIds) ? { assignedUsers: asObjects(a.assignedUserIds) } : {})
      } }));
    }
  },
  {
    name: 'gitflic_comment_merge_request',
    description: 'Create a general discussion/comment on a merge request.',
    inputSchema: { type: 'object', properties: { ...projectArgs.properties, localId: { type: 'integer' }, message: { type: 'string' } }, required: ['ownerAlias', 'projectAlias', 'localId', 'message'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false },
    handler: async a => result(await api('POST', `${projectPath(a.ownerAlias, a.projectAlias)}/merge-request/${a.localId}/discussions/create`, { body: { message: required(a.message, 'message') } }))
  },
  ...['approve', 'merge', 'close', 'cancel'].map(action => ({
    name: `gitflic_${action}_merge_request`,
    description: `${action === 'merge' ? 'Merge' : action[0].toUpperCase() + action.slice(1)} a merge request. This changes the remote project.`,
    inputSchema: { type: 'object', properties: { ...projectArgs.properties, localId: { type: 'integer' } }, required: ['ownerAlias', 'projectAlias', 'localId'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: action === 'merge' || action === 'close' || action === 'cancel' },
    handler: async a => result(await api('POST', `${projectPath(a.ownerAlias, a.projectAlias)}/merge-request/${a.localId}/${action}`, { body: {} }))
  })),
  {
    name: 'gitflic_list_pipelines',
    description: 'List CI/CD pipelines for a project.',
    inputSchema: withPaging(projectArgs),
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/cicd/pipeline`, { query: page(a) }))
  },
  {
    name: 'gitflic_list_pipeline_jobs',
    description: 'List jobs for a CI/CD pipeline.',
    inputSchema: { type: 'object', properties: { ...projectArgs.properties, localId: { type: 'integer' } }, required: ['ownerAlias', 'projectAlias', 'localId'], additionalProperties: false },
    annotations: { readOnlyHint: true },
    handler: async a => result(await api('GET', `${projectPath(a.ownerAlias, a.projectAlias)}/cicd/pipeline/${a.localId}/jobs`))
  },
  {
    name: 'gitflic_api_request',
    description: 'Call an arbitrary GitFlic REST API endpoint below /rest-api. Use only when no structured tool covers the operation. Path must start with /.',
    inputSchema: {
      type: 'object', properties: {
        method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], default: 'GET' },
        path: { type: 'string' }, query: { type: 'object', additionalProperties: true }, body: { additionalProperties: true }
      },
      required: ['path'], additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: true },
    handler: async a => result(await api(a.method || 'GET', required(a.path, 'path'), { query: a.query, body: a.body }))
  }
];

const toolMap = new Map(tools.map(t => [t.name, t]));

function publicTools() {
  return tools.map(({ handler, ...tool }) => tool);
}

async function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  const hasId = Object.prototype.hasOwnProperty.call(msg, 'id');
  try {
    if (msg.method === 'initialize') {
      if (hasId) send({
        jsonrpc: '2.0', id: msg.id,
        result: {
          protocolVersion: msg.params?.protocolVersion || '2025-06-18',
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER,
          instructions: 'Use the gitflic_* tools to inspect and manage GitFlic projects. Write tools perform real remote changes.'
        }
      });
      return;
    }
    if (msg.method === 'notifications/initialized' || msg.method === 'initialized') return;
    if (msg.method === 'ping') {
      if (hasId) send({ jsonrpc: '2.0', id: msg.id, result: {} });
      return;
    }
    if (msg.method === 'tools/list') {
      if (hasId) send({ jsonrpc: '2.0', id: msg.id, result: { tools: publicTools() } });
      return;
    }
    if (msg.method === 'tools/call') {
      if (!hasId) return;
      const name = msg.params?.name;
      const tool = toolMap.get(name);
      if (!tool) throw new Error(`Unknown tool: ${name}`);
      try {
        const value = await tool.handler(msg.params?.arguments || {});
        send({ jsonrpc: '2.0', id: msg.id, result: value });
      } catch (error) {
        send({ jsonrpc: '2.0', id: msg.id, result: { isError: true, content: [{ type: 'text', text: error.message || String(error) }] } });
      }
      return;
    }
    if (hasId) send({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: `Method not found: ${msg.method}` } });
  } catch (error) {
    if (hasId) send({ jsonrpc: '2.0', id: msg.id, error: { code: -32603, message: error.message || String(error) } });
  }
}

function send(msg) {
  const json = JSON.stringify(msg);
  if (framing === 'content-length') {
    const bytes = Buffer.byteLength(json, 'utf8');
    process.stdout.write(`Content-Length: ${bytes}\r\n\r\n${json}`);
  } else {
    process.stdout.write(json + '\n');
  }
}

function processLine(line) {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch (error) {
    process.stderr.write(`Invalid JSON-RPC line: ${error.message}\n`);
    return;
  }
  handleMessage(msg);
}

function drainInput() {
  while (inputBuffer.length) {
    if (!framing) {
      const prefix = inputBuffer.toString('utf8', 0, Math.min(inputBuffer.length, 64));
      framing = prefix.startsWith('Content-Length:') ? 'content-length' : 'ndjson';
    }
    if (framing === 'ndjson') {
      const idx = inputBuffer.indexOf(0x0a);
      if (idx < 0) return;
      const line = inputBuffer.slice(0, idx).toString('utf8').replace(/\r$/, '');
      inputBuffer = inputBuffer.slice(idx + 1);
      processLine(line);
      continue;
    }
    const text = inputBuffer.toString('utf8');
    const headerEnd = text.indexOf('\r\n\r\n');
    if (headerEnd < 0) return;
    const header = text.slice(0, headerEnd);
    const match = /Content-Length:\s*(\d+)/i.exec(header);
    if (!match) {
      inputBuffer = Buffer.alloc(0);
      return;
    }
    const length = Number(match[1]);
    const bodyStart = Buffer.byteLength(text.slice(0, headerEnd + 4), 'utf8');
    if (inputBuffer.length < bodyStart + length) return;
    const body = inputBuffer.slice(bodyStart, bodyStart + length).toString('utf8');
    inputBuffer = inputBuffer.slice(bodyStart + length);
    processLine(body);
  }
}

process.stdin.on('data', chunk => {
  inputBuffer = Buffer.concat([inputBuffer, chunk]);
  drainInput();
});
process.stdin.on('end', () => process.exit(0));
process.on('uncaughtException', error => {
  process.stderr.write(`${SERVER.name}: ${error.stack || error}\n`);
  process.exitCode = 1;
});
