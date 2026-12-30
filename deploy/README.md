# Deployment

Baxel runs on one DigitalOcean droplet with 1 GB of memory. That number decides
the shape of everything here: **the droplet compiles nothing.** GitHub Actions
builds the images and pushes them to the registry; the machine only pulls and
runs. `pnpm install` over the workspace and `vite build` do not fit in 1 GB, and
a deployment that needs them would fail on the day the app grew, not on the day
someone chose the droplet.

## What lives where

|                    |                                                         |
| ------------------ | ------------------------------------------------------- |
| Source             | GitHub, `achtaitaipai/bxl`                              |
| Images             | `ghcr.io/achtaitaipai/bxl/{server,web,search}`, private |
| Production secrets | `/srv/baxel/.env` on the droplet, nowhere else          |
| SQLite database    | Docker volume `baxel_data`, mounted at `/app/data`      |
| Search model       | `/srv/baxel/search-model`, read-only, copied by hand    |
| TLS certificates   | Docker volume `caddy_data`                              |

Two compose stacks, joined by a Docker network named `web`:

```
/srv/caddy/   the shared proxy — holds 80/443 and the certificates
/srv/baxel/   the application — publishes no port, reachable through Caddy alone
```

**The app publishes no ports at all.** `apps/server` calls `serve()` without a
hostname, so it listens on every interface; a port mapping would put it on the
internet past ufw, because Docker writes its own iptables rules upstream of the
firewall's. The proxy is the only way in.

Separate images rather than one: `apps/server` is the API, `apps/web` is the static
bundle, and the server does not serve the bundle. They share one `IMAGE_TAG`,
because a browser app and the API it calls have to be the same commit.
`apps/search` is the third, on a network of its own with the server and with no
way to the Internet. It is the only one the site can do without.

## Addresses

|                 |                                |
| --------------- | ------------------------------ |
| `baxel.art`     | the app — `baxel-web:80`       |
| `api.baxel.art` | the API — `baxel-server:3001`  |
| `www.baxel.art` | permanent redirect to the apex |

Siblings under one registrable domain, which is what keeps
`AUTH_COOKIE_SAME_SITE=lax` correct: the browser calls them one site, so the
session cookie survives the Google callback's top-level navigation. Anything
else there and every request arrives signed out, silently.

## First install

Everything below is once per droplet. Steps 1 to 6 are the machine, 7 to 11 are
this app, and step 12 is the first deployment.

Do step 7 as soon as step 1 gives you an address: DNS takes its time, and
nothing before step 11 depends on it.

### 1. The droplet

Basic Regular, 1 GB / 1 vCPU / 25 GB, Ubuntu 24.04 LTS, region `fra1` or
`ams3`, your SSH key, hostname `baxel`, monitoring on.

### 2. Swap

Not optional on 1 GB. `docker compose pull` decompresses layers, and Node at
~200 MB beside two Caddys leaves little room for a spike.

```sh
fallocate -l 2G /swapfile && chmod 600 /swapfile
mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
echo 'vm.swappiness=10' > /etc/sysctl.d/99-swap.conf
sysctl -p /etc/sysctl.d/99-swap.conf
```

The `fstab` line is what brings it back after a reboot; without it `swapon`
does not survive one, and the net is gone without anyone noticing. `swappiness`
at 10 rather than the default 60 makes the swap a cushion for a spike instead of
an extension of the memory — at 60 the kernel moves live pages out by habit, and
on a droplet's disk that is felt.

### 3. The deploy user

Generate the pair CI will use, on your machine, with no passphrase — a
non-interactive job cannot type one. Keep the private half for the `VPS_SSH_KEY`
secret in step 12.

```sh
ssh-keygen -t ed25519 -C baxel-deploy -f ~/.ssh/baxel_deploy -N ''
```

Then, on the droplet:

```sh
adduser --disabled-password --gecos '' deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
usermod -aG sudo deploy
passwd deploy
```

Both public keys go in `/home/deploy/.ssh/authorized_keys` (`chmod 600`, owned
by `deploy`): the CI one, and your own, so day-to-day commands do not need root.

The password is not an SSH password — `PasswordAuthentication no` is already set
on a DigitalOcean image, twice. It authenticates `sudo`, and it logs you in on
the provider's console the day SSH stops answering. An account created
`--disabled-password` has no secret to check, so without this `sudo` refuses it.

