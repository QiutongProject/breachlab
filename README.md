# BreachLab

**English (default)** | [简体中文](README.zh-CN.md)

A **local penetration-testing training range** covering every level from beginner to professional. It connects guided reading, layered labs, command references, capstone projects and a report workshop into one loop: start it locally, work through 28 realistic vulnerable challenges, study 18 guides, complete the independent Python scripting module and 11 hands-on projects, and export a deliverable Markdown penetration-testing report.

- Console: `http://127.0.0.1:8400`
- Vulnerable target (a simulated company portal, "Starport Tech"): `http://127.0.0.1:8401`
- Every service binds to `127.0.0.1` only. There are no runtime npm dependencies; `playwright-core` is used by the browser tests only.
- Release history: [CHANGELOG.md](CHANGELOG.md).

## What's included

| Module | Count | Details |
| --- | ---: | --- |
| Built-in labs | 28 | 4 levels × 7 labs, 10 skill categories, 100–500 XP each, 7,750 XP total |
| Guides | 18 | About 44,000 Chinese characters, from HTTP basics to Active Directory, cloud-native, mobile and reporting |
| Python scripting module | 10 lessons + workshop | Independent entry (`#/python`), own catalog/progress, in-browser script editor and run history at `#/python/workspace`, 20 XP per lesson |
| Capstone projects | 11 | 44 milestones, combining built-in labs with optional external ranges, 1,100 XP total |
| Command reference | 38 | Recon, web, auth/passwords, post-exploitation, mobile/RE, cloud-native and payload cheat sheets |
| Progression | 6 ranks | Trainee → Junior Security Engineer → Penetration Tester → Senior Penetration Tester → Security Expert → Principal Security Consultant (9,410 XP total) |

The built-in guides and in-app UI are in Simplified Chinese; this English README mirrors the Chinese README so English-speaking users can understand, run and extend the project.

### Four levels

| Level | Theme | What you learn | Labs |
| --- | --- | --- | ---: |
| L1 Foundation | Web security basics | Observe like a tester: recon, HTTP headers, weak passwords, IDOR, path traversal, reflected XSS, front-end secrets | 7 |
| L2 Practitioner | Core web exploitation | Turn input into an entry point: SQL injection (login bypass + UNION), CSRF, uploads, command injection, JWT, stored XSS | 7 |
| L3 Operator | Server-side and business logic | Chain single bugs into attack paths: SSRF, XXE, SSTI, race conditions, prototype pollution, mass assignment, GraphQL introspection | 7 |
| L4 Specialist | Advanced exploitation and combined operations | JWT `kid` traversal, boolean blind SQLi, deserialization RCE, cloud metadata chain, CI supply chain, OAuth code hijacking, gateway path-normalization bypass | 7 |

### The 28 built-in labs

