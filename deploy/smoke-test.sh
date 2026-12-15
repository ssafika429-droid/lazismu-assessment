#!/usr/bin/env bash
# Uji asap pasca-deploy. Hanya MEMBACA (kecuali login/logout jika kredensial diberikan).
# Pemakaian:
#   API_URL=https://api.contoh.org APP_ORIGIN=https://app.contoh.org ./smoke-test.sh
# Opsional uji login (kredensial dari lingkungan, tidak ditampilkan atau disimpan):
#   SMOKE_LOGIN=... SMOKE_PASSWORD=... API_URL=... APP_ORIGIN=... ./smoke-test.sh
set -u
: "${API_URL:?isi API_URL}"; : "${APP_ORIGIN:?isi APP_ORIGIN}"
API_URL="${API_URL%/}"
jar="$(mktemp)"; trap 'rm -f "$jar"' EXIT
pass=0; fail=0
ok()  { echo "PASS  $1"; pass=$((pass+1)); }
bad() { echo "FAIL  $1"; fail=$((fail+1)); }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

[ "$(code "$API_URL/up")" = 200 ] && ok "health /up = 200" || bad "health /up"

h="$(curl -s -D - -o /dev/null -c "$jar" -H "Origin: $APP_ORIGIN" "$API_URL/sanctum/csrf-cookie")"
echo "$h" | grep -qi "^access-control-allow-origin: $APP_ORIGIN" && ok "CORS mengizinkan $APP_ORIGIN" || bad "CORS asal frontend"
echo "$h" | grep -qi "^access-control-allow-credentials: true" && ok "CORS credentials=true" || bad "CORS credentials"
echo "$h" | grep -qi "set-cookie: XSRF-TOKEN" && ok "cookie XSRF-TOKEN terkirim" || bad "cookie XSRF-TOKEN"
case "$API_URL" in https://*) echo "$h" | grep -i "set-cookie" | grep -qi "secure" && ok "cookie bertanda Secure" || bad "cookie tanpa Secure";; esac

# Dengan satu asal terkonfigurasi, Laravel selalu membalas asal itu (bukan memantulkan Origin penyerang),
# jadi yang diperiksa: tidak boleh "*" dan tidak boleh sama dengan asal tak dikenal.
acao="$(curl -s -D - -o /dev/null -H "Origin: https://asal-tak-dikenal.invalid" "$API_URL/sanctum/csrf-cookie" \
        | tr -d '\r' | awk -F': ' 'tolower($1)=="access-control-allow-origin"{print $2}')"
{ [ "$acao" != "*" ] && [ "$acao" != "https://asal-tak-dikenal.invalid" ]; } && ok "CORS tidak mengizinkan asal tak dikenal" || bad "CORS mengizinkan asal tak dikenal ($acao)"

[ "$(code -H 'Accept: application/json' "$API_URL/api/user")" = 401 ] && ok "/api/user tanpa login = 401" || bad "/api/user tanpa login"
body="$(curl -s -H 'Accept: application/json' "$API_URL/api/tidak-ada-rute")"
echo "$body" | grep -qiE 'trace|vendor/|Illuminate\\' && bad "respons galat membocorkan jejak (APP_DEBUG?)" || ok "respons galat tanpa jejak debug"
for p in /.env /.git/config /storage/logs/laravel.log /composer.json; do
  c="$(code "$API_URL$p")"; { [ "$c" = 404 ] || [ "$c" = 403 ]; } && ok "$p tidak terbuka ($c)" || bad "$p terbuka ($c)"
done

if [ -n "${SMOKE_LOGIN:-}" ] && [ -n "${SMOKE_PASSWORD:-}" ]; then
  xsrf="$(awk '$6=="XSRF-TOKEN"{print $7}' "$jar" | tail -1 | sed 's/%3D/=/g')"
  esc() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }
  # Isi login lewat stdin (--data @-) agar password tidak muncul di daftar proses server.
  lc="$(printf '{"login":"%s","password":"%s"}' "$(esc "$SMOKE_LOGIN")" "$(esc "$SMOKE_PASSWORD")" | \
        curl -s -o /dev/null -w '%{http_code}' -b "$jar" -c "$jar" -H "Origin: $APP_ORIGIN" -H 'Accept: application/json' \
        -H "X-XSRF-TOKEN: $xsrf" -H 'Content-Type: application/json' --data @- "$API_URL/api/login")"
  [ "$lc" = 200 ] && ok "login = 200" || bad "login = $lc"
  [ "$(code -b "$jar" -H "Origin: $APP_ORIGIN" -H 'Accept: application/json' "$API_URL/api/user")" = 200 ] && ok "/api/user setelah login = 200" || bad "/api/user setelah login"
else
  echo "SKIP  uji login (SMOKE_LOGIN/SMOKE_PASSWORD tidak diisi)"
fi
echo "Hasil: $pass PASS, $fail FAIL"; [ "$fail" = 0 ]
