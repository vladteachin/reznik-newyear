#!/bin/sh
# Выкладывает игру в папку newyear на сайте школы. Доступы берёт из ~/ключи, в код они не попадают.
set -e
cd "$(dirname "$0")/../.."
set -a; . "$HOME/ключи/reg-ru-hosting.env"; . "$HOME/ключи/новогодняя-игра-сервер.env"; set +a
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
printf '#!/bin/sh\nprintf "%%s\\n" "$REGRU_SSH_PASS"\n' > "$T/ask"; chmod 700 "$T/ask"
export SSH_ASKPASS="$T/ask" SSH_ASKPASS_REQUIRE=force
S="ssh -o PubkeyAuthentication=no -o NumberOfPasswordPrompts=1 -o StrictHostKeyChecking=accept-new"
TO="$REGRU_USER@$REGRU_HOST"; DIR=www/reznikeducation.ru/newyear
node -e "process.stdout.write(require('./api/_ip.js').token())" | $S "$TO" 'umask 077; cat > newyear-proxy.key'
mkdir "$T/site"
cp -R index.html ./*.css ./*.js inter.woff2 art files dev/hosting/.htaccess dev/hosting/api.php "$T/site/"
find "$T/site" -type d -exec chmod 755 {} +; find "$T/site" -type f -exec chmod 644 {} +
# Новая версия собирается рядом и встаёт на место одной заменой папки.
COPYFILE_DISABLE=1 tar -C "$T/site" -czf - . | $S "$TO" "set -e; rm -rf newyear-next newyear-old; mkdir newyear-next; tar -xzf - -C newyear-next; [ ! -d $DIR ] || mv $DIR newyear-old; mv newyear-next $DIR; chmod 755 $DIR; rm -rf newyear-old"
echo "Готово: https://reznikeducation.ru/newyear/"
