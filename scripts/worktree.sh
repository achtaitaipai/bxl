#!/usr/bin/env bash
#
# Creates a git worktree that is ready to `pnpm dev` next to the main checkout.
#
# Three of the four steps this replaces are the easy ones to forget: .env is
# gitignored, so a fresh worktree has none and stops at the first command that
# reads it; pnpm's symlink farm cannot be shared between checkouts, so
# node_modules has to be installed again; and Vite does not run with
# strictPort, so a second dev server on a port already held serves on the next
# one without saying so.
#
# The database follows the checkout and needs no port at all: DATABASE_URL
# defaults to `data/baxel.db` under whichever root `@repo/env` finds, so a
# worktree gets one of its own the moment it runs `pnpm db:migrate`. Nothing to
# reserve, and a migration on one branch cannot reach the other's rows — at the
# price of a migrate and a seed per worktree.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: pnpm worktree <branch>

Creates ../<repo>-<branch> as a git worktree, gives it its own .env with a free
SERVER_PORT/WEB_PORT pair, and installs its dependencies. The branch is checked
out if it exists locally or on origin, and created from HEAD otherwise.
EOF
}

if [ $# -eq 0 ]; then
  usage >&2
  exit 1
fi
case "$1" in
  -h | --help)
    usage
    exit 0
    ;;
esac

branch="$1"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# `/` is the one character a branch name carries that a directory name cannot.
target="$(dirname "$root")/$(basename "$root")-${branch//\//-}"
[ -e "$target" ] && {
  echo "worktree: $target already exists" >&2
  exit 1
}

# First assignment wins, quotes and blanks stripped — enough for the four
# `KEY=value` lines this reads, and deliberately not a dotenv parser.
env_value() {
  [ -f "$1" ] || return 0
  sed -n "s/^[[:space:]]*$2=//p" "$1" | head -n 1 | tr -d "\"' "
}

# Rewrites one assignment in place, appending it if the file has none. A
# temporary file rather than `sed -i`, whose suffix argument is not optional on
# the BSD sed that ships with macOS.
set_env() {
  local file="$1" key="$2" value="$3" tmp
  tmp="$(mktemp)"
  awk -v k="$key" -v v="$value" '
    !done && $0 ~ "^[[:space:]]*" k "=" { print k "=" v; done = 1; next }
    { print }
    END { if (!done) print k "=" v }
  ' "$file" >"$tmp"
  mv "$tmp" "$file"
}

# What the new .env is copied from. A clone that has not been set up yet only
# has the example, and its BETTER_AUTH_SECRET is empty — generated below.
source_env="$root/.env"
[ -f "$source_env" ] || source_env="$root/.env.example"
base_web="$(env_value "$source_env" WEB_PORT)"
base_server="$(env_value "$source_env" SERVER_PORT)"

# Read from the checkouts' .env files rather than probed on the network: a
# worktree that is simply not running right now still owns its ports, and
# handing them to a second worktree would only move the collision to the day
# both are up. One created by hand has no .env and so reserves nothing, which
# is the honest answer rather than a guess at what it runs on.
taken=''
while read -r keyword value; do
  [ "$keyword" = 'worktree' ] || continue
  for key in WEB_PORT SERVER_PORT; do
    taken="$taken $(env_value "$value/.env" "$key")"
  done
done < <(git -C "$root" worktree list --porcelain)

web=''
for step in $(seq 1 32); do
  candidate_web=$((base_web + step * 10))
  candidate_server=$((base_server + step * 10))
  case " $taken " in
    *" $candidate_web "* | *" $candidate_server "*) continue ;;
  esac
  web="$candidate_web"
  server="$candidate_server"
  break
done
[ -n "$web" ] || {
  echo "worktree: no free port pair left near $base_web/$base_server" >&2
  exit 1
}

if git -C "$root" show-ref --quiet --verify "refs/heads/$branch"; then
  git -C "$root" worktree add "$target" "$branch"
elif git -C "$root" remote get-url origin >/dev/null 2>&1 &&
  git -C "$root" ls-remote --exit-code --heads origin "$branch" >/dev/null 2>&1; then
  git -C "$root" worktree add --track -b "$branch" "$target" "origin/$branch"
else
  git -C "$root" worktree add -b "$branch" "$target"
fi

cp "$source_env" "$target/.env"
set_env "$target/.env" WEB_PORT "$web"
set_env "$target/.env" SERVER_PORT "$server"

# Everything below derives from the ports or from the checkout, and every one of
# them has a default that gets it right on its own — so a .env that leaves them
# commented needs nothing here, and that is the arrangement this script was
# written for.
#
# A .env that names one is another matter: it is copied verbatim like the rest
# of the file, so it would hand this worktree the *source* checkout's answer.
# Pinned URLs would point the new stack at the old ports; a pinned DATABASE_URL
# would give two branches one database, and a migration run in either felt in
# both. There is a reason to pin them — `pnpm build` validates under
# NODE_ENV=production, where the defaults are gone — so they are re-pointed here
# rather than argued out of the file.
#
# Only when there is something to re-point: `env_value` reads nothing off a
# commented line, which is the unset case, and an unset name stays unset.
[ -z "$(env_value "$target/.env" CORS_ORIGIN)" ] ||
  set_env "$target/.env" CORS_ORIGIN "\"http://localhost:$web\""
[ -z "$(env_value "$target/.env" PUBLIC_WEB_URL)" ] ||
  set_env "$target/.env" PUBLIC_WEB_URL "\"http://localhost:$web\""
[ -z "$(env_value "$target/.env" PUBLIC_SERVER_URL)" ] ||
  set_env "$target/.env" PUBLIC_SERVER_URL "\"http://localhost:$server\""
[ -z "$(env_value "$target/.env" DATABASE_URL)" ] ||
  set_env "$target/.env" DATABASE_URL "\"file:$target/data/baxel.db\""
[ -z "$(env_value "$target/.env" TEST_DATABASE_URL)" ] ||
  set_env "$target/.env" TEST_DATABASE_URL "\"file:$target/data/baxel-test.db\""

# Copying the secret rather than minting one keeps the sessions of the main
# checkout valid here, which is the difference between signing in again and not.
[ -n "$(env_value "$target/.env" BETTER_AUTH_SECRET)" ] ||
  set_env "$target/.env" BETTER_AUTH_SECRET "\"$(openssl rand -base64 32)\""

(cd "$target" && pnpm install)

cat <<EOF

  $target
  branch $branch — web http://localhost:$web, API http://localhost:$server
  Its own database under $target/data, empty until you fill it.

  cd "$target" && pnpm db:migrate && pnpm db:seed && pnpm dev
  git -C "$root" worktree remove "$target"    # when done

  Two commands still expect to be alone on this machine: pnpm test:e2e, whose
  ports are fixed at 4300/4400, and pnpm storybook on 6006.
EOF