| Level | Lab ID | Title | Category | XP | Entry point |
| --- | --- | --- | --- | ---: | --- |
| L1 | `recon-backup` | The forgotten backup | Recon | 100 | `/robots.txt` → `/legacy/backup-2024/config.json` |
| L1 | `http-debug` | The hidden debug header | Recon | 100 | `/api/status` |
| L1 | `weak-password` | Admin weak password | Auth & sessions | 100 | `/login` |
| L1 | `idor-profile` | Read the admin profile via IDOR | API security | 150 | `/api/users/1001` |
| L1 | `dir-traversal` | Path traversal in the document center | File & execution | 150 | `/docs/download` |
| L1 | `xss-reflected` | Reflected XSS in search | Client-side | 150 | `/search` |
| L1 | `js-secret` | API key in front-end source | Recon | 150 | `/assets/target.js` |
| L2 | `sqli-login` | SQL injection login bypass | Injection | 200 | `/api/login` |
| L2 | `sqli-union` | UNION injection against the secrets table | Injection | 250 | `/api/products` |
| L2 | `csrf-email` | CSRF: silently change the email | Client-side | 200 | console `/lab/csrf-attacker.html` |
| L2 | `upload-html` | MIME bypass to upload HTML | File & execution | 250 | `/upload` |
| L2 | `command-injection` | Command injection in the ops console | File & execution | 250 | `/api/ops/ping` |
| L2 | `jwt-weak` | Forge an admin JWT with a weak secret | Auth & sessions | 250 | `/api/jwt/login` |
| L2 | `stored-xss` | Stored XSS in the ticket system | Client-side | 250 | `/tickets` |
| L3 | `ssrf-internal` | SSRF to an internal ops endpoint | Server-side | 300 | `/api/ssrf/fetch` |
| L3 | `xxe-import` | XXE file disclosure | Server-side | 300 | `/api/xxe/import` |
| L3 | `ssti-preview` | SSTI in a template preview | Injection | 300 | `/template` |
| L3 | `race-coupon` | Race condition on a coupon | Business logic | 350 | `/wallet` |
| L3 | `prototype-pollution` | Prototype pollution to admin | Advanced exploitation | 350 | `/api/settings/merge` |
| L3 | `mass-assignment` | Privilege escalation via mass assignment | API security | 300 | `/api/profile/update` |
| L3 | `graphql-introspection` | Discover a hidden field via GraphQL introspection | API security | 300 | `/graphql` |
| L4 | `jwt-kid` | JWT `kid` path traversal and signature forgery | Auth & sessions | 400 | `/api/jwt-kid/login` |
| L4 | `blind-sqli` | Extract a hidden flag with boolean blind SQLi | Injection | 400 | `/api/products` |
| L4 | `deserialization` | Insecure deserialization to command execution | Advanced exploitation | 450 | `/api/deser/import` |
| L4 | `ssrf-cloud` | SSRF to cloud metadata and temporary credentials | Server-side | 500 | `/api/ssrf/fetch` |
| L4 | `ci-token` | Source backup leaks a CI deploy token | Cloud-native & supply chain | 400 | `/static/backup/app-config.js.bak` |
| L4 | `oauth-redirect` | OAuth authorization-code hijacking | Auth & sessions | 450 | `/oauth/authorize` |
| L4 | `gateway-bypass` | API gateway path-normalization bypass | Advanced exploitation | 400 | `/gw/public/health` |

Every lab includes a mission brief, objectives, entry point and demo account, three progressive hints, a complete walkthrough with copyable commands, flag submission, personal notes, OWASP/CWE mapping, impact and remediation, plus related guides and tools. Flags are kept on the server and are never sent to the browser.

### The 18 guides

| No. | Guide | Level | Topics |
| ---: | --- | --- | --- |
| 1 | Learning map and level standards | L1 | Four levels, an eight-week plan, the study loop, what "really knowing it" means |
| 2 | Penetration-testing methodology | L1 | Authorization and scope, PTES phases, evidence standards, severity, cleanup |
| 3 | Reconnaissance and attack-surface mapping | L1 | Passive/active recon, JS analysis, robots.txt, asset inventory |
| 4 | HTTP and web architecture basics | L1 | Requests/responses, cookies and SameSite, CORS, curl, trust boundaries |
| 5 | Client-side security: XSS, CSRF, CORS | L1 | Output contexts, CSP, CSRF tokens, CORS misconfigurations, clickjacking |
| 6 | SQL injection: from basics to blind SQLi | L2 | Injection types, UNION, boolean blind, sqlmap, dialect differences, parameterization |
| 7 | File vulnerabilities: upload, download, traversal | L2 | Path traversal, LFI, upload bypasses, second-stage impact, defenses |
| 8 | Authentication, sessions, JWT and OAuth | L2 | Password attacks, sessions, JWT flaws (weak keys, `kid`), OAuth code flow |
| 9 | Access control and business-logic flaws | L2 | IDOR/BOLA, mass assignment, race conditions, business-rule testing |
| 10 | Command injection, SSTI and deserialization | L3 | Entry points, exploitation and defenses for three RCE families |
| 11 | SSRF and XXE | L3 | Reflected/blind SSRF, cloud metadata, parser hardening |
| 12 | API security and GraphQL | L3 | REST risk matrix, introspection and field authorization, gateway normalization |
| 13 | Prototype pollution, races and gateway bypasses | L3 | Prototype-chain pollution, TOCTOU, cache/proxy-layer bypasses, attack-chain thinking |
| 14 | Internal networks, Active Directory and cloud-native | L4 | AD attack surface, containers and Kubernetes, cloud IAM, CI/CD supply chain |
| 15 | Mobile application security testing | L4 | APK static analysis, proxy interception, certificate pinning, Frida, local storage, MASVS |
| 16 | Reporting, scoring and career paths | L4 | Six-part findings, CVSS, remediation, attack-chain narrative, career growth |
| 17 | OWASP Top 10 2021 field manual | L2 | Ten categories × representative labs × testing tips × fixes |
| 18 | Toolchain and command reference | L2 | Choosing tools by phase, curl/Burp workflow, automation boundaries, scripting |

