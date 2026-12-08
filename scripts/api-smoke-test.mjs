#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const server = path.join(root, 'scripts', 'gitflic-mcp.js');
if (!process.env.GITFLIC_TEST_OWNER || !process.env.GITFLIC_TEST_PROJECT) {
  console.error('Set GITFLIC_TEST_OWNER and GITFLIC_TEST_PROJECT (plus GITFLIC_TOKEN, and GITFLIC_API_URL for self-hosted) before running this test.');
  process.exit(1);
}
const ownerAlias = process.env.GITFLIC_TEST_OWNER;
const projectAlias = process.env.GITFLIC_TEST_PROJECT;
const child = spawn(process.execPath, [server], {
  stdio: ['pipe', 'pipe', 'pipe'],
  env: { ...process.env }
});

let stdout = '';
let stderr = '';
const responses = new Map();
let nextId = 1;
child.stdout.on('data', chunk => {
  stdout += chunk.toString('utf8');
  let idx;
  while ((idx = stdout.indexOf('\n')) >= 0) {
    const line = stdout.slice(0, idx).trim();
    stdout = stdout.slice(idx + 1);
    if (!line) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id !== undefined) responses.set(msg.id, msg);
    } catch {}
  }
});
child.stderr.on('data', chunk => { stderr += chunk.toString('utf8'); });

function send(method, params = {}) {
  const id = nextId++;
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (responses.has(id)) return resolve(responses.get(id));
      if (Date.now() - start > 25000) return reject(new Error(`Timed out waiting for ${method}`));
      setTimeout(tick, 25);
    };
    tick();
  });
}
function toolText(response) {
  return response.result?.content?.[0]?.text || '';
}
async function call(name, args = {}) {
  const response = await send('tools/call', { name, arguments: args });
  return { ok: !response.result?.isError, text: toolText(response) };
}
function summarize(text) {
  try {
    const data = JSON.parse(text);
    if (Array.isArray(data)) return `array(${data.length})`;
    if (data?._embedded) {
      const key = Object.keys(data._embedded)[0];
      const arr = key && Array.isArray(data._embedded[key]) ? data._embedded[key] : [];
      return `page ${key}(${arr.length})`;
    }
    if (data && typeof data === 'object') return `object keys=${Object.keys(data).slice(0, 5).join(',')}`;
    return typeof data;
  } catch {
    return `text(${text.length})`;
  }
}

const base = { ownerAlias, projectAlias };
try {
  const init = await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'api-smoke', version: '0.1' } });
  if (!init.result?.serverInfo) throw new Error('initialize failed');
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }) + '\n');

  const checks = [
    ['gitflic_get_project', base],
    ['gitflic_list_branches', { ...base, size: 5 }],
    ['gitflic_list_files', { ...base, size: 5 }]
  ];
  const results = [];
  for (const [name, args] of checks) {
    const r = await call(name, args);
    results.push({ tool: name, ok: r.ok, result: r.ok ? summarize(r.text) : r.text.slice(0, 180) });
  }

  let filePath = process.env.GITFLIC_TEST_FILE || '';
  if (!filePath) {
    try {
      const filesResult = await call('gitflic_list_files', { ...base, size: 20 });
      const parsed = JSON.parse(filesResult.text);
      const embedded = parsed?._embedded ? Object.values(parsed._embedded)[0] : parsed;
      const list = Array.isArray(embedded) ? embedded : [];
      const first = list.flat().find(entry => entry && (entry.path || entry.name) && entry.isTree !== true && entry.tree !== true && !entry.isDirectory);
      filePath = first && (first.path || first.name) || '';
    } catch {}
  }
  const rest = [
    ['gitflic_get_file', { ...base, path: filePath || 'README.md' }],
    ['gitflic_list_commits', { ...base, size: 3 }],
    ['gitflic_list_issues', { ...base, size: 3 }],
    ['gitflic_list_merge_requests', { ...base, size: 3 }],
    ['gitflic_list_pipelines', { ...base, size: 3 }]
  ];
  for (const [name, args] of rest) {
    const r = await call(name, args);
    results.push({ tool: name, ok: r.ok, result: r.ok ? summarize(r.text) : r.text.slice(0, 180) });
  }
  console.log(JSON.stringify(results, null, 2));
  child.stdin.end();
  setTimeout(() => child.kill(), 500).unref();
  if (results.some(r => !r.ok)) process.exitCode = 1;
} catch (error) {
  console.error(error.message || String(error));
  if (stderr.trim()) console.error(stderr.trim().slice(0, 1000));
  child.kill();
  process.exitCode = 1;
}
