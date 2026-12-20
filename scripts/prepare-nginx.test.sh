#!/bin/sh
set -eu

ROOT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

DIST_SOURCE="$TMP_DIR/dist"
HTML_ROOT="$TMP_DIR/html"
NGINX_CONF="$TMP_DIR/nginx/default.conf"

check_model_api_locations() {
  prefix="$1"
  upstream="$2"
  sed -n "\|location ${prefix}/admin/desktop-errors {|,\|^    }|p" "$NGINX_CONF" > "$TMP_DIR/error-admin"
  grep -F "proxy_pass $upstream/admin/desktop-errors;" "$TMP_DIR/error-admin" >/dev/null
  grep -F 'proxy_set_header Host $http_host;' "$TMP_DIR/error-admin" >/dev/null
  grep -F 'access_log off;' "$TMP_DIR/error-admin" >/dev/null
  grep -F 'proxy_cache off;' "$TMP_DIR/error-admin" >/dev/null
  sed -n "\|location = ${prefix}/api/report/errors {|,\|^    }|p" "$NGINX_CONF" > "$TMP_DIR/error-location"
  grep -F "proxy_pass $upstream/api/report/errors;" "$TMP_DIR/error-location" >/dev/null
  grep -F 'access_log off;' "$TMP_DIR/error-location" >/dev/null
  grep -F 'proxy_cache off;' "$TMP_DIR/error-location" >/dev/null
  grep -F 'proxy_pass_request_headers off;' "$TMP_DIR/error-location" >/dev/null
  grep -F 'if ($identity != "") { return 400; }' "$TMP_DIR/error-location" >/dev/null
  grep -F 'proxy_set_header X-Real-IP $remote_addr;' "$TMP_DIR/error-location" >/dev/null
  grep -F 'proxy_set_header X-Forwarded-For $remote_addr;' "$TMP_DIR/error-location" >/dev/null
  for path in v1 v1beta v2 anthropic/v1/models; do
    sed -n "\|location ${prefix}/${path}/ {|,\|^    }|p" "$NGINX_CONF" > "$TMP_DIR/model-api-location"
    grep -F "proxy_pass $upstream/$path/;" "$TMP_DIR/model-api-location" >/dev/null
    grep -F 'proxy_buffering off;' "$TMP_DIR/model-api-location" >/dev/null
    grep -F 'proxy_read_timeout 3600s;' "$TMP_DIR/model-api-location" >/dev/null
  done
  sed -n "\|location = ${prefix}/anthropic/v1/models {|,\|^    }|p" "$NGINX_CONF" > "$TMP_DIR/model-api-location"
  grep -F "proxy_pass $upstream/anthropic/v1/models;" "$TMP_DIR/model-api-location" >/dev/null
}

mkdir -p "$DIST_SOURCE/assets"
cat > "$DIST_SOURCE/index.html" <<'HTML'
<!doctype html>
<html>
  <head>
    <base href="/" data-runtime-base />
    <script src="./runtime-config.js"></script>
    <script type="module" src="./assets/index.js"></script>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
HTML
printf 'console.log("asset")\n' > "$DIST_SOURCE/assets/index.js"

DIST_SOURCE="$DIST_SOURCE" \
HTML_ROOT="$HTML_ROOT" \
NGINX_CONF="$NGINX_CONF" \
VITE_BASE_URL="/transit-hub" \
VITE_API_BASE_URL="/gateway" \
TRANSIT_HUB_UPSTREAM="http://transit-hub:8080" \
sh "$ROOT_DIR/scripts/prepare-nginx.sh"

test -f "$HTML_ROOT/transit-hub/index.html"
test -f "$HTML_ROOT/transit-hub/runtime-config.js"
test -f "$HTML_ROOT/transit-hub/assets/index.js"

grep -F '<base href="/transit-hub/" data-runtime-base />' "$HTML_ROOT/transit-hub/index.html" >/dev/null
grep -F 'window.__TRANSIT_HUB_CONFIG__' "$HTML_ROOT/transit-hub/runtime-config.js" >/dev/null
grep -F 'baseUrl: "/transit-hub"' "$HTML_ROOT/transit-hub/runtime-config.js" >/dev/null
grep -F 'apiBaseUrl: "/gateway"' "$HTML_ROOT/transit-hub/runtime-config.js" >/dev/null
grep -F 'location /gateway/bailian/' "$NGINX_CONF" >/dev/null
grep -F 'location /gateway/minimax/' "$NGINX_CONF" >/dev/null
grep -F 'proxy_pass http://transit-hub:8080/bailian/;' "$NGINX_CONF" >/dev/null
sed -n '\|location /gateway/bailian/ {|,/^    }/p' "$NGINX_CONF" > "$NGINX_CONF.asr-location"
grep -F 'proxy_set_header Upgrade $http_upgrade;' "$NGINX_CONF.asr-location" >/dev/null
grep -F 'proxy_set_header Connection $connection_upgrade;' "$NGINX_CONF.asr-location" >/dev/null
grep -F 'proxy_pass http://transit-hub:8080/minimax/;' "$NGINX_CONF" >/dev/null
grep -F 'location /gateway/admin/' "$NGINX_CONF" >/dev/null
grep -F 'try_files $uri $uri/ /transit-hub/index.html;' "$NGINX_CONF" >/dev/null
grep -F 'proxy_pass http://transit-hub:8080/admin/;' "$NGINX_CONF" >/dev/null
check_model_api_locations /gateway http://transit-hub:8080