Giving `deploy` sudo is less of a concession than it looks: step 5 puts it in
the `docker` group, and that is already root-equivalent — `docker run -v /:/host
--privileged` is all it takes. The fence would have had no field behind it.

Verify both keys before going further, the CI one with `IdentitiesOnly` so ssh
cannot quietly fall back to yours:

```sh
ssh deploy@<ip> whoami
ssh -i ~/.ssh/baxel_deploy -o IdentitiesOnly=yes deploy@<ip> whoami
```

**Close root's door last, after step 6.** Everything between here and there
needs root, and an open session is the only thing that survives the restart
below — a fresh terminal will not get in:

```sh
printf 'PermitRootLogin no\n' > /etc/ssh/sshd_config.d/99-hardening.conf
sshd -t && systemctl restart ssh
```

A drop-in rather than an edit of `/etc/ssh/sshd_config`: the image's own line
stays readable, and what overrides it is in a file whose name says why. `sshd -t`
checks the config before the restart — without it, a typo locks you out for
good.

### 4. Firewall

```sh
ufw default deny incoming && ufw default allow outgoing
ufw allow 22 && ufw allow 80 && ufw allow 443
ufw enable
```

This protects the host. It does **not** protect a port Docker publishes, which
is why the app stack publishes none.

### 5. Docker

The [official repository](https://docs.docker.com/engine/install/ubuntu/), not
the distribution's package: that one is frozen at whatever the image shipped
with, and does not carry `docker compose` as a plugin.

Then bound the logs, before anything writes any. The default driver writes
without a limit, and this disk is 25 GB — a chatty container fills it in weeks,
and a full disk under SQLite is not a legible error, it is writes that fail:

```sh
cat > /etc/docker/daemon.json <<'JSON'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
JSON
systemctl restart docker
usermod -aG docker deploy
```

`deploy` has to reopen its session for the group to take: membership is read at
login and does not join a shell already running.

### 6. The shared network

```sh
docker network create web
```

Both stacks declare it `external`, so neither creates it and `docker compose
down` in either leaves the other's connection standing.

Run it as `deploy`, without `sudo`. That it works is the check on step 5's group
— it is exactly what GitHub Actions will do, and a `permission denied` on the
socket here is the same one a deployment would hit.

### 7. DNS, before Caddy

Three A records — `baxel.art`, `api.baxel.art`, `www.baxel.art` — pointing at
the droplet's IPv4. Caddy asks for a certificate per name the moment it starts,
and a name that does not resolve yet spends a Let's Encrypt failure (five per
hour, per account). Check all three first:

```sh
dig +short baxel.art api.baxel.art www.baxel.art
```

### 8. The files

From a checkout on your machine:

`/srv` is `root:root` on a fresh Ubuntu, so the two directories are made with
`sudo` and handed to `deploy` — everything after that is an ordinary copy.
`ssh -t` because `sudo` wants a terminal to ask for the password on.

```sh
ssh -t deploy@<ip> 'sudo mkdir -p /srv/caddy /srv/baxel && sudo chown deploy:deploy /srv/caddy /srv/baxel'
scp deploy/caddy/docker-compose.yml deploy/caddy/Caddyfile deploy@<ip>:/srv/caddy/
scp deploy/app/docker-compose.yml deploy@<ip>:/srv/baxel/
scp deploy/app/.env.example deploy@<ip>:/srv/baxel/.env
ssh deploy@<ip> 'chmod 600 /srv/baxel/.env'
```

### 9. Fill in the secrets

In `/srv/baxel/.env`:

- `BETTER_AUTH_SECRET` — `openssl rand -base64 32`. Rotating it later signs
  every visitor out.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — from step 10.

Everything else in the file is already right for these addresses.

This file is the one part of the deployment nothing ships: it is copied up by
hand, once, and every release afterwards reads whatever is in it. So a release
that adds a variable to `packages/env/src/server.ts` needs the value put here
_before_ it goes live — `PUBLIC_WEB_URL` was the first to be added this way.
The deploy job checks the file for each required name before it pulls anything,
because the failure it prevents is invisible otherwise: a server that throws on
`@repo/env/server` still reports the image it was asked for, so every step of
the deployment succeeds and the site is simply down until the last probe gives
up. Refused up front, the release that works keeps serving.