### The 11 capstone projects

| Project | Level | Type | Focus |
| --- | --- | --- | --- |
| Attack-surface mapping and information-disclosure audit | L1 | Built-in | Asset inventory, disclosure register, risk summary |
| Web fundamentals: from discovery to evidence | L1 | Built-in | IDOR, traversal and XSS documented to a professional standard |
| Authentication and session security review | L2 | Built-in | Weak passwords, SQLi login bypass, JWT, CSRF and a hardening checklist |
| File and command-execution vulnerabilities | L2 | Built-in + external | MIME bypass, traversal, command injection, DVWA comparison |
| Server-side attack chain: SSRF → cloud metadata → data theft | L3 | Built-in | SSRF, XXE, deserialization and chokepoint defenses |
| Business logic and API security audit | L3 | Built-in | Mass assignment, GraphQL, race condition, prototype pollution, OAuth |
| Enterprise internal network exercise (Active Directory) | L4 | External | GOAD lab: enumeration, Kerberoasting, lateral movement, detection mapping |
| Cloud-native and CI/CD supply-chain security | L4 | Built-in + external | Built-in `ci-token` plus Kubernetes Goat scenarios |
| Mobile application penetration testing | L4 | External | InsecureShop / AndroGoat / DIVA with Frida |
| Red-team capstone and report defense | L4 | Built-in | 48-hour combined assessment, attack chains, final report and presentation |
| Python penetration scripting workshop | L2 | Built-in | Run and extend 10 scripts: requests, SQLi automation, JWT, races, SSRF/OAuth chains and reporting |

## Quick start

Requirements: **Node.js ≥ 22.5** (for the built-in `node:sqlite` module); Node 24 is recommended. Fully verified on Windows 11 with Node 24.22.1; Linux and macOS are supported as well.

```bash
git clone https://github.com/QiutongProject/breachlab.git
cd breachlab
npm start
# open http://127.0.0.1:8400
```

No dependencies are required at runtime. Run `npm install` only if you want to use the browser UI test (it installs `playwright-core`).

First steps:

1. On the Overview page, click "Continue to the next lab", or open the Learning Path and follow a level.
2. Read the mission brief and try the lab yourself. Reveal hints one at a time; open the full walkthrough only when you are stuck.
3. Capture the flag from the target page or the command line, submit it on the lab page, earn XP automatically, and unlock the finding in the report workshop.
4. Read the matching guide in the Knowledge Base, complete milestones in Projects, and export a Markdown report from the Report Workshop.

Command-line examples assume **Git Bash, WSL, Linux or macOS**. In Windows PowerShell, `curl` is an alias for `Invoke-WebRequest`; use Git Bash or call `curl.exe` explicitly.

### Common commands

