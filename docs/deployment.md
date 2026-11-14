# Deploying Parks Collector to parks.bakadev.cloud

This is the step-by-step guide for putting the app on the existing Hostinger VPS, next to `bakadev.cloud` and `katagami.bakadev.cloud`. It follows your VPS guide. Each step is marked **You** (needs your accounts or secrets) or **Claude can do this** (browser steps Claude can do with you signed in and watching; see "What Claude can do in your browser" below).

The site will be `https://parks.bakadev.cloud`.

## What gets created

| Thing | Name |
|---|---|
| Image | `ghcr.io/bakadev/national-parks-collector` (tags `latest` and the commit SHA) |
| Container | `national-parks-collector-app` (no database, no volumes, no host ports) |
| Server directory | `/opt/docker/national-parks-collector/` with `docker-compose.yml` and `.env` |
| Env var | `NPS_API_KEY` (name only; optional at runtime) |
| Docker network | joins the existing external `proxy` network |
| DNS | A record `parks` -> `72.62.80.77` |
| NPM proxy host | `parks.bakadev.cloud` -> `national-parks-collector-app:3000` |

Traffic: Internet -> ports 80/443 -> Nginx Proxy Manager (container `nginx-proxy-manager`, network `proxy`) -> `national-parks-collector-app:3000`.

## Rules for not breaking what is there

1. Do not stop, remove, reconfigure or restart `nginx-proxy-manager`, the portfolio container, or anything in `/opt/docker/katagami`.
2. Do not bind host ports 80, 443 or 81, and do not publish any other host port. The compose file has no `ports:`.
3. Everything this app creates is prefixed `national-parks-collector`.
4. Never run `docker system prune -a`, `docker volume prune` or `docker compose down --volumes` outside `/opt/docker/national-parks-collector`. `docker image prune -f` is fine.
5. Do not delete a volume or directory you did not create.
6. If the `proxy` network or `nginx-proxy-manager` is missing, stop. Do not create them.

## Step 0: read-only checks on the server (You)

The VPS guide was written from another project's notes, not a fresh inspection, so confirm first:

```bash
ssh root@72.62.80.77
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Ports}}'
docker network ls                 # expect `proxy`
ls /opt/docker                    # expect portfolio, katagami, etc.
free -h && df -h /                # headroom (this app is capped at 512 MB)
grep -c ghcr.io /root/.docker/config.json 2>/dev/null   # 1+ = an existing ghcr.io login
```

This counts matches instead of printing the file, because `config.json` can hold registry credentials.

## Step 1: DNS A record (You, or Claude can do this)

Hostinger hPanel -> Domains -> `bakadev.cloud` -> DNS / Nameservers -> Add record:

- Type `A`, Name `parks`, Points to `72.62.80.77`, default TTL.

Check:

```bash
dig +short parks.bakadev.cloud    # expect 72.62.80.77
```

## Step 2: GitHub Actions secrets (You)

Repo -> Settings -> Secrets and variables -> Actions -> New repository secret:

| Secret | Value |
|---|---|
| `VPS_HOST` | `72.62.80.77` |
| `VPS_USER` | `root` |
| `VPS_SSH_KEY` | private half of a key authorised on the VPS |

Dedicated key:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/national-parks-collector-deploy -N ""
ssh-copy-id -i ~/.ssh/national-parks-collector-deploy.pub root@72.62.80.77
# paste the contents of ~/.ssh/national-parks-collector-deploy (no .pub) into VPS_SSH_KEY
```

Claude will not handle any of these values. Do this step yourself.

## Step 3: first push, which starts the first workflow run (You)

The GitHub repo `bakadev/national-parks-collector` already exists and `origin` is set to `https://github.com/bakadev/national-parks-collector.git`. Nothing has been pushed yet. Do steps 0 to 2 first.

**The first `git push -u origin main` triggers the deploy workflow.** It runs tests and lint, builds the image, pushes it to GHCR (this creates the package), then SSHes to the server. That last step is expected to fail this time (step 4).

```bash
git push -u origin main
```

