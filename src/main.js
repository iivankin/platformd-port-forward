const core = require("./github-actions");
const { tmpdir } = require("node:os");
const { readConfig } = require("./config");
const { forwardedConnection } = require("./connection-url");
const { createPortForward, downloadForward } = require("./platformd");
const { removeWorkDir, startForward, stopForward, waitForReady } = require("./forward-process");

async function run() {
  let pid;
  let workDir;
  try {
    const config = readConfig((name) => core.getInput(name));
    core.setSecret(config.token);
    if (config.connectionUrl) {
      core.setSecret(config.connectionUrl);
    }

    core.info(`Downloading platformd-forward ${config.version} for ${config.target.os}/${config.target.arch}`);
    const downloaded = await downloadForward(config);
    workDir = downloaded.workDir;
    core.saveState("work-dir", workDir);

    const grant = await createPortForward(config);
    core.setSecret(grant.ticket);
    const connection = forwardedConnection({ ...config, resourceKind: grant.resourceKind });
    if (connection) {
      core.setSecret(connection.url);
    }

    const forward = await startForward({
      binaryPath: downloaded.binaryPath,
      websocketUrl: grant.websocketUrl,
      ticket: grant.ticket,
      localPort: config.localPort,
      workDir,
    });
    pid = forward.child.pid;
    core.saveState("forward-pid", String(pid));

    await waitForReady(forward.child, forward.logPath, config.localPort);
    core.setOutput("host", "127.0.0.1");
    core.setOutput("port", String(config.localPort));
    core.setOutput("expires-at", grant.expiresAt);
    if (connection) {
      core.exportVariable(connection.environment, connection.url);
      core.info(`Exported tunneled connection as ${connection.environment}`);
    }
    core.info(`Forwarding 127.0.0.1:${config.localPort} to ${grant.resourceKind} ${config.project}/${config.resource}`);
  } catch (error) {
    if (pid) {
      await stopForward(pid).catch(() => {});
    }
    if (workDir) {
      const temporaryRoot = process.env.RUNNER_TEMP || tmpdir();
      await removeWorkDir(workDir, temporaryRoot).catch(() => {});
    }
    core.setFailed(error instanceof Error ? error.message : String(error));
  }
}

module.exports = { run };
