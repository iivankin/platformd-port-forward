const assert = require("node:assert/strict");
const test = require("node:test");
const { normalizeBaseUrl, normalizeVersion, readConfig, resolveTarget } = require("./config");

function inputs(overrides = {}) {
  const values = {
    url: "https://api.example.com",
    token: "secret",
    "project-id": "project",
    "resource-kind": "service",
    "resource-id": "backend",
    port: "8080",
    "local-port": "",
    "expires-in-seconds": "900",
    "platformd-version": "1.2.3",
    "connection-url": "",
    "connection-env": "",
    ...overrides,
  };
  return (name) => values[name] || "";
}

test("reads a complete service tunnel configuration", () => {
  assert.deepEqual(readConfig(inputs(), "linux", "x64"), {
    baseUrl: "https://api.example.com",
    token: "secret",
    projectId: "project",
    resourceKind: "service",
    resourceId: "backend",
    port: 8080,
    localPort: 8080,
    expiresInSeconds: 900,
    version: "1.2.3",
    connectionUrl: "",
    connectionEnv: "",
    target: { os: "linux", arch: "amd64" },
  });
});

test("accepts an explicit local port and latest helper", () => {
  const config = readConfig(
    inputs({ "local-port": "18080", "platformd-version": "latest" }),
    "darwin",
    "arm64",
  );
  assert.equal(config.localPort, 18080);
  assert.equal(config.version, "latest");
  assert.deepEqual(config.target, { os: "darwin", arch: "arm64" });
});

test("rejects unsafe API URLs", () => {
  for (const value of [
    "http://api.example.com",
    "https://user:password@api.example.com",
    "https://api.example.com/base",
    "not a URL",
  ]) {
    assert.throws(() => normalizeBaseUrl(value), /valid HTTPS origin/);
  }
});

test("rejects unsupported resource kinds and invalid ranges", () => {
  assert.throws(() => readConfig(inputs({ "resource-kind": "database" })), /resource-kind/);
  assert.throws(() => readConfig(inputs({ port: "0" })), /port must be an integer/);
  assert.throws(
    () => readConfig(inputs({ "expires-in-seconds": "28801" })),
    /expires-in-seconds must be an integer/,
  );
});

test("normalizes stable versions and rejects mutable or prerelease tags", () => {
  assert.equal(normalizeVersion("v1.2.3"), "1.2.3");
  assert.equal(normalizeVersion("latest"), "latest");
  assert.throws(() => normalizeVersion("main"), /exact stable SemVer/);
  assert.throws(() => normalizeVersion("1.2.3-beta.1"), /exact stable SemVer/);
});

test("rejects unsupported runner targets", () => {
  assert.throws(() => resolveTarget("win32", "x64"), /unsupported runner platform/);
  assert.throws(() => resolveTarget("linux", "ia32"), /unsupported runner platform/);
});

test("selects the standard connection environment for managed resources", () => {
  const postgres = readConfig(
    inputs({
      "resource-kind": "postgres",
      "connection-url": "postgresql://app:secret@database:5432/app",
    }),
  );
  assert.equal(postgres.connectionEnv, "POSTGRES_URL");

  const redis = readConfig(
    inputs({
      "resource-kind": "redis",
      "connection-url": "rediss://default:secret@redis:6379",
      "connection-env": "CACHE_URL",
    }),
  );
  assert.equal(redis.connectionEnv, "CACHE_URL");
});

test("rejects connection export inputs that cannot be applied safely", () => {
  assert.throws(
    () => readConfig(inputs({ "resource-kind": "service", "connection-url": "tcp://service:8080" })),
    /supported only for postgres and redis/,
  );
  assert.throws(
    () => readConfig(inputs({ "connection-env": "POSTGRES_URL" })),
    /connection-env requires connection-url/,
  );
  assert.throws(
    () =>
      readConfig(
        inputs({
          "resource-kind": "postgres",
          "connection-url": "postgres://database/app",
          "connection-env": "INVALID-NAME",
        }),
      ),
    /valid environment variable name/,
  );
});
