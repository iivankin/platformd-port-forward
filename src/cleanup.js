const core = require("./github-actions");
const { tmpdir } = require("node:os");
const { removeWorkDir, stopForward } = require("./forward-process");

async function run() {
  const pidValue = core.getState("forward-pid");
  const workDir = core.getState("work-dir");
  try {
    if (pidValue) {
      await stopForward(Number(pidValue));
    }
    if (workDir) {
      await removeWorkDir(workDir, process.env.RUNNER_TEMP || tmpdir());
    }
  } catch (error) {
    core.warning(`Unable to clean up platformd-forward: ${error instanceof Error ? error.message : String(error)}`);
  }
}

module.exports = { run };
