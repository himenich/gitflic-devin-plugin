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
let nextId = 1;
const responses = new Map();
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
async function call(name, args = {}) {
  const response = await send('tools/call', { name, arguments: args });
  if (response.result?.isError) throw new Error(`${name}: ${response.result.content?.[0]?.text || 'tool error'}`);
  return JSON.parse(response.result?.content?.[0]?.text || 'null');
}

try {
  await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'write-smoke', version: '0.1' } });
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }) + '\n');

  const stamp = new Date().toISOString();
  const issue = await call('gitflic_create_issue', {
    ownerAlias, projectAlias,
    title: `MCP write smoke test ${stamp}`,
    description: 'Created by scripts/write-smoke-test.mjs to validate issue create/comment/update tools. Closed automatically.'
  });
  const localId = issue?.localId ?? issue?.id;
  if (!localId) throw new Error('created issue did not include localId/id');

  await call('gitflic_create_issue_comment', {
    ownerAlias, projectAlias, localId,
    note: 'Smoke-test comment created through the GitFlic MCP server.'
  });
  await call('gitflic_update_issue', {
    ownerAlias, projectAlias, localId,
    status: 'CLOSED'
  });

  console.log(JSON.stringify({ writeSmoke: 'ok', issueLocalId: localId }));
  child.stdin.end();
  setTimeout(() => child.kill(), 500).unref();
} catch (error) {
  console.error(error.message || String(error));
  if (stderr.trim()) console.error(stderr.trim().slice(0, 1000));
  child.kill();
  process.exitCode = 1;
}
