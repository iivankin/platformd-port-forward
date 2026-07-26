const { appendFileSync } = require("node:fs");
const { randomUUID } = require("node:crypto");

function getInput(name) {
  return (process.env[`INPUT_${name.replace(/ /g, "_").toUpperCase()}`] || "").trim();
}

function getState(name) {
  return process.env[`STATE_${name}`] || "";
}

function exportVariable(name, value) {
  process.env[name] = String(value);
  writeValue("GITHUB_ENV", "set-env", name, value);
}

function saveState(name, value) {
  writeValue("GITHUB_STATE", "save-state", name, value);
}

function setOutput(name, value) {
  writeValue("GITHUB_OUTPUT", "set-output", name, value);
}

function setSecret(value) {
  issue("add-mask", value);
}

function setFailed(message) {
  process.exitCode = 1;
  issue("error", message);
}

function info(message) {
  console.log(message);
}

function warning(message) {
  issue("warning", message);
}

function writeValue(fileVariable, fallbackCommand, name, value) {
  const file = process.env[fileVariable];
  if (!file) {
    issue(fallbackCommand, value, { name });
    return;
  }
  const delimiter = `platformd_${randomUUID()}`;
  const text = String(value);
  if (name.includes(delimiter) || text.includes(delimiter)) {
    throw new Error(`unable to write ${name} to ${fileVariable}`);
  }
  appendFileSync(file, `${name}<<${delimiter}\n${text}\n${delimiter}\n`, "utf8");
}

function issue(command, message, properties = {}) {
  const fields = Object.entries(properties)
    .map(([name, value]) => `${name}=${escapeProperty(value)}`)
    .join(",");
  console.log(`::${command}${fields ? ` ${fields}` : ""}::${escapeData(message)}`);
}

function escapeData(value) {
  return String(value).replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}

function escapeProperty(value) {
  return escapeData(value).replaceAll(":", "%3A").replaceAll(",", "%2C");
}

module.exports = {
  exportVariable,
  getInput,
  getState,
  info,
  saveState,
  setFailed,
  setOutput,
  setSecret,
  warning,
};
