#!/usr/bin/env bash
set -Eeuo pipefail

release="$(realpath "${1:?Pass the extracted release directory}")"
expected="${2:?Pass the SHA256 of the currently deployed demos.js}"
live=/root/lap
test -f "$release/toyshop/src/index.mjs"
test -f "$release/site/src/demos.js"
test "$(sha256sum "$live/site/src/demos.js" | cut -d' ' -f1)" = "$expected" || { echo 'The main demo catalog changed. Preserve it and reconcile before deploying.' >&2; exit 1; }

backup="/root/lap-deploy-backups/toyshop/$(date -u +%Y%m%dT%H%M%SZ)"
install -d -m 700 "$backup" /root/lap-data/toyshop
cp /etc/caddy/Caddyfile "$backup/Caddyfile"
cp "$live/site/src/demos.js" "$backup/demos.js"
cp "$live/package.json" "$backup/package.json"
existed=0
if pm2 describe lap-toyshop >/dev/null 2>&1; then existed=1; fi
if test -d "$live/toyshop"; then cp -a "$live/toyshop" "$backup/toyshop"; fi

rollback() {
    trap - ERR
    echo "Deployment failed; restoring the previous main-site files and Caddy config. Backup: $backup" >&2
    cp "$backup/demos.js" "$live/site/src/demos.js"
    cp "$backup/package.json" "$live/package.json"
    cp "$backup/Caddyfile" /etc/caddy/Caddyfile
    if test "$existed" = 1; then
        cp -a "$backup/toyshop/." "$live/toyshop/"
        pm2 restart lap-toyshop >/dev/null || true
    else
        pm2 delete lap-toyshop >/dev/null 2>&1 || true
    fi
    caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 && systemctl reload caddy || true
    pm2 restart lap >/dev/null || true
    exit 1
}
trap rollback ERR

install -d "$live/toyshop"
cp -a "$release/toyshop/." "$live/toyshop/"
cp "$release/site/src/demos.js" "$live/site/src/demos.js"
for name in toyshop-desktop.webp toyshop-mobile.webp toyshop-photo.webp; do
    cp "$release/site/public/images/demo/$name" "$live/site/public/images/demo/$name"
done
cp "$release/site/public/images/og/demo-toyshop.jpg" "$live/site/public/images/og/demo-toyshop.jpg"

python3 - "$release" "$live" <<'PY'
import json,os,sys
from pathlib import Path
release,live=map(Path,sys.argv[1:])
incoming=json.loads((release/'package.json').read_text())
target=live/'package.json'
data=json.loads(target.read_text())
for key in ['toyshop','toyshop:dev','test:toyshop','test:toyshop:browser']:
    data['scripts'][key]=incoming['scripts'][key]
if 'toyshop/tests/*.test.mjs' not in data['scripts']['test']:
    data['scripts']['test']+=' toyshop/tests/*.test.mjs'
temporary=target.with_suffix('.json.toyshop-new')
temporary.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
os.replace(temporary,target)
PY

cd "$live"
export NODE_ENV=production
export TOYSHOP_HOST=127.0.0.1 TOYSHOP_PORT=3016
export TOYSHOP_PUBLIC_BASE_URL=https://toyshop.linkactionprotocol.com
export TOYSHOP_DB_PATH=/root/lap-data/toyshop/toyshop.db TOYSHOP_IP_HEADER=x-real-ip
if test "$existed" = 1; then
    pm2 restart lap-toyshop --update-env
else
    pm2 start toyshop/src/index.mjs --name lap-toyshop --cwd "$live" --node-args='--disable-warning=ExperimentalWarning'
fi
curl -fsS --retry 8 --retry-delay 1 --retry-connrefused --max-time 10 http://127.0.0.1:3016/.well-known/lap.json | python3 -c 'import json,sys; m=json.load(sys.stdin); assert m["provider"]["url"]=="https://toyshop.linkactionprotocol.com"; assert len(m["actions"])==2; print("Toyshop local health check passed")'

python3 - "$release" <<'PY'
from pathlib import Path
import sys
file=Path('/etc/caddy/Caddyfile')
text=file.read_text()
if 'toyshop.linkactionprotocol.com' not in text:
    file.write_text(text.rstrip()+'\n\n'+(Path(sys.argv[1])/'toyshop/deploy/Caddyfile').read_text().strip()+'\n')
PY
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy
pm2 restart lap
pm2 save
trap - ERR
printf 'Toyshop installed. Persistent data: %s\nBackup: %s\n' "$TOYSHOP_DB_PATH" "$backup"