```bash
npm start             # start the console (8400) and the vulnerable range (8401)
npm run verify        # boot an isolated instance, exploit and submit all 28 labs, verify report export
npm run test:ui       # browser smoke test driven by a real Chrome
npm run test:python   # run the 10 Python teaching scripts against an isolated range
npm test              # run verify + UI suites (Python suite is separate)
```

`npm run verify` never touches `data/progress.json`: it uses random ports and a temporary progress file, then cleans up.

## Python scripting learning module

Python scripting is a **separate learning module**, not part of the general guides. It has its own sidebar entry (**Python 脚本**, route `#/python`), its own 10-lesson catalog, per-lesson progress tracking (20 XP each) and related-lab links. The knowledge base keeps its 18 guides; a capstone project (**Python penetration scripting workshop**) and **10 runnable scripts** under `scripts/python/` accompany the module.

When the console starts, it automatically checks the Python runtime and the `requests` dependency, logs the result, and exposes it to the UI (`Python 脚本` → environment panel) and `/healthz`. If Python is missing or too old, or `requests` is absent, the startup log and the module page show exact installation commands; reading the lessons still works. Click **重新检查** on the module page (or call `/api/python/status`) to re-run the check. The scripts live in `scripts/python/` and target the local range by default.

### Script workshop (`#/python/workspace`)

The module includes an in-browser **script workshop**:

- create multiple scripts, edit the name/code, save, run, and delete them; scripts are stored as real `.py` files in the progress directory (`python-scripts/<id>.py`, or `/app/state/python-scripts/` in Docker);
- the Node server resolves the Python interpreter (project `.venv`, `python3`, `python` or `py -3`) and spawns a subprocess for the chosen saved script;
- stdout and stderr stream back in real time over NDJSON (`fetch` stream), with exit code, timeout and error display;
- runs are stored in `python-runs.json` in the progress directory (last 100 runs), including code snapshot, stdout, stderr, exit code, duration and extracted `FLAG{...}` values;
- the history panel shows each run, its returned flags and a detail view with output/error and the exact code;
- APIs: `GET/POST /api/python/scripts`, `GET/PUT/DELETE /api/python/scripts/:id`, `POST /api/python/scripts/:id/run`, `GET /api/python/runs`, `GET /api/python/runs/:id`.

User scripts run with `BREACHLAB_TARGET_URL` pointing at the internal target (usually `http://127.0.0.1:8401`), working directory at the repository root, and `scripts/python` on `PYTHONPATH`. A default 30-second timeout applies (override with `PYTHON_RUN_TIMEOUT_MS`, 1–300 seconds); output is capped at 200 KB per stream. The Node Docker image includes Python 3 and `requests`.

```bash
python -m venv .venv
# Git Bash / WSL / Linux / macOS
source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1

pip install -r scripts/python/requirements.txt
python scripts/python/01_recon.py
python scripts/python/03_sqli_blind.py --delay 0.2
python scripts/python/04_jwt_forge.py
python scripts/python/05_race_coupon.py --workers 12
python scripts/python/06_ssrf_cloud_chain.py
python scripts/python/07_oauth_chain.py
```

| Script | Lab(s) | Teaching focus |
| --- | --- | --- |
| `01_recon.py` | `recon-backup`, `http-debug`, `js-secret` | robots.txt → backup files, debug headers, secrets in front-end JS |
| `02_sqli_union.py` | `sqli-union` | response-shape discovery and UNION-based extraction |
| `03_sqli_blind.py` | `blind-sqli` | boolean blind SQLi with binary search and request counting |
| `04_jwt_forge.py` | `jwt-weak`, `jwt-kid` | base64url, HMAC-SHA256, weak secret and `kid` traversal |
| `05_race_coupon.py` | `race-coupon` | `threading.Barrier` synchronized concurrency |
| `06_ssrf_cloud_chain.py` | `ssrf-cloud` | metadata → token → secrets chain; separate internal base URL |
| `07_oauth_chain.py` | `oauth-redirect` | redirect_uri abuse, code leak, token exchange |
| `08_csrf_poc.py` | `csrf-email` | generating an auto-submitting CSRF PoC (browser required) |
| `09_deser_rce.py` | `deserialization` | unsafe deserialization payload and exfil inbox polling |
| `10_gateway_bypass.py` | `gateway-bypass` | raw request path with `http.client` when `requests` normalizes `..` |

