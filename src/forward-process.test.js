const assert = require("node:assert/strict");
const { mkdtemp, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const test = require("node:test");
const { removeWorkDir, startForward, stopForward, waitForReady } = require("./forward-process");

test("starts, observes, and stops the detached forward process", async (t) => {
  const workDir = await mkdtemp(join(tmpdir(), "platformd-port-forward-"));
  let pid;
  t.after(async () => {
    if (pid) {
      await stopForward(pid);
    }
    await removeWorkDir(workDir, tmpdir());
  });
  const fakeForward = join(workDir, "fake-forward");
  await writeFile(
    fakeForward,
    [
      "#!/usr/bin/env node",
      "const port = process.argv[process.argv.indexOf('--local-port') + 1];",
      "console.error(`Forwarding 127.0.0.1:${port} to the platformd resource`);",
      "process.on('SIGTERM', () => process.exit(0));",
      "setInterval(() => {}, 1000);",
    ].join("\n"),
    { mode: 0o700 },
  );

  const forward = await startForward({
    binaryPath: fakeForward,
    websocketUrl: "wss://admin.example.com/public/api/v1/port-forward",
    ticket: "pft_secret",
    localPort: 15432,
    workDir,
  });
  pid = forward.child.pid;
  await waitForReady(forward.child, forward.logPath, 15432);
  assert.ok(pid > 1);
});
