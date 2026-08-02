const { createHash } = require("node:crypto");
const { chmod, mkdir, mkdtemp, rm, writeFile } = require("node:fs/promises");
const { join } = require("node:path");
const { tmpdir } = require("node:os");

const FORWARD_ENDPOINT = "/public/api/v1/port-forward";
const RELEASES_URL = "https://github.com/iivankin/platformd/releases";
const SUPPORTED_RESOURCE_KINDS = new Set(["service", "postgres", "redis"]);

async function createPortForward(config, fetchImplementation = fetch) {
  const path = [
    "public",
    "api",
    "v1",
    "projects",
    encodeURIComponent(config.project),
    "resources",
    encodeURIComponent(config.resource),
    "port-forwards",
  ].join("/");
  const response = await fetchImplementation(`${config.baseUrl}/${path}`, {
    method: "POST",
    headers: {
      accept: "application/json",
      authorization: `Bearer ${config.token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      port: config.port,
      localPort: config.localPort,
      expiresInSeconds: config.expiresInSeconds,
    }),
  });
  const body = await parseJSONResponse(response);
  if (!response.ok) {
    const detail = body?.error?.message;
    throw new Error(
      `platformd rejected the port forward request with HTTP ${response.status}${
        typeof detail === "string" && detail ? `: ${detail}` : ""
      }`,
    );
  }

  const ticket = body?.ticket;
  const websocketUrl = body?.instructions?.websocketUrl;
  const expiresAt = body?.expiresAt;
  const resourceKind = body?.resourceKind;
  if (
    typeof ticket !== "string" ||
    !ticket.startsWith("pft_") ||
    !validWebSocketUrl(websocketUrl) ||
    typeof expiresAt !== "string" ||
    !expiresAt ||
    body?.project !== config.project ||
    body?.resource !== config.resource ||
    !SUPPORTED_RESOURCE_KINDS.has(resourceKind)
  ) {
    throw new Error("platformd returned an invalid port forward response");
  }
  return { ticket, websocketUrl, expiresAt, resourceKind };
}

async function downloadForward(config, options = {}) {
  const fetchImplementation = options.fetchImplementation || fetch;
  const temporaryRoot = options.temporaryRoot || process.env.RUNNER_TEMP || tmpdir();
  await mkdir(temporaryRoot, { recursive: true });
  const workDir = await mkdtemp(join(temporaryRoot, "platformd-port-forward-"));
  const asset = `platformd-forward-${config.target.os}-${config.target.arch}`;
  const releaseBase =
    config.version === "latest"
      ? `${RELEASES_URL}/latest/download`
      : `${RELEASES_URL}/download/v${encodeURIComponent(config.version)}`;

  try {
    const [binaryResponse, checksumsResponse] = await Promise.all([
      fetchImplementation(`${releaseBase}/${asset}`),
      fetchImplementation(`${releaseBase}/SHA256SUMS`),
    ]);
    if (!binaryResponse.ok) {
      throw new Error(`failed to download ${asset}: HTTP ${binaryResponse.status}`);
    }
    if (!checksumsResponse.ok) {
      throw new Error(`failed to download SHA256SUMS: HTTP ${checksumsResponse.status}`);
    }

    const binary = Buffer.from(await binaryResponse.arrayBuffer());
    const checksums = await checksumsResponse.text();
    verifyChecksum(asset, binary, checksums);

    const binaryPath = join(workDir, "platformd-forward");
    await writeFile(binaryPath, binary, { mode: 0o700 });
    await chmod(binaryPath, 0o700);
    return { binaryPath, workDir };
  } catch (error) {
    await rm(workDir, { force: true, recursive: true });
    throw error;
  }
}

function verifyChecksum(asset, binary, manifest) {
  const expected = manifest
    .split(/\r?\n/)
    .map((line) => line.match(/^([a-fA-F0-9]{64})[ \t]+\*?(.+)$/))
    .find((match) => match && match[2].trim() === asset)?.[1];
  if (!expected) {
    throw new Error(`SHA256SUMS does not contain ${asset}`);
  }
  const actual = createHash("sha256").update(binary).digest("hex");
  if (actual !== expected.toLowerCase()) {
    throw new Error(`checksum verification failed for ${asset}`);
  }
}

function validWebSocketUrl(value) {
  if (typeof value !== "string") {
    return false;
  }
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === "wss:" &&
      Boolean(parsed.hostname) &&
      !parsed.username &&
      !parsed.password &&
      parsed.pathname === FORWARD_ENDPOINT &&
      !parsed.search &&
      !parsed.hash
    );
  } catch {
    return false;
  }
}

async function parseJSONResponse(response) {
  let text;
  try {
    text = await response.text();
  } catch {
    throw new Error(`unable to read platformd response with HTTP ${response.status}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`platformd returned non-JSON with HTTP ${response.status}`);
  }
}

module.exports = {
  createPortForward,
  downloadForward,
  validWebSocketUrl,
  verifyChecksum,
};
