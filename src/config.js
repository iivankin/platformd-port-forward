const SUPPORTED_RESOURCE_KINDS = new Set(["service", "postgres", "redis"]);
const STABLE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function readConfig(getInput, platform = process.platform, architecture = process.arch) {
  const url = requiredInput(getInput, "url");
  const token = requiredInput(getInput, "token");
  const projectId = requiredInput(getInput, "project-id");
  const resourceKind = requiredInput(getInput, "resource-kind");
  const resourceId = requiredInput(getInput, "resource-id");
  const port = parseInteger(requiredInput(getInput, "port"), "port", 1, 65535);
  const localPortInput = getInput("local-port").trim();
  const localPort = localPortInput
    ? parseInteger(localPortInput, "local-port", 1, 65535)
    : port;
  const expiresInSeconds = parseInteger(
    getInput("expires-in-seconds").trim() || "3600",
    "expires-in-seconds",
    60,
    28800,
  );

  if (!SUPPORTED_RESOURCE_KINDS.has(resourceKind)) {
    throw new Error("resource-kind must be service, postgres, or redis");
  }

  return {
    baseUrl: normalizeBaseUrl(url),
    token,
    projectId,
    resourceKind,
    resourceId,
    port,
    localPort,
    expiresInSeconds,
    version: normalizeVersion(getInput("platformd-version").trim() || "latest"),
    target: resolveTarget(platform, architecture),
  };
}

function requiredInput(getInput, name) {
  const value = getInput(name).trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

function normalizeBaseUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("url must be a valid HTTPS origin");
  }
  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    (parsed.pathname !== "/" && parsed.pathname !== "")
  ) {
    throw new Error("url must be a valid HTTPS origin");
  }
  return parsed.origin;
}

function normalizeVersion(value) {
  if (value === "latest") {
    return value;
  }
  const normalized = value.startsWith("v") ? value.slice(1) : value;
  if (!STABLE_VERSION.test(normalized)) {
    throw new Error("platformd-version must be latest or an exact stable SemVer");
  }
  return normalized;
}

function parseInteger(value, name, minimum, maximum) {
  if (!/^\d+$/.test(value)) {
    throw new Error(`${name} must be an integer from ${minimum} to ${maximum}`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`${name} must be an integer from ${minimum} to ${maximum}`);
  }
  return parsed;
}

function resolveTarget(platform, architecture) {
  const os = platform === "linux" ? "linux" : platform === "darwin" ? "darwin" : "";
  const arch = architecture === "x64" ? "amd64" : architecture === "arm64" ? "arm64" : "";
  if (!os || !arch) {
    throw new Error(`unsupported runner platform: ${platform}/${architecture}`);
  }
  return { os, arch };
}

module.exports = {
  normalizeBaseUrl,
  normalizeVersion,
  parseInteger,
  readConfig,
  resolveTarget,
};
