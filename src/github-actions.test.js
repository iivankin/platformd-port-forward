const assert = require("node:assert/strict");
const { mkdtempSync, readFileSync, writeFileSync } = require("node:fs");
const { rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const test = require("node:test");
const { getInput, getState, saveState, setOutput } = require("./github-actions");

test("reads action inputs and post-action state", () => {
  process.env["INPUT_PROJECT-ID"] = " project ";
  process.env["STATE_forward-pid"] = "123";
  assert.equal(getInput("project-id"), "project");
  assert.equal(getState("forward-pid"), "123");
  delete process.env["INPUT_PROJECT-ID"];
  delete process.env["STATE_forward-pid"];
});

test("writes outputs and state through GitHub command files", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "platformd-action-command-"));
  t.after(() => rm(directory, { force: true, recursive: true }));
  const outputFile = join(directory, "output");
  const stateFile = join(directory, "state");
  writeFileSync(outputFile, "");
  writeFileSync(stateFile, "");
  process.env.GITHUB_OUTPUT = outputFile;
  process.env.GITHUB_STATE = stateFile;
  t.after(() => {
    delete process.env.GITHUB_OUTPUT;
    delete process.env.GITHUB_STATE;
  });

  setOutput("port", "15432");
  saveState("forward-pid", "123");

  assert.match(readFileSync(outputFile, "utf8"), /^port<<platformd_[^\n]+\n15432\nplatformd_[^\n]+\n$/);
  assert.match(
    readFileSync(stateFile, "utf8"),
    /^forward-pid<<platformd_[^\n]+\n123\nplatformd_[^\n]+\n$/,
  );
});
