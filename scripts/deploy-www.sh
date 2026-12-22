#!/usr/bin/env bash
# Buduje grę i publikuje ją na https://bogus.axile.pl (host `www` z ~/.ssh/config, tylko z sieci domowej).
set -euo pipefail; cd "$(dirname "$0")/.."
npm run build
# Nakładka do komentarzy istnieje tylko w coopie, tutaj dawałaby 404.
sed -i '/_agentation/d' dist/index.html
# Rozpakowanie obok i podmiana katalogu, żeby nikt nie trafił na połowę plików. Na `www` nie ma rsync.
tar -C dist --owner=0 --group=0 -cf - . | ssh www 'sudo -n sh -euc "
  cd /srv/www; rm -rf .bogus.new .bogus.old; mkdir .bogus.new; tar -xf - -C .bogus.new
  chmod -R u=rwX,go=rX .bogus.new; test -s .bogus.new/index.html
  [ ! -e bogus ] || mv bogus .bogus.old; mv .bogus.new bogus; rm -rf .bogus.old"'
# Cloudflare dokleja do HTML swój skrypt, więc zamiast całej strony porównuję nazwę zbudowanego pliku JS.
js=$(basename dist/assets/index-*.js)
curl -fsS https://bogus.axile.pl/ | grep -F "$js" >/dev/null && echo 'OK: https://bogus.axile.pl'