All scripts accept `--base-url` (for Docker or a deployed server), `--timeout`, `--proxy` (for Burp Suite) and `--insecure`. `06_ssrf_cloud_chain.py` and `09_deser_rce.py` also accept `--internal-base`, the address used by server-side payloads inside the container (usually `http://127.0.0.1:8401`). See `scripts/python/README.md` for prerequisites and usage notes.

## Docker and real-server deployment

The repository ships a production-ready image definition. Based on `node:24-alpine`, the image runs both the console (8400) and the vulnerable target (8401) in one container as the unprivileged `node` user, includes BusyBox `ping` and Python 3 with `requests`, and writes progress/user scripts/run history to `/app/state` (a named volume: progress at `/app/state/progress.json`, user scripts at `/app/state/python-scripts/`). Source data under `/app/data` stays inside the image, so upgrading the image updates labs, guides and projects without overwriting learning progress or saved scripts.

### Option A: direct HTTP ports (quickest)

```bash
cp .env.example .env
# edit .env, for example on a cloud server:
#   CONTROL_PUBLIC_URL=http://203.0.113.10:8400
#   TARGET_PUBLIC_URL=http://203.0.113.10:8401
#   BIND_ADDR=0.0.0.0
docker compose up -d --build
docker compose logs -f breachlab
```

Open `http://<server-ip>:8400`. Make sure TCP 8400 and 8401 are allowed in the firewall/security group.

`CONTROL_PUBLIC_URL` and `TARGET_PUBLIC_URL` are the addresses the **browser** uses. They are injected into lab entries, walkthrough commands, guide HTML and the CSRF attack page. If you leave the defaults (`127.0.0.1`), remote browsers will be pointed at their own localhost. The SSRF `/internal/` payload targets intentionally stay on `127.0.0.1:8401` inside the container; the token-protected `/internal/cloud/secrets` step uses the public target address.

### Option B: automatic HTTPS with Caddy (recommended for a real server)

1. Point two DNS A/AAAA records to the server, for example `lab.example.com` and `target.example.com`. Use subdomains of the **same parent domain** so the CSRF lab's cross-subdomain form still sends the `SameSite=Lax` session cookie.
2. Open TCP 80 and 443 (and UDP 443 for HTTP/3) in the firewall/security group.
3. Configure and start:

```bash
cp .env.example .env
# edit .env:
#   CONTROL_DOMAIN=lab.example.com
#   TARGET_DOMAIN=target.example.com
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
```

Open `https://lab.example.com`. Caddy obtains and renews TLS certificates automatically, proxies the console domain to `breachlab:8400` and the target domain to `breachlab:8401`, and the application ports are not published on the host. The OAuth lab validates `redirect_uri` against `https://<TARGET_DOMAIN>`; the OAuth, SSRF and CSRF labs work through the reverse proxy.

### Data, logs and operations

```bash
docker compose ps                     # service status (healthcheck included)
docker compose logs -f breachlab      # application logs
docker compose restart breachlab      # restart
docker compose down                   # stop, keep the data volume
docker compose down -v                # stop and delete the progress volume
docker cp breachlab:/app/state/progress.json ./progress-backup.json  # back up progress

# Run the isolated 28-lab verification inside the running container
docker exec breachlab node scripts/verify-labs.js
```

Container notes:

