#!/usr/bin/env node

import { readFile } from 'node:fs/promises';

const command = process.argv[2];
const inputPath = process.argv[3];
const baseUrl = (process.env.STORYBOARD_API_BASE_URL || '').replace(/\/$/, '');
const token = process.env.STORYBOARD_AGENT_TOKEN || process.env.AGENT_API_TOKEN || '';

if (!baseUrl) {
  console.error('Set STORYBOARD_API_BASE_URL, for example http://192.168.1.42:3000');
  process.exit(2);
}

if (!token) {
  console.error('Set STORYBOARD_AGENT_TOKEN to the token configured on the PC.');
  process.exit(2);
}

const routes = {
  health: { method: 'GET', path: '/api/agent/health' },
  project: { method: 'GET', path: '/api/agent/project' },
  'reorder-storyboard': { method: 'POST', path: '/api/agent/storyboard/cards/reorder', needsBody: true }
};

if (!command || !routes[command]) {
  console.error(`Usage: node scripts/storyboard-api-client.mjs <${Object.keys(routes).join('|')}>`);
  process.exit(2);
}

const route = routes[command];
let body;

if (route.needsBody) {
  if (!inputPath) {
    console.error(`Command "${command}" requires a JSON input file.`);
    process.exit(2);
  }
  body = await readFile(inputPath, 'utf8');
}

const response = await fetch(`${baseUrl}${route.path}`, {
  method: route.method,
  headers: {
    Authorization: `Bearer ${token}`,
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
