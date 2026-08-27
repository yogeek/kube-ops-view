# Kubernetes Operational View

> **This repository is a fork of
> [codeberg.org/hjacobs/kube-ops-view](https://codeberg.org/hjacobs/kube-ops-view).**
> The upstream project was migrated from GitHub to Codeberg, and this fork is based on
> that more recent Codeberg version — which is why GitHub does not show it as a native
> fork.

[![CI](https://github.com/yogeek/kube-ops-view/actions/workflows/ci.yml/badge.svg)](https://github.com/yogeek/kube-ops-view/actions/workflows/ci.yml)

![Screenshot](screenshot.png)

A read-only dashboard that gives a common operational picture across multiple
Kubernetes clusters.

It is modernised relative to upstream with a hybrid frontend, additional filtering and
themes, and a working CI/build toolchain. See [`docs/HANDOFF.md`](docs/HANDOFF.md) for
the current state of the project and [`AGENTS.md`](AGENTS.md) for the invariants to
respect when changing code.

## What it does

- Render nodes and their overall status ("Ready"), with control-plane nodes visually
  distinguished from workers.
- Show node capacity and resource usage (CPU, memory) as filled bars.
- Render individual pods, coloured by status (ready/running, pending, error), with a
  pod count per node.
- Animate pod creation, termination and movement between nodes.
- Rich tooltips for nodes and pods (labels, roles, age, QoS class, restarts…), pinned
  on click.
- Filter pods and nodes with comma-separated, ANDed criteria (kubectl-style
  `app=api,env=prod`), plus quick filters (hide DaemonSets, hide kube-system, show
  failed, show restarts, control-plane only, ready only…).
- Sort pods (name, age, memory, CPU, status) and nodes (name, pod count).
- Multiple colour themes (default, green, grey, black & white, sepia, polaroid, high
  contrast, CRT, modern, solarized).
- Zoom, pan, keyboard navigation, and an in-app help panel.
- Optional OAuth 2 protection of the UI.

### Screenshots

Filter to just the pods you care about — here `env=dev`, hiding everything else:

![Filtered view](docs/img/screenshot-filter.png)

Click any pod or node to pin its tooltip and read the full detail (status, labels, QoS,
resource usage):

![Pinned pod tooltip](docs/img/screenshot-tooltip.png)

A full user manual is built into the app and served at `/manual` (see
[Running](#running)).

### What it is not

- Not a replacement for the [Kubernetes Dashboard](https://github.com/kubernetes/dashboard).
- Not a monitoring solution — use your monitoring system to alert on production issues.
- Not a management tool — it never mutates the cluster; it is strictly read-only.

## Architecture

- **Backend:** Python / Flask / gevent. Polls clusters, computes JSON deltas and
  streams them to the browser over Server-Sent Events (`/events`).
- **Frontend:** hybrid. The **visualisation** (clusters, nodes, pods, resource bars) is
  drawn with **PIXI.js on a WebGL canvas**. The **chrome** (top bar, tooltip, help
  modal, status bar) is **HTML/CSS** in `app/src/components/`.

> The original project constrained the UI to a pure PIXI canvas. The v2 work in this
> fork deliberately moved the chrome to HTML/CSS. `PRD.md` documents that earlier phase
> and is kept as historical context.

## Running

### Mock mode (no cluster needed)

```bash
docker run -it -p 8080:8080 kube-ops-view:latest --mock
```

Then open <http://localhost:8080>. A full **user manual** is served by the running app
at <http://localhost:8080/manual> (also linked from the in-app help panel — press
<kbd>?</kbd>).

### Against a real cluster

Run the app locally with `kubectl proxy` against your current cluster:

```bash
kubectl proxy &
docker run -it --net=host kube-ops-view:latest
```

On Docker Desktop for Mac, host networking works differently:

```bash
kubectl proxy --accept-hosts '.*' &
docker run -it -p 8080:8080 -e CLUSTERS=http://docker.for.mac.localhost:8001 kube-ops-view:latest
```

## Deployment

Example manifests live in the `deploy/` folder (Kustomize). Deploy with:

```bash
kubectl apply -k deploy    # kube-ops-view + optional Redis
```

Then reach the UI via port-forward:

```bash
kubectl port-forward service/kube-ops-view 8080:80
```

OpenShift manifests are in `openshift/` — see [`openshift/README.md`](openshift/README.md).

## Development

### Prerequisites

- **Node ≥18** (the frontend build sets `NODE_OPTIONS=--openssl-legacy-provider`, a flag
  only available on Node ≥17; see [`AGENTS.md`](AGENTS.md#7-node-build-constraints) for
  why).
- **Python ≥3.11** with [Poetry](https://python-poetry.org/).

### Run in mock mode

```bash
# Backend deps
poetry install

# Frontend: watch and rebuild the JS bundle
(cd app && npm install && npm start &)

# Backend, mock data, auto-reload
poetry run python -m kube_ops_view --mock --debug
```

Open <http://localhost:8080>.

### Frontend build, lint and test

```bash
cd app
npm ci          # install (lockfile is authoritative)
npm run lint    # eslint; must report 0 errors
npm run build   # webpack -> kube_ops_view/static/build/ (gitignored)
```

There is no JavaScript test runner by design; frontend changes are verified by driving
the running app in a real browser (see [`AGENTS.md`](AGENTS.md#verifying-frontend-changes)).

### Backend tests

```bash
poetry run pytest -q    # 21 tests
```

> Do **not** use `make test` / `make lint`. They invoke `pre-commit`, which currently
> fails to install its hook environments on modern Python. CI runs the verifications
> directly — mirror CI, not the Makefile. Details in [`AGENTS.md`](AGENTS.md#commands).

## Building the image

The `Makefile` builds the JS bundle in a `node:24-slim` container and then the Docker
image:

```bash
make            # builds kube-ops-view image
make mock       # runs the built image in mock mode
```

## Multiple clusters

Multiple clusters are supported by passing a list of API servers, reading a kubeconfig
file, or pointing to an HTTP Cluster Registry endpoint. See the `CLUSTERS`,
`KUBECONFIG_PATH`, `KUBECONFIG_CONTEXTS` and `CLUSTER_REGISTRY_URL` variables below.

## Configuration

The following environment variables (and equivalent CLI flags) are supported:

| Variable | Description |
|---|---|
| `AUTHORIZE_URL` | Optional OAuth 2 authorization endpoint URL for protecting the UI. |
| `ACCESS_TOKEN_URL` | Optional token endpoint URL for the OAuth 2 Authorization Code Grant flow. |
| `SCOPE` | Optional scope specifying the level of access requested. |
| `CLUSTERS` | Comma-separated list of Kubernetes API server URLs. Defaults to `http://localhost:8001/` (the `kubectl proxy` endpoint). |
| `CLUSTER_REGISTRY_URL` | URL to a cluster registry returning the list of Kubernetes clusters. |
| `CREDENTIALS_DIR` | Directory to read (OAuth) credentials from — only used for non-localhost cluster URLs. |
| `DEBUG` | Set to `true` for local development to reload code changes. |
| `KUBECONFIG_PATH` | Path to a kubeconfig file to use for cluster access. |
| `KUBECONFIG_CONTEXTS` | Comma-separated list of contexts to use from `KUBECONFIG_PATH`. |
| `MOCK` | Set to `true` to serve mock cluster data. |
| `QUERY_INTERVAL` | Interval in seconds for querying clusters (default: 5). Each cluster is queried at most once per interval. |
| `REDIS_URL` | Optional Redis server for pub/sub events and job locking when running more than one replica, e.g. `redis://my-redis:6379`. |
| `SERVER_PORT` | HTTP port to listen on (default: `8080`). |
| `NODE_LINK_URL_TEMPLATE` | Template to make nodes clickable. `{cluster}` and `{name}` are substituted. |
| `POD_LINK_URL_TEMPLATE` | Template to make pods clickable. `{cluster}`, `{namespace}` and `{name}` are substituted. |
| `ROUTE_PREFIX` | URL prefix under which kube-ops-view is externally reachable (e.g. behind a reverse proxy). If it has a path portion, it prefixes all served HTTP endpoints. |

## Supported browsers

The UI uses WebGL, ECMAScript 6 and EventSource. Recent Chrome/Chromium and Firefox are
known to work.

## Contributing

Issues and PRs are welcome on <https://github.com/yogeek/kube-ops-view>. Before changing
code, read [`AGENTS.md`](AGENTS.md) — it documents the non-obvious invariants (on-demand
rendering, pod reuse, theme-token duplication, input-handler guards, the single filter
definition, and the `innerHTML` XSS boundary).

## License

This program is free software: you can redistribute it and/or modify it under the terms
of the GNU General Public License as published by the Free Software Foundation, either
version 3 of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
PARTICULAR PURPOSE. See the GNU General Public License for more details.

You should have received a copy of the GNU General Public License along with this
program. If not, see <http://www.gnu.org/licenses/>.