- `docker compose up -d` with no `.env` binds ports to `127.0.0.1` only and uses `http://127.0.0.1:8400/8401`, which is ideal for local Docker testing.
- The image does not bundle Chrome. In a container the stored-XSS review bot uses its deterministic DOM-event fallback; install Chrome in a derived image and set `CHROME_PATH` if you want real headless execution.
- The image includes Python 3 and `requests`, so the script workshop and startup environment check work inside the container as well; host `python scripts/python/*.py` usage remains available against the published target.
- The image is verified with `docker build`, `docker compose up -d`, and a full **30 / 30** verification inside the container (28 labs + control plane + scoring). `deploy/Caddyfile` is validated with `caddy validate`.
- The app intentionally contains RCE-level labs. Containerization limits blast radius but does not make an intentionally vulnerable service safe for arbitrary internet exposure. Restrict access with a firewall allowlist, VPN, or an authenticated gateway in front of Caddy; do not run it on an untrusted public host.

## How to use BreachLab

- **Try first, read later.** Every lab has three progressive hints and a collapsed walkthrough. You can open the walkthrough immediately, but 10–15 minutes of attempting first makes the lesson stick.
- **Write three lines of notes.** On each lab page, record "root cause / exploitation key / remediation". After solving, these notes become the "tester notes" in the report.
- **Report Workshop.** Solved labs automatically become findings sorted by severity. Exclude any item, edit tester/scope/executive summary, and switch the included findings on or off with live preview. Leave the summary blank to auto-generate it from the findings. Export as `breachlab-report-<date>.md`.
- **Ranks and XP.** Labs award 100–500 XP by difficulty; reading a guide awards 20 XP; completing a project milestone awards 25 XP. The Overview shows the XP needed for the next rank.
- **Reset.** "Reset learning data" in Settings clears solved labs, read guides, milestones, notes and report drafts while keeping your display name. You can also stop the server and delete `data/progress.json`.

## Repository layout

```text
breachlab/
├── server.js                     # console HTTP server + APIs + target launcher
├── package.json
├── Dockerfile                    # single-container image (console + target, non-root node user)
├── docker-compose.yml            # direct port mapping deployment
├── docker-compose.prod.yml       # HTTPS deployment with Caddy (automatic TLS)
├── deploy/Caddyfile              # reverse proxy for console + target domains
├── .env.example                  # deployment variables template
├── docker-compose.external.yml   # optional external ranges (Juice Shop / DVWA / WebGoat)
├── data/
│   ├── labs.js                   # 28 labs: metadata, walkthroughs, flags (server-only)
│   ├── projects.js               # 11 projects and 44 milestones
│   ├── tools.js                  # 38 tool commands and payload cheat sheets
│   └── progress.json             # learning progress (created on first run, gitignored)
├── content/guides/*.md           # 18 Markdown guides rendered at load time
├── content/python/*.md           # 10 independent Python lesson pages (not part of guides)
├── lib/
│   ├── markdown.js               # lightweight Markdown renderer (code, tables, TOC)
│   ├── guides.js                 # guide loading and frontmatter parsing
│   ├── python-module.js          # independent Python module loader/catalog
│   ├── python-env.js             # Python + requests detection/resolution
│   ├── python-scripts.js         # user script CRUD + run-history persistence
│   ├── python-runner.js          # spawn Python and stream stdout/stderr/exit
│   ├── progress.js               # progress/XP/ranks/projects/Python/report state
│   └── report.js                 # Markdown report generator
├── labs/target/
│   ├── server.js                 # Starport Tech vulnerable portal (all 28 labs)
│   ├── public/                   # portal assets, robots.txt, backups, config
│   ├── docs/ · keys/ · lab-secret/ · uploads/
├── public/
│   ├── index.html · styles.css · app.js
│   ├── fonts/                    # self-hosted Public Sans and JetBrains Mono
│   └── lab/csrf-attacker.html    # CSRF attack page
└── scripts/
    ├── verify-labs.js            # 28-lab + control-plane end-to-end verification
    ├── verify-python.js          # 10 teaching scripts + script-workshop end-to-end verification
    ├── ui-smoke.js               # browser end-to-end smoke test
    └── python/
        ├── README.md · requirements.txt · common.py
        └── 01_recon.py … 10_gateway_bypass.py   # 10 Python teaching scripts
```

