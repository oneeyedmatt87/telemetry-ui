# Satellite Telemetry Dashboard

A Vue 3 dashboard for viewing, filtering, sorting, adding, and deleting satellite telemetry.

## Quick start with Docker

Install Docker with the Compose plugin and start Docker. Put the `telemetry-ui` and `telemetry-service` checkouts next to each other.

```text
projects/
  telemetry-ui/
  telemetry-service/
```

From the parent folder that contains both checkouts, open the UI folder and start the stack.

```bash
cd telemetry-ui
docker compose up --build
```

On Linux, if Docker reports permission denied for `/var/run/docker.sock`, use `sudo docker compose up --build`. Use the same `sudo` prefix for the seed and stop commands. [Docker Engine post-installation guidance](https://docs.docker.com/engine/install/linux-postinstall/)

Open the [dashboard](http://127.0.0.1:8080) or [API docs](http://127.0.0.1:8080/api/docs). The build reads the Dockerfile and source from each checkout. If the backend checkout is elsewhere, set `TELEMETRY_SERVICE_DIR` to its path in a local `.env` file. Set `DASHBOARD_PORT=8081` in the same file if port 8080 is in use.

A new data volume starts empty. Press Ctrl+C or run `docker compose stop` and wait for a clean shutdown. The API saves a SQLite snapshot to the `telemetry-data` volume and restores it on startup. A forced shutdown can lose readings added since the last snapshot.

### Generate an optional Compose sample

```bash
docker compose run --build --rm generate-sample
```

This generates 80,000 readings from eight satellites over 91 days in the Compose data volume. To load them on a startup without a snapshot, add the following to `.env` before running `docker compose up --build`.

```dotenv
TELEMETRY_SAMPLE_PATH=/data/store/telemetry-80k.jsonl
```

The API shifts the sample timestamps so the most recent reading lands at startup. An existing snapshot takes precedence. The generator exits with an error if the output path already exists.

### Generate a 30-day telemetry file

Run this command from the `telemetry-service` checkout with Python 3.12 or newer.

```bash
python3 -m scripts.seed_telemetry --output telemetry-30d-8scids.jsonl --count 2073600 --satellites 8 --interval-seconds 10
```

This writes about 255 MB of JSONL at 0.1 Hz per satellite, or one reading every ten seconds from each of eight satellites. The file is generated offline. To import it into the running Compose API, run the following from `telemetry-service`.

```bash
python3 -m scripts.seed_telemetry --input telemetry-30d-8scids.jsonl --base-url http://127.0.0.1:8080/api --batch-size 5000
```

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

The Vite development and preview servers forward `/api` requests to the target.

## Behavior and assumptions

- Satellite ID search matches case-insensitive substrings. The Satellite IDs and Health statuses menus accept one or more selections. A record must match any selected ID and any selected health status, as well as the search text. Empty selections include all values, and health status matching is case-insensitive.
- The UTC time range defaults to the past seven days. Choose a preset in the Span dropdown to fill the visible Start and Stop fields relative to now. Edit either field directly or open **Select datetime span**, choose a date, then choose a two-hour UTC shortcut or set the time manually. Setting the Stop time applies the completed range. Refresh advances a relative span and preserves a custom range. **Clear filters** restores the default span. Stop includes the full selected second.
- The table displays 50 records per page. The bottom left shows the visible row range and total matches. Use the arrows or enter a page number and select **Go** at the bottom right. The companion service uses `GET /telemetry/dashboard` to filter and sort all records before returning a page, the full set of filter values, and the record counts. Pages use the same upper record ID until you select **Refresh**, choose a relative span, or add a record. Mock mode and servers that only implement the original endpoints page locally.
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
