#!/usr/bin/env node

import { readFile } from 'node:fs/promises';

const command = process.argv[2];
const commandArgs = process.argv.slice(3);
const inputPath = commandArgs[0];
const baseUrl = (process.env.STORYBOARD_API_BASE_URL || '').replace(/\/$/, '');
const token = process.env.STORYBOARD_AGENT_TOKEN || process.env.AGENT_API_TOKEN || '';

let agentType = process.env.STORYBOARD_AGENT_TYPE || 'OpenClaw';
const agentNameParts = [];
for (let index = 1; index < commandArgs.length; index += 1) {
  if (commandArgs[index] === '--type' && commandArgs[index + 1]) {
    agentType = commandArgs[index + 1];
    index += 1;
    continue;
  }
  agentNameParts.push(commandArgs[index]);
}
const agentName = agentNameParts.join(' ') || process.env.STORYBOARD_AGENT_NAME || 'OpenClaw';

if (!baseUrl) {
  console.error('Set STORYBOARD_API_BASE_URL, for example http://192.168.1.42:3765');
  process.exit(2);
}

const routes = {
  pair: { method: 'POST', path: '/api/agent/pair', noAuth: true },
  health: { method: 'GET', path: '/api/agent/health' },
  project: { method: 'GET', path: '/api/agent/project' },
  'reorder-storyboard': { method: 'POST', path: '/api/agent/storyboard/cards/reorder', needsBody: true }
};

const commands = [...Object.keys(routes), 'api'];

if (!command || !commands.includes(command)) {
  console.error(`Usage: node scripts/storyboard-api-client.mjs <${commands.join('|')}>`);
  console.error('Pairing: node scripts/storyboard-api-client.mjs pair <pairing-code> [display-name] [--type OpenClaw]');
  console.error('Main API: node scripts/storyboard-api-client.mjs api <GET|POST|PUT|DELETE> /api/path [json-body-file]');
  process.exit(2);
}

let route = routes[command];
let body;

if (command === 'api') {
  const method = (commandArgs[0] || '').toUpperCase();
  const apiPath = commandArgs[1] || '';
  const bodyPath = commandArgs[2];

  if (!['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(method) || !apiPath.startsWith('/api/')) {
    console.error('Command "api" requires: api <GET|POST|PUT|DELETE|PATCH> /api/path [json-body-file]');
    process.exit(2);
  }

  route = { method, path: apiPath, needsBody: Boolean(bodyPath), bodyPath };
}

if (!route.noAuth && !token) {
  console.error('Set STORYBOARD_AGENT_TOKEN to a paired agent token.');
  process.exit(2);
}

if (command === 'pair') {
  if (!inputPath) {
    console.error('Command "pair" requires the pairing code shown in Storyboard Tool settings.');
    process.exit(2);
  }
  body = JSON.stringify({ code: inputPath, name: agentName, type: agentType });
}

if (route.needsBody) {
  const bodyPath = route.bodyPath || inputPath;
  if (!bodyPath) {
    console.error(`Command "${command}" requires a JSON input file.`);
    process.exit(2);
  }
  body = await readFile(bodyPath, 'utf8');
}

const response = await fetch(`${baseUrl}${route.path}`, {
  method: route.method,
  headers: {
    ...(!route.noAuth ? { Authorization: `Bearer ${token}` } : {}),
    ...(body ? { 'Content-Type': 'application/json' } : {})
  },
  body
});

const text = await response.text();
let responseBody;
try {
  responseBody = text ? JSON.parse(text) : null;
} catch {
  responseBody = text;
}

if (!response.ok) {
  console.error(JSON.stringify({
    ok: false,
    status: response.status,
    body: responseBody
  }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify(responseBody, null, 2));