## Architecture and data flow

```text
Browser
  │  http://127.0.0.1:8400  (console SPA + /api/*)
  ▼
Console server.js ──────────────► data/progress.json (atomic writes)
  │  /api/bootstrap (flags stripped)
  │  /api/labs/:id/submit (flag check + scoring)
  │  /api/report/export (Markdown generation)
  │
  └── launches in-process ──► vulnerable range 127.0.0.1:8401 (Starport portal + all labs)
```

- **Flags never reach the client.** `/api/bootstrap` strips `flag` from every lab (`{ flag, ...rest }`); only the submit endpoint compares flags on the server.
- **Labs are real HTTP routes.** All vulnerable scenarios live in `labs/target/server.js`. The target's SQLite database is in-memory, so target data resets on restart; learning progress lives on the console side and is unaffected.
- **Stored-XSS review bot.** The lab prefers a local headless Chrome/Edge to actually open the admin review page and execute the payload. If no browser is available it falls back to DOM-event simulation so the lab still works offline.
- **Configurable public URLs.** In containers or behind a reverse proxy, `CONTROL_PUBLIC_URL` / `TARGET_PUBLIC_URL` are injected into lab entries, walkthrough commands, guide HTML and the CSRF attack page. SSRF `url=` targets stay on the internal container address.
- **External environments are optional.** `docker-compose.external.yml` declares three open-source vulnerable apps bound to `127.0.0.1`; images are not bundled and require network access to pull.

## Configuration

| Environment variable | Default | Description |
| --- | --- | --- |
| `PORT` | `8400` | Console listen port |
| `TARGET_PORT` | `8401` | Vulnerable range listen port |
| `BIND_HOST` | `127.0.0.1` | Listen address for both servers; containers use `0.0.0.0` |
| `CONTROL_PUBLIC_URL` | `http://127.0.0.1:${PORT}` | Console URL as seen by the browser (used in lab/guide links and the CSRF page) |
| `TARGET_PUBLIC_URL` | `http://127.0.0.1:${TARGET_PORT}` | Target URL as seen by the browser; also used for OAuth `redirect_uri` validation |
| `TARGET_INTERNAL_URL` | `http://127.0.0.1:${TARGET_PORT}` | Target URL used inside the server for the headless review bot |
| `BREACHLAB_PROGRESS` | `data/progress.json` | Progress file path (used by the verifier for isolation) |
| `CHROME_PATH` | auto-detected | Browser used by the stored-XSS bot and verification scripts |

Example (host port mapping or reverse proxy):

```bash
PORT=8500 TARGET_PORT=8501 \
CONTROL_PUBLIC_URL=https://lab.example.com TARGET_PUBLIC_URL=https://target.example.com \
npm start
```

## Optional external ranges

```bash
docker compose -f docker-compose.external.yml --profile external up -d
# Juice Shop  http://127.0.0.1:3000
# DVWA        http://127.0.0.1:8081   (admin / password)
# WebGoat     http://127.0.0.1:8082
docker compose -f docker-compose.external.yml --profile external down
```

The Active Directory, Kubernetes and mobile projects require isolated environments of your own; see the official links in each project page (GOAD, Kubernetes Goat, InsecureShop / AndroGoat / DIVA). These external ranges are not required for the built-in 28 labs, 18 guides, Python scripting module or the report workshop.

## Verification and tests

