#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const server = path.join(root, 'scripts', 'gitflic-mcp.js');
const child = spawn(process.execPath, [server], {
  stdio: ['pipe', 'pipe', 'pipe'],
  env: { ...process.env, GITFLIC_API_URL: process.env.GITFLIC_API_URL || 'https://gitflic.example.com/rest-api' }
});

let stdout = '';
let stderr = '';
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

function send(msg) {
  child.stdin.write(JSON.stringify(msg) + '\n');
}
function waitFor(id, timeout = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (responses.has(id)) return resolve(responses.get(id));
      if (Date.now() - start > timeout) return reject(new Error(`Timed out waiting for response ${id}`));
      setTimeout(tick, 25);
    };
    tick();
  });
}

try {
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke-test', version: '0.1' } } });
  const init = await waitFor(1);
  if (!init.result?.serverInfo?.name) throw new Error('initialize did not return serverInfo');

  send({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });
  send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  const list = await waitFor(2);
  const tools = list.result?.tools || [];
  if (!tools.some(t => t.name === 'gitflic_list_projects')) throw new Error('gitflic_list_projects missing');

  send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'gitflic_list_projects', arguments: { size: 1 } } });
  const call = await waitFor(3, 25000);
  if (call.result?.isError) throw new Error(call.result.content?.[0]?.text || 'API smoke call failed');

  console.log(JSON.stringify({
    initialize: 'ok',
    tools: tools.length,
    apiSmoke: 'ok'
  }));
  child.stdin.end();
  setTimeout(() => child.kill(), 500).unref();
} catch (error) {
  console.error(error.message || String(error));
  if (stderr.trim()) console.error(stderr.trim().slice(0, 1000));
  child.kill();
  process.exitCode = 1;
}
