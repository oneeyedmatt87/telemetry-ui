# Bundled telemetry API

This directory contains a snapshot of the companion FastAPI service and its sample telemetry generator. Docker Compose builds it from this checkout. The snapshot includes the API source and dependencies. Compose supplies its own SQLite volume and starts with an empty database on first use.

To refresh the bundle after changes to the companion service, copy its four `telemetry/*.py` modules, `requirements.txt`, and `scripts/{__init__,seed_telemetry,telemetry_client}.py` into the corresponding paths here. The Dockerfile and `seed_demo.py` belong to the dashboard setup.