- `npm run verify`: starts an isolated instance and executes the **real exploit chain for all 28 labs**, then submits each flag. It also checks that `/api/bootstrap` leaks no flags, the guide API and table of contents, the independent Python module (10 lessons, lesson API and environment status), Python/guide/milestone/note progress, report saving, Markdown export (28 findings, tester included, no real flag values), total XP of 7,795 (all labs + one guide + one milestone), and the top rank.
- `npm run test:ui`: drives a local Chrome with `playwright-core` through Overview → lab search/filter → lab detail (hints, wrong flag, correct flag, completion dialog, notes) → guide loading and mark-as-read → independent Python module (entry, 10-lesson catalog, environment panel, lesson content, marking complete and progress) → script workshop (new script, edit, streaming run, history flags/details, delete) → tool search/category switch → project milestone → report edit/save/download → settings rename/reset → real browser CSRF flow (a normal account-page email change must not mark the lab; the attacker page's cross-origin form changes the email and reveals the flag) → mobile navigation drawer and no horizontal overflow.
- `npm run test:python`: starts an isolated range and runs all 10 scripts under `scripts/python/`, then verifies the script workshop end-to-end — create/edit/delete scripts, streaming stdout/stderr with timing, timeout/exit events, saved `.py` file and run history with returned flags (requires Python 3.9+ and `requests`).
- Latest local results: `verify-labs.js` **30 / 30 passed**; `ui-smoke.js` **12 / 12 passed**, with no browser console errors; `verify-python.js` **11 / 11 passed** (10 teaching scripts + script workshop).
- Container verification: `docker build` succeeds; `docker compose up -d` passes its healthcheck; Python 3 + `requests` are present and the startup check passes; `docker exec breachlab node scripts/verify-labs.js` passes **30 / 30** and `verify-python.js` passes **11 / 11** inside the container; OAuth and CSRF flows were also exercised through remapped public ports; `deploy/Caddyfile` passes `caddy validate`.
- Visual QA: the design-taste `inspect.mjs --app` checker was run at 1440 / 768 / 390 px on every main page; final results are 0 FAIL and 0 WARN across all inspected pages. The remaining `lint.mjs --app` notes are deliberate stylesheet decisions (monospace for numbers/IDs, modal shadow, focus ring and milestone numbering).
- Note: the automated checks and test labels are written in Chinese, matching the in-app language.

## Security boundaries and important notes

- The range **intentionally contains** real command execution (`child_process.exec`), deserialization `eval`, SQL injection, arbitrary file reads, SSRF and executable HTML uploads. Services bind to `127.0.0.1` only. Run it in an isolated local learning environment and **never** expose ports 8400/8401 through a reverse proxy, tunnel or port forwarding to the public internet or untrusted networks.
- All targets are the local simulated company "Starport Tech". No real systems, accounts or data are involved; flags are fixed teaching values.
- Walkthroughs use `127.0.0.1:8401` and the console uses `127.0.0.1:8400`. If you change the ports, update command examples accordingly; the OAuth lab's `redirect_uri` check also depends on the actual target port.
- The stored-XSS bot launches a headless browser against local pages. Without Chrome/Edge it falls back to simulation. Set `CHROME_PATH` to choose a browser explicitly.
- Images in `docker-compose.external.yml` are third-party open-source vulnerable applications. Review their licenses and documentation before use, and keep them bound to localhost.

## FAQ

**Ports already in use?** Stop the process using 8400/8401 or change `PORT` / `TARGET_PORT`. `npm run verify` and `npm run test:ui` use random high ports, so they do not collide.

**Unsupported Node version?** Node ≥ 22.5 is required for `node:sqlite`. Check with `node -v`; Node 24 is recommended.

**Why do `curl` commands fail in PowerShell?** PowerShell's `curl` is an alias for `Invoke-WebRequest`. Use Git Bash / WSL, or call `curl.exe` explicitly.

**Where is my progress and how do I back it up?** `data/progress.json`. Copy that file to back it up; delete it and restart to return to a clean state. Settings also offers a reset button.

**Why does the stored-XSS lab take a second or two after submitting a ticket?** The review bot is opening the admin review page in a headless browser and executing the payload. This is expected.

**Are the learning contents available in English?** The built-in guides and in-app copy are currently in Simplified Chinese. This English README and the Chinese README document the full project, setup, architecture and testing workflow bilingually. Contributions of English guide translations are welcome.