Repo visibility (public or private) is your call. The app is noindex and `robots.txt` disallows everything either way. Later runs: `workflow_dispatch` only builds and deploys when run from `main`.

## Step 4: the expected first-run SSH failure (You)

Watch the run in the repo's Actions tab. The `test` job and the build and push steps should pass. The "Deploy on VPS via SSH" step then fails with `No such file or directory` (from `cd /opt/docker/national-parks-collector`), because the directory does not exist yet. That is expected and harmless: all you need from this run is an image in GHCR. A different failure is not expected: an authentication error means a bad `VPS_SSH_KEY` (step 2); a failed build or test job is a real problem to fix first.

## Step 5: let the server pull the image (You, or Claude can do this for the public option)

GHCR packages start private. Pick one:

- **Public:** `https://github.com/users/bakadev/packages/container/package/national-parks-collector` -> Package settings -> Danger Zone -> Change visibility -> Public. (Personal account, so the path says `/users/`.)
- **Private:** create a classic personal access token with `read:packages` and run `docker login ghcr.io -u <github-username>` on the server. Skip this if step 0 showed a `ghcr.io` entry that already has access. The package only exists after step 3, so this step cannot come earlier.

## Step 6: create the stack on the server (You)

From your machine, in the repo:

```bash
ssh root@72.62.80.77 'mkdir -p /opt/docker/national-parks-collector'
scp docker-compose.prod.yml root@72.62.80.77:/opt/docker/national-parks-collector/docker-compose.yml
```

On the server, create `.env`. Type the key yourself; do not paste it into chat or logs:

```bash
cd /opt/docker/national-parks-collector
umask 077
nano .env          # one line: NPS_API_KEY=<your key>   (leave empty or omit to run without it)
chmod 600 .env
```

`docker-compose.yml` on the server is a manual copy of `docker-compose.prod.yml`. Copy it again whenever that file changes; a deploy only pulls the image, it does not update the compose file.

Start it:

```bash
docker compose pull
docker compose up -d --wait        # returns once the container is healthy, fails if it never is
docker compose ps                  # "healthy" (up to ~20 s start period)
docker compose logs -f app         # Ctrl-C to stop following
```

Health check from inside the container, before touching the proxy:

```bash
docker exec national-parks-collector-app node -e "fetch('http://localhost:3000/api/health').then(r=>r.text()).then(console.log)"
# {"status":"ok"}
```

## Step 7: Nginx Proxy Manager proxy host (You, or Claude can do this once the tunnel is open)

Port 81 should stay firewalled, so tunnel to it:

```bash
ssh -L 8181:localhost:81 root@72.62.80.77
# open http://localhost:8181 and log in (you do this)
```

Hosts -> Proxy Hosts -> Add Proxy Host.

Details tab:

- Domain Names: `parks.bakadev.cloud`
- Scheme: `http`
- Forward Hostname / IP: `national-parks-collector-app`
- Forward Port: `3000`
- Block Common Exploits: ON
- Websockets Support: OFF is fine (the app uses none)

SSL tab:

- SSL Certificate: Request a new SSL Certificate
- Force SSL: ON
- HTTP/2 Support: ON
- Agree to the Let's Encrypt terms

Save. If the certificate request fails, DNS has not propagated; wait and retry from the SSL tab.

## Step 8: verify (You)

```bash
curl -sI https://parks.bakadev.cloud | head -n 1      # HTTP/2 200
curl -s  https://parks.bakadev.cloud/api/health       # {"status":"ok"}
curl -sI https://parks.bakadev.cloud/parks/zion | head -n 1
```

Then open a park page in a browser and confirm an NPS photo loads (needs `NPS_API_KEY`). Image optimisation inside the container is otherwise unproven.

Re-run the workflow (Actions -> Deploy national-parks-collector to VPS -> Run workflow, branch `main`). Every step, including SSH, should now pass. The deploy step waits for the container to report healthy (`docker compose up -d --wait`), so a container that never starts fails the workflow. From here every push to `main` deploys.

