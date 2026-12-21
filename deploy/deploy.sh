#!/bin/bash
set -euo pipefail
umask 027
read -r operation revision extra <<< "${SSH_ORIGINAL_COMMAND:-}"
if [[ "$operation" != deploy || ! "$revision" =~ ^[0-9a-f]{40}$ || -n "${extra:-}" ]]; then
  echo 'Only deploy <40-character commit SHA> is allowed.' >&2; exit 1
fi
base=/var/www/MiCar_CNPM
exec 9>"$base/shared/deploy.lock"
flock -w 120 9
release="$base/releases/$revision-$(date +%s)"
mkdir "$release"
trap 'rm -f "$base/current.next"' EXIT
tar -xzf - --no-same-owner -C "$release"
find "$release" -type d -exec chmod 755 {} +
find "$release" -type f -exec chmod 644 {} +
cd "$release"
find backend frontend/api Unit_Test -name '*.php' -print0 | xargs -0 -n1 php -l > "$base/shared/php-lint.log"
php Unit_Test/DonViQuyTacNghiepVu.php > "$base/shared/unit-test.log"
ln -s "$base/shared/.env" .env
ln -s "$base/shared/storage" backend/storage
ln -s "$base/shared/uploads" frontend/uploads
php -r '$c=parse_ini_file(".env",false,INI_SCANNER_RAW);putenv("PGPASSWORD=".$c["MICAR_DB_PASSWORD"]);passthru("pg_dump -h 127.0.0.1 -U micar_test -Fc micar_test > ".escapeshellarg("/var/www/MiCar_CNPM/shared/backups/before-".date("Ymd-His").".dump"),$status);exit($status);'
php backend/database/setup.php
printf '%s\n' "$revision" > REVISION
previous=$(readlink "$base/current" || true)
ln -s "$release" "$base/current.next"
mv -Tf "$base/current.next" "$base/current"
if ! curl --fail --silent --show-error --location --max-time 15 --resolve micar.tuqngaidev.site:80:127.0.0.1 --resolve micar.tuqngaidev.site:443:127.0.0.1 'http://micar.tuqngaidev.site/api/index.php?action=bootstrap' | php -r '$d=json_decode(stream_get_contents(STDIN),true);exit(!is_array($d)||empty($d["ok"]));'; then
  if [[ -n "$previous" ]]; then ln -s "$previous" "$base/current.next"; mv -Tf "$base/current.next" "$base/current"; fi
  echo 'Health check failed; previous code restored. Schema changes are not automatically reverted.' >&2; exit 1
fi
printf '%s deployed %s\n' "$(date -Is)" "$revision" >> "$base/shared/deploy.log"
echo "Deployed $revision"