rm -rf "$HTML_ROOT" "$NGINX_CONF"

DIST_SOURCE="$DIST_SOURCE" \
HTML_ROOT="$HTML_ROOT" \
NGINX_CONF="$NGINX_CONF" \
VITE_BASE_URL="/transit-hub" \
NGINX_BASE_URL="/" \
TRANSIT_HUB_UPSTREAM="http://transit-hub-server:80" \
sh "$ROOT_DIR/scripts/prepare-nginx.sh"

test -f "$HTML_ROOT/index.html"
test -f "$HTML_ROOT/runtime-config.js"
test -f "$HTML_ROOT/assets/index.js"
test ! -e "$HTML_ROOT/transit-hub"

grep -F '<base href="/transit-hub/" data-runtime-base />' "$HTML_ROOT/index.html" >/dev/null
grep -F 'baseUrl: "/transit-hub"' "$HTML_ROOT/runtime-config.js" >/dev/null
grep -F 'apiBaseUrl: "/transit-hub"' "$HTML_ROOT/runtime-config.js" >/dev/null
grep -F 'location /bailian/' "$NGINX_CONF" >/dev/null
grep -F 'location /minimax/' "$NGINX_CONF" >/dev/null
grep -F 'location /admin/' "$NGINX_CONF" >/dev/null
grep -F 'location = /mcp' "$NGINX_CONF" >/dev/null
grep -F 'proxy_buffering off;' "$NGINX_CONF" >/dev/null
grep -F 'proxy_pass http://transit-hub-server:80/admin/;' "$NGINX_CONF" >/dev/null
check_model_api_locations '' http://transit-hub-server:80
grep -F 'try_files $uri $uri/ /index.html;' "$NGINX_CONF" >/dev/null

rm -rf "$HTML_ROOT" "$NGINX_CONF"

if DIST_SOURCE="$DIST_SOURCE" \
  HTML_ROOT="$HTML_ROOT" \
  NGINX_CONF="$NGINX_CONF" \
  sh "$ROOT_DIR/scripts/prepare-nginx.sh" 2>"$TMP_DIR/missing-upstream.err"; then
  echo "prepare-nginx.sh should fail when TRANSIT_HUB_UPSTREAM is unset" >&2
  exit 1
fi

grep -F 'TRANSIT_HUB_UPSTREAM is required' "$TMP_DIR/missing-upstream.err" >/dev/null

rm -rf "$HTML_ROOT" "$NGINX_CONF"

DIST_SOURCE="$DIST_SOURCE" \
HTML_ROOT="$HTML_ROOT" \
NGINX_CONF="$NGINX_CONF" \
TRANSIT_HUB_UPSTREAM="http://transit-hub:8080" \
sh "$ROOT_DIR/scripts/prepare-nginx.sh"

test -f "$HTML_ROOT/index.html"
test -f "$HTML_ROOT/runtime-config.js"
grep -F '<base href="/" data-runtime-base />' "$HTML_ROOT/index.html" >/dev/null
grep -F 'baseUrl: "/"' "$HTML_ROOT/runtime-config.js" >/dev/null
grep -F 'apiBaseUrl: "/"' "$HTML_ROOT/runtime-config.js" >/dev/null
grep -F 'location / {' "$NGINX_CONF" >/dev/null
grep -F 'location /bailian/' "$NGINX_CONF" >/dev/null
grep -F 'location /minimax/' "$NGINX_CONF" >/dev/null
grep -F 'location /admin/' "$NGINX_CONF" >/dev/null
grep -F 'location = /mcp' "$NGINX_CONF" >/dev/null
grep -F 'proxy_buffering off;' "$NGINX_CONF" >/dev/null
check_model_api_locations '' http://transit-hub:8080

printf 'prepare-nginx runtime base path test passed\n'