Confirm the neighbours are untouched:

```bash
curl -sI https://bakadev.cloud | head -n 1
curl -sI https://katagami.bakadev.cloud | head -n 1
```

## App-specific notes

- **Not indexed.** Every page is `noindex` and `robots.txt` disallows `/`. Change that only when you decide to share the site.
- **Collection data lives in each visitor's browser** (localStorage). A deploy never loses or shares anyone's collection. There is nothing to back up on the server.
- **`NPS_API_KEY` is optional at runtime.** Without it the park pages show a quiet "unavailable" note for live NPS sections; the map, collection and milestones are unaffected. With a key, park pages regenerate in the background at most every 5 minutes (NPS responses are cached for 1 hour for alerts and 24 hours for park details). The key is read only on the server and is not in the image.
- **After each deploy, live info is briefly missing.** The image is built without the key, so for a few minutes after every deploy park pages show "Live park info is unavailable right now" until they regenerate. Without a key they always do.
- **NPS can be slow.** The client waits up to 90 seconds for each NPS call (details and alerts run in parallel). A local build with the key present can take several minutes when NPS is slow; CI and the Docker image build without the key and are fast. Set `NPS_DEBUG=1` in the server `.env` to log one line per NPS call (endpoint, park code, status or timeout, elapsed ms; never the key).
- **Memory:** the compose file caps the container at 512 MB so a fault here cannot starve the other apps sharing the 8 GB.
- **Image optimizer cache** lives inside the container and resets on each deploy. That is fine.

### Day-2 operations

```bash
cd /opt/docker/national-parks-collector
docker compose logs -f app
docker compose restart app
docker compose ps
```

Roll back to an earlier commit's image. The tag is the full 40-character commit SHA (`git rev-parse <commit>`), not the short one:

```bash
cd /opt/docker/national-parks-collector
sed -i 's|ghcr.io/bakadev/national-parks-collector:.*|ghcr.io/bakadev/national-parks-collector:<full-40-char-sha>|' docker-compose.yml
docker compose pull && docker compose up -d
# set the tag back to :latest once main is fixed
```

### Troubleshooting

| Symptom | Likely cause |
|---|---|
| 502 from NPM | Container not on `proxy`, wrong forward hostname or port, or still starting |
| Certificate request fails | A record missing or not propagated; port 80 blocked |
| `network proxy declared as external, but could not be found` | `proxy` missing. Stop and report; do not create it |
| `docker compose pull` denied / unauthorized | Package is private and the server is not logged in (step 5) |
| Workflow SSH: "No such file or directory" | `/opt/docker/national-parks-collector` not created yet (step 6) |
| Workflow SSH fails to authenticate | `VPS_SSH_KEY` is not the private half of a key in `/root/.ssh/authorized_keys` |
| Container restarts in a loop | `docker compose logs app`; check `.env` syntax |

## What Claude can do in your browser

With you signed in and watching, Claude (through the Chrome extension) can add the DNS A record in hPanel, change the GHCR package visibility, and fill in the Nginx Proxy Manager proxy host form once your SSH tunnel is open. Claude will not type or paste secrets: the SSH private key, tokens, the NPM admin password and the NPS key. So the GitHub secrets, every login and the server `.env` are yours. Claude will not push, SSH to the server or run anything on it.

## Outstanding checklist

- [ ] Step 0: read-only checks on the server
- [ ] Step 1: DNS A record `parks` -> `72.62.80.77`
- [ ] Step 2: GitHub secrets `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`
- [ ] Step 3: first `git push -u origin main` (starts the workflow)
- [ ] Step 4: confirm the first run failed only at the SSH step
- [ ] Step 5: GHCR package public, or `read:packages` login on the server
- [ ] Step 6: `/opt/docker/national-parks-collector/` with `docker-compose.yml` and `.env` (mode 600), `docker compose up -d`, container `healthy`
- [ ] Step 7: NPM proxy host with SSL for `parks.bakadev.cloud`
- [ ] Step 8: verify the site and health endpoint, re-run the workflow, check the neighbours
