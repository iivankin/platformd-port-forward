# platformd port forward

Open a short-lived localhost TCP tunnel from a GitHub Actions runner to a
running platformd service, PostgreSQL database, or Redis instance.

## Usage

```yaml
jobs:
  integration:
    runs-on: ubuntu-24.04
    steps:
      - name: Open database tunnel
        id: database
        uses: iivankin/platformd-port-forward@v1
        with:
          url: ${{ secrets.PLATFORMD_URL }}
          token: ${{ secrets.PLATFORMD_TOKEN }}
          project: my-project
          resource: database
          port: 5432
          local-port: 15432
          connection-url: ${{ secrets.POSTGRES_URL }}

      - name: Use database
        run: |
          bun run migrate
```

The action downloads the matching `platformd-forward` release, verifies it
against the release `SHA256SUMS`, creates a temporary ticket, starts the tunnel,
and stops the helper automatically at the end of the job.

`PLATFORMD_URL` must be the HTTPS origin of the platformd admin hostname.
Cloudflare Access must bypass `/public/*` on that hostname. The action
authenticates to the public API with `PLATFORMD_TOKEN`, which must be an admin
API token allowed to access the selected project. Pass secrets through GitHub
Actions secrets, not literal workflow values.

## Inputs

| Input | Required | Default | Description |
| --- | --- | --- | --- |
| `url` | yes | | platformd admin hostname HTTPS origin |
| `token` | yes | | platformd admin API token |
| `project` | yes | | target project name |
| `resource` | yes | | target resource name; platformd detects its kind |
| `port` | yes | | target TCP port |
| `local-port` | no | target port | localhost TCP port |
| `expires-in-seconds` | no | `3600` | ticket lifetime, from 60 to 28800 seconds |
| `platformd-version` | no | `latest` | exact stable helper version or `latest` |
| `connection-url` | no | | PostgreSQL or Redis URL to route through the tunnel |
| `connection-env` | no | kind default | exported variable name |

When `connection-url` is set, the action preserves its credentials, database,
query, and protocol, replaces only the host and port, masks both URL values,
and exports the result to later steps. PostgreSQL defaults to `POSTGRES_URL`;
Redis defaults to `REDIS_URL`. Use `connection-env` to override the name.

For reproducible workflows, set `platformd-version` to an exact release and pin
the action itself to a full commit SHA. The `v1` tag is convenient but mutable.

## Outputs

| Output | Description |
| --- | --- |
| `host` | `127.0.0.1` |
| `port` | selected local port |
| `expires-at` | ticket expiration time |

The ticket is masked in workflow logs and is never exposed as an action output.
The platformd API currently has no ticket revocation endpoint, so a stopped
tunnel's ticket remains valid until its configured expiration.

## Supported runners

- Linux x64 and arm64
- macOS x64 and arm64

Windows is not supported because platformd does not publish a Windows forward
helper.

## Development

Node.js 24 is required.

```bash
npm ci
npm test
npm run build
```

The generated `dist/` bundles are committed because GitHub Actions executes
them directly.
