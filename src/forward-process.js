const { closeSync, openSync, readFileSync } = require("node:fs");
const { rm } = require("node:fs/promises");
const { basename, join, relative, resolve } = require("node:path");
const { spawn } = require("node:child_process");

async function startForward({ binaryPath, websocketUrl, ticket, localPort, workDir }) {
  const logPath = join(workDir, "platformd-forward.log");
  const logDescriptor = openSync(logPath, "a", 0o600);
  let child;
  try {
    child = spawn(binaryPath, ["--url", websocketUrl, "--local-port", String(localPort)], {
      cwd: workDir,
      detached: true,
      env: { ...process.env, PLATFORMD_FORWARD_TICKET: ticket },
      stdio: ["ignore", logDescriptor, logDescriptor],
    });
    await new Promise((resolveSpawn, rejectSpawn) => {
      child.once("spawn", resolveSpawn);
      child.once("error", rejectSpawn);
    });
  } finally {
    closeSync(logDescriptor);
  }
  child.unref();
  return { child, logPath };
}

async function waitForReady(child, logPath, localPort, timeoutMilliseconds = 10000) {
  const readyLine = `Forwarding 127.0.0.1:${localPort} to the platformd resource`;
  const deadline = Date.now() + timeoutMilliseconds;
  while (Date.now() < deadline) {
    const log = readLog(logPath);
    if (log.includes(readyLine)) {
      return;
    }
    if (child.exitCode !== null) {
      throw new Error(`platformd-forward exited before becoming ready${logSuffix(log)}`);
    }
    await delay(100);
  }
  throw new Error(`platformd-forward did not become ready within 10 seconds${logSuffix(readLog(logPath))}`);
}

async function stopForward(pid, timeoutMilliseconds = 3000) {
  if (!Number.isSafeInteger(pid) || pid < 2 || !isAlive(pid)) {
    return;
  }
  signalProcessGroup(pid, "SIGTERM");
  const deadline = Date.now() + timeoutMilliseconds;
  while (Date.now() < deadline) {
    if (!isAlive(pid)) {
      return;
    }
    await delay(100);
  }
  signalProcessGroup(pid, "SIGKILL");
}

async function removeWorkDir(workDir, temporaryRoot) {
  if (!workDir) {
    return;
  }
  const resolvedDirectory = resolve(workDir);
  const resolvedRoot = resolve(temporaryRoot);
  const pathFromRoot = relative(resolvedRoot, resolvedDirectory);
  if (
    !pathFromRoot ||
    pathFromRoot.startsWith("..") ||
    basename(resolvedDirectory).startsWith("platformd-port-forward-") === false
  ) {
    throw new Error("refusing to remove an unexpected action work directory");
  }
  await rm(resolvedDirectory, { force: true, recursive: true });
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error?.code === "EPERM") {
      return true;
    }
    return false;
  }
}

function signalProcessGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
  } catch (error) {
    if (error?.code !== "ESRCH") {
      throw error;
    }
  }
}

function readLog(logPath) {
  try {
    return readFileSync(logPath, "utf8").trim();
  } catch (error) {
    if (error?.code === "ENOENT") {
      return "";
    }
    throw error;
  }
}

function logSuffix(log) {
  return log ? `: ${log}` : "";
}

function delay(milliseconds) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));
}

module.exports = {
  removeWorkDir,
  startForward,
  stopForward,
  waitForReady,
};
