#!/usr/bin/env node

const { clearStoryboardPorts, normalizePorts } = require('../electron/port-cleanup');

function getPortsFromEnv() {
  const configuredPorts = process.env.STORYBOARD_CLEAR_PORTS || process.env.PORT || '3765';
  return normalizePorts(configuredPorts.split(',').map(port => port.trim()));
}

clearStoryboardPorts({ ports: getPortsFromEnv() })
  .then(result => {
    if (result.stopped.length === 0 && result.skipped.length === 0) {
      console.log(`[Port cleanup] No stale Storyboard Tool process found on port ${result.checkedPorts.join(', ')}.`);
    }
  })
  .catch(err => {
    console.warn(`[Port cleanup] Unable to inspect Storyboard Tool port: ${err.message}`);
  });
