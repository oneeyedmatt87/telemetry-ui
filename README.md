# Satellite Telemetry Dashboard

A Vue 3 dashboard for viewing, filtering, sorting, adding, and deleting satellite telemetry.

## Quick start with Docker

Install Docker with the Compose plugin and start Docker. Open a terminal in the `telemetry-ui` checkout, where `compose.yaml` is located. On first use, sign in to the GitHub Container Registry with a GitHub username and a classic personal access token with the `read:packages` scope. The account needs read access to the private backend image. [GitHub Container Registry documentation](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)

```bash
docker info
docker login ghcr.io
docker compose up --build
```

On Linux, if Docker reports permission denied for `/var/run/docker.sock`, use `sudo` for the Docker commands, including login, seeding, and stopping the stack. [Docker Engine post-installation guidance](https://docs.docker.com/engine/install/linux-postinstall/)

Open the [dashboard](http://127.0.0.1:8080) or [API docs](http://127.0.0.1:8080/api/docs). Compose builds Vue from this checkout and pulls the versioned FastAPI image from GHCR. If port 8080 is in use, set `DASHBOARD_PORT=8081` in a local `.env` file and open port 8081.

The API starts with an empty database. To add 12 recent sample readings, run this in a second terminal and refresh the dashboard.

```bash
docker compose exec api python -m scripts.seed_demo
```

The seed command skips a database that already contains readings. Press Ctrl+C or run `docker compose stop` and wait for a clean shutdown. The API saves a SQLite snapshot to the `telemetry-data` volume and restores it on startup. A forced shutdown can lose readings added since the last snapshot.

## Run locally with mock data

Use Node.js 22.12 or newer in the Node 22 LTS line, or Node 24 LTS. The repo includes `.nvmrc` for Node 22.

```bash
npm ci
npm run dev
```

Open the [mock dashboard](http://127.0.0.1:5173). On a fresh checkout it starts with sample telemetry and saves changes in the browser. If you already configured a local API, `npm run dev:mock` starts the dashboard in mock mode.

## Connect a local development API

For API development outside Compose, start the FastAPI service locally, then set these variables in a `.env.local` file and restart Vite.

```dotenv
VITE_TELEMETRY_API_URL=/api
TELEMETRY_PROXY_TARGET=http://127.0.0.1:8000
```

The Vite development and preview servers forward `/api` requests to the target. To test a local backend build with Compose, build it from the companion checkout and point Compose at that tag.

```bash
docker build -t telemetry-service:local ../telemetry-service
TELEMETRY_API_IMAGE=telemetry-service:local docker compose up --build
```

## Behavior and assumptions

- Satellite ID search matches case-insensitive substrings. The Satellite IDs and Health statuses menus accept one or more selections. A record must match any selected ID and any selected health status, as well as the search text. Empty selections include all values, and health status matching is case-insensitive.
- The UTC time range defaults to the past seven days. Choose a preset in the Span dropdown to fill the visible Start and Stop fields relative to now. Edit either field directly or open **Select datetime span**, choose a date, then choose a two-hour UTC shortcut or set the time manually. Setting the Stop time applies the completed range. Refresh advances a relative span and preserves a custom range. **Clear filters** restores the default span. Stop includes the full selected second.
- The table displays 50 records per page and offers first, previous, next, and last page controls. The companion service uses `GET /telemetry/dashboard` to filter and sort all records before returning a page, the full set of filter values, and the record counts. Pages use the same upper record ID until you select **Refresh**, choose a relative span, or add a record. Mock mode and servers that only implement the original endpoints page locally.
- Timestamps are entered and displayed in UTC with millisecond precision in the table. The form sends ISO 8601 timestamps and requires positive, finite altitude in kilometers and velocity in kilometers per second. The form suggests Healthy, Warning, and Critical and accepts other nonempty statuses.
- The table initially shows the newest records first. Timestamp, altitude, and velocity column controls toggle ascending and descending order. At narrow widths, rows stack vertically and the sorting controls sit above them.
- Delete requests require confirmation. The dashboard surfaces request errors and offers retry for list failures.
- Select Orbit Ground Station to choose Light, Dark, or System appearance. The browser saves the preference.
- Bulk delete requires a service with `DELETE /telemetry/bulk`. Its scope defaults to all SCIDs and can be narrowed to selected IDs. The confirmation checkbox and final Delete button apply to all dates and health statuses in that scope. The service processes selected SCIDs individually. If a request fails, the dialog keeps the remaining selection for a confirmed retry.

## Verify

```bash
npm test
npm run build
```

The tests cover combined filters, sorting, server pagination, form validation, record creation, delete confirmation, mock persistence, and retry behavior for failed list, add, and delete requests.

## Local load check

This benchmark used the earlier file-backed API configuration. An isolated SQLite database held one hour of synthetic data for 100 satellites at 1 Hz (360,000 records). During a 60-second run at 100 HTTP writes per second, all 6,000 writes succeeded while the benchmark fetched one page per second. On this machine, page requests had a 108 ms p95 and writes had a 129 ms p95. A 50-row page response was approximately 7.4 KB, and local Chromium displayed the first page in about 440 ms. The browser also verified that filtering and sorting apply across the dataset and that pages do not repeat records as new readings arrive.
