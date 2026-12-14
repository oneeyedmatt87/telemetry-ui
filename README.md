# Orbit Telemetry Dashboard

View numeric telemetry and enumerated spacecraft states from the MVP 2 telemetry service.

## Run with Docker Compose

Install Docker with the Compose plugin. Place the `telemetry-ui` and `telemetry-service` checkouts next to each other with both on `mvp_2`. Run the following commands from `telemetry-ui`:

```sh
test -f .env || cp .env.example .env
```

Set `RABBITMQ_PASSWORD` in `.env` to a strong random value. For example, generate one with `openssl rand -hex 32`. Build the API image, create a local account, and start the stack:

```sh
docker compose build api
docker compose run --rm --no-deps api python -m telemetry.mvp2.auth observer --role viewer
docker compose up --build -d
```

Open [Orbit Telemetry](http://127.0.0.1:8080) and sign in with the account you created. Use `--role operator` when creating an account that also needs to submit telemetry. See the [backend README](https://github.com/oneeyedmatt87/telemetry-service/blob/mvp_2/README.md) for the ingest API and example readings. A fresh stack starts without data.

Set `DASHBOARD_PORT` in `.env` to change the local port. If the backend checkout lives elsewhere, point `TELEMETRY_SERVICE_DIR` at it. Use `docker compose stop` to stop the stack. Compose keeps accounts and sessions, broker messages, and telemetry in separate named volumes.

## Generate sample telemetry

With the stack running, use an operator or admin account to run the generator from the neighboring `telemetry-service` checkout.

```sh
cd ../telemetry-service
python3 -m telemetry.mvp2.generate flight --url http://127.0.0.1:8080/api
```

Replace `flight` with your username and use the port set in `DASHBOARD_PORT` if it differs from 8080. The generator prompts for a password and uses the running catalog. To see the default sample, choose **Last hour** in **Plots**, select your series, and apply the view.

## Plot and share telemetry

Open the **Plots** tab and select one or more spacecraft and mnemonics. All panels use the chosen UTC start and end time. Numeric series with the same unit can share a panel. Enumerated values appear as labeled states and use steps to show transitions.

Select **Apply view**, then use **Copy plot link** or copy the URL from the address bar. It includes the selected spacecraft and mnemonics and the exact UTC time bounds. A recipient with access to the same deployment can sign in and open that view. The link describes the query, so late readings or corrections within that time range can change the results.

The default address is local to the Docker host. For remote sharing, put the dashboard behind an HTTPS reverse proxy on the host, set `TELEMETRY_SECURE_COOKIE=1` in `.env`, and recreate the API. Open the dashboard through the proxy before copying a link so it uses the shared hostname. The recipient needs their own local account.

## Build the frontend locally

Use Node.js 22.12 or newer in the Node 22 line, or Node 24. Use the Compose dashboard to exercise the built frontend with the API and local accounts.

```sh
npm ci
npm run build
```
