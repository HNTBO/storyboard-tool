const { execFile } = require('child_process');

function execFileText(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(command, args, { encoding: 'utf8', windowsHide: true, ...options }, (error, stdout, stderr) => {
      if (error) {
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
        return;
      }

      resolve(stdout || '');
    });
  });
}

function normalizePorts(ports) {
  const values = Array.isArray(ports) ? ports : [ports];
  return [...new Set(values
    .map(port => Number(port))
    .filter(port => Number.isInteger(port) && port > 0 && port < 65536))];
}

function normalizeProcessList(value) {
  if (!value || !String(value).trim()) return [];

  try {
    const parsed = JSON.parse(value);
    if (!parsed) return [];
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
}

async function getWindowsPortProcesses(ports) {
  const portList = ports.join(',');
  const command = `
$ports = @(${portList})
$items = foreach ($port in $ports) {
  Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
    $process = Get-CimInstance Win32_Process -Filter "ProcessId=$($_.OwningProcess)" -ErrorAction SilentlyContinue
    [PSCustomObject]@{
      port = $port
      pid = [int]$_.OwningProcess
      name = $process.Name
      commandLine = $process.CommandLine
      executablePath = $process.ExecutablePath
    }
  }
}
@($items) | ConvertTo-Json -Compress
`;

  const stdout = await execFileText('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy',
    'Bypass',
    '-Command',
    command
  ], { timeout: 10000, maxBuffer: 1024 * 1024 });

  return normalizeProcessList(stdout);
}

async function getUnixPortProcesses(ports) {
  const processes = [];

  for (const port of ports) {
    try {
      const stdout = await execFileText('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], {
        timeout: 10000
      });
      const pids = [...new Set(stdout.split(/\s+/).map(pid => Number(pid)).filter(Boolean))];

      for (const pid of pids) {
        let commandLine = '';
        let name = '';

        try {
          commandLine = (await execFileText('ps', ['-p', String(pid), '-o', 'args='], { timeout: 5000 })).trim();
        } catch { }

        try {
          name = (await execFileText('ps', ['-p', String(pid), '-o', 'comm='], { timeout: 5000 })).trim();
        } catch { }

        processes.push({ port, pid, name, commandLine, executablePath: '' });
      }
    } catch { }
  }

  return processes;
}

async function getPortProcesses(ports) {
  if (process.platform === 'win32') {
    return getWindowsPortProcesses(ports);
  }

  return getUnixPortProcesses(ports);
}

function processLooksLikeStoryboard(processInfo) {
  const haystack = [
    processInfo.name,
    processInfo.commandLine,
    processInfo.executablePath
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replace(/\\/g, '/');

  return [
    'storyboard_tool',
    'storyboard tool',
    'castlevania-storyboard',
    '/storyboard_tool/',
    '/storyboard tool/',
    'server.js'
  ].some(marker => haystack.includes(marker));
}

function processIsAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function stopProcess(pid, logger) {
  try {
    process.kill(pid, 'SIGTERM');
  } catch (err) {
    if (err.code !== 'ESRCH') {
      logger.warn(`[Port cleanup] Could not stop PID ${pid}: ${err.message}`);
      return false;
    }
  }

  await delay(800);

  if (!processIsAlive(pid)) {
    return true;
  }

  try {
    process.kill(pid, 'SIGKILL');
  } catch (err) {
    if (err.code !== 'ESRCH') {
      logger.warn(`[Port cleanup] Could not force-stop PID ${pid}: ${err.message}`);
      return false;
    }
  }

  await delay(400);
  return !processIsAlive(pid);
}

async function clearStoryboardPorts({ ports, logger = console, skipPids = [] } = {}) {
  const targetPorts = normalizePorts(ports);
  if (targetPorts.length === 0) {
    return { checkedPorts: [], stopped: [], skipped: [] };
  }

  const skipPidSet = new Set([process.pid, ...skipPids.filter(Boolean)].map(Number));
  const processes = await getPortProcesses(targetPorts);
  const byPid = new Map();

  for (const processInfo of processes) {
    const pid = Number(processInfo.pid);
    if (!pid || skipPidSet.has(pid)) continue;

    if (!byPid.has(pid)) {
      byPid.set(pid, { ...processInfo, ports: new Set() });
    }

    byPid.get(pid).ports.add(Number(processInfo.port));
  }

  const stopped = [];
  const skipped = [];

  for (const processInfo of byPid.values()) {
    const portsForProcess = [...processInfo.ports].sort((a, b) => a - b);

    if (!processLooksLikeStoryboard(processInfo)) {
      skipped.push({
        pid: processInfo.pid,
        ports: portsForProcess,
        reason: 'process did not look like Storyboard Tool'
      });
      logger.warn(`[Port cleanup] Port ${portsForProcess.join(', ')} is in use by PID ${processInfo.pid}, but it does not look like Storyboard Tool. Leaving it alone.`);
      continue;
    }

    logger.log(`[Port cleanup] Stopping stale Storyboard Tool process PID ${processInfo.pid} on port ${portsForProcess.join(', ')}.`);
    const success = await stopProcess(Number(processInfo.pid), logger);

    if (success) {
      stopped.push({ pid: processInfo.pid, ports: portsForProcess });
    } else {
      skipped.push({ pid: processInfo.pid, ports: portsForProcess, reason: 'stop failed' });
    }
  }

  return { checkedPorts: targetPorts, stopped, skipped };
}

module.exports = {
  clearStoryboardPorts,
  normalizePorts
};