### 10. A Google OAuth client for production

At [the credentials console](https://console.cloud.google.com/apis/credentials),
one client per environment, with this authorised redirect URI:

```
https://api.baxel.art/api/auth/callback/google
```

It is `PUBLIC_SERVER_URL` plus that path — which is why `PUBLIC_SERVER_URL` has
to be an address a browser can reach, not an origin internal to the machine.

### 11. Start the proxy

```sh
cd /srv/caddy && docker compose up -d && docker compose logs -f caddy
```

Wait for `certificate obtained successfully`, once per name. The site answers
502 until the app exists — that is the expected state at this point.

### 12. GitHub secrets, then the button

In the repository settings:

| Name                | Kind     | Value                                       |
| ------------------- | -------- | ------------------------------------------- |
| `VPS_HOST`          | secret   | the droplet's IPv4                          |
| `VPS_SSH_KEY`       | secret   | the private key, `-----BEGIN` line included |
| `PUBLIC_SERVER_URL` | variable | `https://api.baxel.art`                     |
| `PUBLIC_WEB_URL`    | variable | `https://baxel.art`                         |

Both are what the web image is built against, and both end up inside it:
`PUBLIC_SERVER_URL` in the bundle, as the API every call goes to, and
`PUBLIC_WEB_URL` in the head of `index.html`, as the absolute `og:url` and
`og:image` a crawler unfurls. The deploy job probes with the second one too.
Both are _variables_ rather than secrets: they are served to every visitor
anyway, and marking them secret would only redact them from the logs that are
meant to show which addresses a build was pointed at. Moving the app to another
domain means changing these two, `/srv/baxel/.env` and
`deploy/caddy/Caddyfile`.

Left unset, either one fails the web image build on `@repo/env/server` rather
than shipping a bundle that throws in the browser — or a page whose every link
preview names a site that is not this one.

Nothing is needed for registry access — the workflow authenticates with the
run's own ephemeral `GITHUB_TOKEN`, so no durable token sits on the droplet.

Then push to `main`. That publishes a set of images tagged with the commit, and
stops there. **Publishing is not deploying**: what goes live is chosen by hand,
from the Actions tab — workflow **Deploy**, _Run workflow_, `image_tag` left at
`latest`.

The split is what makes rolling back cheap, and it is the only reason a
deployment is a button rather than a consequence of merging.

## Day to day

```sh
cd /srv/baxel
docker compose logs -f server
docker compose ps                 # health comes from /ready
docker compose up -d              # after editing .env
docker compose restart server

cd /srv/caddy
docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile
```

The Caddy reload is hot: no dropped connection, and nothing else on the machine
is touched.

**The proxy config is the one thing CI never deploys.** `deploy/caddy/Caddyfile`
in the repository is a copy of `/srv/caddy/Caddyfile` on the droplet, and the
Deploy workflow does not mention it — it pulls images and nothing else. So a
change to that file ships only when somebody copies it up by hand:

```sh
scp deploy/caddy/Caddyfile deploy@<ip>:/srv/caddy/
ssh deploy@<ip> 'cd /srv/caddy && docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile'
```

That matters most for the link previews. The block routing crawler user-agents
on `/s/*` to the API lives in that file, and every local check passes without
it — a deployment where it was never reloaded looks completely healthy, right up
until somebody pastes a sprite link into Slack and gets the generic card. The
deploy job's last probe is there to catch exactly that: it asks for `/s/probe`
as `facebookexternalhit` and expects the API's `404` rather than the bundle's
`200`.

Validate before copying, so a typo cannot take the site down on reload:

```sh
docker run --rm -v "$PWD/deploy/caddy/Caddyfile:/etc/caddy/Caddyfile:ro" \
  caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile
```

Migrations apply themselves each time the server container starts, before it
listens — `RUN_MIGRATIONS_ON_BOOT=true`, which is safe here because there is
exactly one container and Drizzle takes no advisory lock. A migration that
fails keeps the app down, deliberately: better stopped than serving a schema
older than the code.

**Naming a moderator** — the same script `pnpm moderator` runs locally is in the
image:

```sh
docker compose exec server node dist/moderator.mjs someone@example.com
```

The role reaches them on their next sign-in: sessions are cached for five
minutes.

**Do not seed production.** `@repo/seed` is not in the image, and the demo
accounts exist to fill a local feed.

## The search model

The search finds drawings by what they show thanks to a model of about 390 MB,
which is in neither the repository nor the image. It is copied up once, and again
only when `apps/search/scripts/export_model.py` changes:

```sh
uv run apps/search/scripts/export_model.py data/search-model
ssh deploy@<ip> mkdir -p /srv/baxel/search-model
rsync -av data/search-model/ deploy@<ip>:/srv/baxel/search-model/
scp deploy/app/docker-compose.yml deploy@<ip>:/srv/baxel/
```

The last line is for a droplet set up before the search existed: like `.env`, the
compose file is copied by hand. **Copy both just before deploying the release that
brings the search**, so that the deployment is what starts it. In any other order
nothing breaks, the site searching titles until both are there; the service looks
for its model when it starts, so a model that arrived late wants a
`docker compose restart search`.

The server then reads the whole gallery on its own, in batches, and every new or
renamed drawing within the hour:

```sh
docker compose logs server | grep 'sprites read'
docker stats --no-stream baxel-search
```

A changed model is swapped in the same way, into a folder beside the first so that
no search meets half of it:

```sh
rsync -av data/search-model/ deploy@<ip>:/srv/baxel/search-model-next/
ssh deploy@<ip> 'cd /srv/baxel \
  && mv search-model search-model-old && mv search-model-next search-model \
  && docker compose up -d --force-recreate search && docker compose restart server'
```

The restart is what starts the reading at once rather than within the hour. Until
it is done, about an hour for 1,500 drawings, the ones still waiting are
found by their titles alone.

Too heavy after all? `docker compose stop search` gives the memory back and
leaves the site searching titles.

## The title tags

Other words for the titles, so that « Megot » is found by « cigarette ». They are
asked of Claude and need a key, in its own workspace of the
[Console](https://platform.claude.com) with a low spend limit. It goes in
`/srv/baxel/.env`, and the server has to be recreated to read it:

```sh
ANTHROPIC_API_KEY=…                                  # the line to add
docker compose up -d --force-recreate server
docker compose logs server | grep 'titles tagged'
```

Without it nothing breaks: no new title is tagged, and the search goes on with
the tags it has.

## Rolling back

The same button, with the sha of the commit you want back in `image_tag`. It
takes a full 40-character sha or `latest`, and refuses anything else — the value
reaches a shell on the droplet.

No rebuild: CI tagged every green commit's images when it published them, so
going back is a pull and a restart. The job writes the tag into
`/srv/baxel/.env`, which is then the machine's own record of what is live —
readable without asking the registry, and what a container the daemon restarts
later comes back as.

What it does not undo is the database. Migrations already applied stay applied,
so a rollback across one is a rollback of the code onto a newer schema. Read the
migration before reaching for a tag older than it.

Recent releases roll back without the network: `docker image prune -f` only
removes untagged layers, so images the droplet has already pulled stay on it.
Reaching further needs a registry login of your own — the token CI logs in with
expires with the job:

```sh
echo <a personal access token with read:packages> | docker login ghcr.io -u <you> --password-stdin
```

## Backing up

There is **no automated backup**. The recipe, run from `/srv/baxel`:

```sh
docker compose exec -T server node -e "
  const { createClient } = require('@libsql/client');
  const c = createClient({ url: 'file:/app/data/baxel.db' });
  c.execute(\"vacuum into '/app/data/backup.db'\").then(() => c.close());
"
docker compose cp server:/app/data/backup.db ./baxel-$(date +%F).db
docker compose exec -T server rm /app/data/backup.db
```

`vacuum into` rather than copying the file: the database runs in WAL mode, so
`baxel.db`, `baxel.db-wal` and `baxel.db-shm` are one thing and a copy of the
first alone is a copy of an older, possibly inconsistent database. `sqlite3` is
not in the image; the driver is.

## What is not in place

- **Automated backups.** The volume survives a redeploy, not the droplet's
  destruction. DigitalOcean's weekly snapshots are worth turning on, but a
  snapshot of a live SQLite file is not a consistent copy — the recipe above is.
- **Monitoring and alerting.** `/health` and `/ready` are there for an uptime
  check to poll; nothing polls them.
- **More than one instance.** One SQLite file, migrations at boot, and both tRPC
  rate limiters holding their counters in process memory all assume a single
  writer.
