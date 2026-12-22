#!/usr/bin/env bash
# Buduje grę i publikuje ją na https://bogus.coop.axile.pl
set -e; cd "$(dirname "$0")/.."; npm run build
mkdir -p /srv/coop/bogus; rsync -a --delete dist/ /srv/coop/bogus/ 2>/dev/null || cp -r dist/. /srv/coop/bogus/
curl -sf -o /dev/null -w '%{http_code}\n' -H 'Host: bogus.coop.axile.pl' http://127.0.0.1/
