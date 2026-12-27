#!/bin/sh
set -eu

DIST_SOURCE="${DIST_SOURCE:-/tmp/dist}"
HTML_ROOT="${HTML_ROOT:-/usr/share/nginx/html}"
NGINX_CONF="${NGINX_CONF:-/etc/nginx/conf.d/default.conf}"

json_escape() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'
}

normalize_path_prefix() {
  raw="$(printf '%s' "${1:-/}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"
  [ -n "$raw" ] || raw="/"

  case "$raw" in
    http://*|https://*)
      raw="$(printf '%s' "$raw" | sed -E 's#^https?://[^/]*(/.*)?$#\1#')"
      [ -n "$raw" ] || raw="/"
      ;;
  esac

  case "$raw" in
    /*) ;;
    *) raw="/$raw" ;;
  esac

  while [ "$raw" != "/" ] && [ "${raw%/}" != "$raw" ]; do
    raw="${raw%/}"
  done

  printf '%s\n' "$raw"
}

resolve_api_prefix() {
  raw="$(printf '%s' "${VITE_API_BASE_URL:-}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"
  if [ -z "$raw" ]; then
    printf '%s\n' "$APP_PUBLIC_BASE_PATH"
    return
  fi

  case "$raw" in
    http://*|https://*)
      printf '%s\n' "$APP_PUBLIC_BASE_PATH"
      ;;
    *)
      normalize_path_prefix "$raw"
      ;;
  esac
}

resolve_internal_api_prefix() {
  nginx_api_base="$(printf '%s' "${NGINX_API_BASE_URL:-}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"
  if [ -n "$nginx_api_base" ]; then
    normalize_path_prefix "$nginx_api_base"
    return
  fi

  nginx_base="$(printf '%s' "${NGINX_BASE_URL:-}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"
  if [ -n "$nginx_base" ]; then
    printf '%s\n' "$APP_INTERNAL_BASE_PATH"
    return
  fi

  resolve_api_prefix
}

normalize_upstream() {
  raw="$(printf '%s' "${1:-}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"
  if [ -z "$raw" ]; then
    echo "TRANSIT_HUB_UPSTREAM is required, for example http://transit-hub-server:80" >&2
    exit 1
  fi

  while [ "$raw" != "/" ] && [ "${raw%/}" != "$raw" ]; do
    raw="${raw%/}"
  done

  if [ -z "$raw" ]; then
    echo "TRANSIT_HUB_UPSTREAM is required, for example http://transit-hub-server:80" >&2
    exit 1
  fi

  printf '%s\n' "$raw"
}

write_proxy_headers() {
  cat <<'EOF'
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
EOF
}

write_upgrade_headers() {
  cat <<'EOF'
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
EOF
}

# Use a variable for the optional origin. Nginx must still start when its
# container is absent, and discover the new IP after a plugin upgrade.
write_web_tools_locations() {
  prefix="$1"
  cat <<'EOF'
    location @web_tools_down {
        default_type application/json;
        access_log off;
        return 503 '{"code":"web_tools_unavailable","error":"Web Tools unavailable","retryable":false}';
    }
    location @web_tools_busy {
        default_type application/json;
        access_log off;
        return 429 '{"code":"web_concurrency_limited","error":"Web Tools busy","retryable":true}';
    }
    location @web_tools_large {
        default_type application/json;
        access_log off;
        return 413 '{"code":"request_too_large","error":"Request too large","retryable":false}';
    }
EOF
  for action in v1/tools/web-search v1/tools/web-fetch admin/web-tools/catalog admin/web-tools/settings admin/web-tools/account admin/web-tools/reload admin/web-tools/traces admin/web-tools/ledger admin/web-tools/daily admin/web-tools/costs admin/web-tools/audit; do
    cat <<EOF
    location = ${prefix}/${action} {
        default_type application/json;
        access_log off;
EOF
    if [ "$WEB_TOOLS_ENABLED" = false ] || { [ "${WEB_TOOLS_ADMIN_ONLY:-false}" = true ] && [ "${action%%/*}" = v1 ]; }; then
      echo "        return 503 '{\"code\":\"web_tools_disabled\",\"error\":\"Web Tools disabled\",\"retryable\":false}';"
    else
      cat <<EOF
        resolver $WEB_DNS valid=5s ipv6=off;
        resolver_timeout 2s;
        set \$web_origin "$WEB_ORIGIN";
        proxy_pass \$web_origin/${action}\$is_args\$args;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$proxy_host;
        proxy_ssl_server_name on;
        proxy_ssl_verify on;
        proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;
        proxy_next_upstream off;
        proxy_intercept_errors off;
        error_page 502 504 = @web_tools_down;
        error_page 429 = @web_tools_busy;
        error_page 413 = @web_tools_large;
        client_max_body_size 128k;
        proxy_connect_timeout 3s;
        proxy_read_timeout 45s;
        proxy_buffering off;
        limit_conn web_connections 64;
        limit_conn_status 429;
EOF
      case "$action" in
        v1/*) echo '        proxy_set_header Cookie "";' ;;
        admin/*) echo '        proxy_set_header Authorization "";'
                 echo '        proxy_set_header X-API-Key "";' ;;
      esac
    fi
    echo '    }'
  done
}

write_admin_locations() {
  prefix="$1"
  cat <<EOF
    location ${prefix}/admin/ {
        proxy_pass ${TRANSIT_HUB_UPSTREAM}/admin/;
EOF
  write_proxy_headers
  write_upgrade_headers
  cat <<EOF
    }

    location = ${prefix}/admin {
        proxy_pass ${TRANSIT_HUB_UPSTREAM}/admin;
EOF
  write_proxy_headers
  cat <<'EOF'
    }

EOF
}

write_api_locations() {
  prefix="$1"
  cat <<EOF
    location ${prefix}/api/ {
        proxy_pass ${TRANSIT_HUB_UPSTREAM}/api/;
EOF
  write_proxy_headers
  cat <<'EOF'
    }

EOF
}

write_model_api_locations() {
  prefix="$1"
  for path in v1/ v1beta/ v2/ anthropic/v1/models anthropic/v1/models/; do
    case "$path" in
      */) location="${prefix}/${path}" ;;
      *)  location="= ${prefix}/${path}" ;;
    esac
    cat <<EOF
    location ${location} {
        proxy_pass ${TRANSIT_HUB_UPSTREAM}/${path};
EOF
    write_proxy_headers
    write_upgrade_headers
    cat <<'EOF'
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

EOF
  done
}

write_provider_locations() {
  prefix="$1"
  for provider in bailian minimax; do
    cat <<EOF
    location ${prefix}/${provider}/ {
        proxy_pass ${TRANSIT_HUB_UPSTREAM}/${provider}/;
EOF
    write_proxy_headers
    if [ "$provider" = bailian ]; then
      write_upgrade_headers
    fi
    cat <<'EOF'
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

EOF
  done
}

write_mcp_locations() {
  prefix="$1"
  cat <<EOF
    location = ${prefix}/mcp {
        proxy_pass ${TRANSIT_HUB_UPSTREAM}/mcp;
EOF
  write_proxy_headers
  cat <<'EOF'
        proxy_buffering off;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }
EOF
}

write_app_locations() {
  if [ "$APP_INTERNAL_BASE_PATH" = "/" ]; then
    cat <<'EOF'
    location / {
        try_files $uri $uri/ /index.html;
    }
EOF
    return
  fi

  cat <<EOF
    location = ${APP_INTERNAL_BASE_PATH} {
        try_files ${APP_INTERNAL_BASE_PATH}/index.html =404;
    }

    location ${APP_INTERNAL_BASE_PATH}/ {
        try_files \$uri \$uri/ ${APP_INTERNAL_BASE_PATH}/index.html;
    }
EOF
}

write_runtime_config() {
  runtime_api_base="${VITE_API_BASE_URL:-}"
  if [ -z "$(printf '%s' "$runtime_api_base" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')" ]; then
    runtime_api_base="$APP_PUBLIC_BASE_PATH"
  fi

  cat > "$INSTALL_PATH/runtime-config.js" <<EOF
window.__TRANSIT_HUB_CONFIG__ = {
  baseUrl: "$(json_escape "$APP_PUBLIC_BASE_PATH")",
  webTools: $WEB_TOOLS_ENABLED,
  apiBaseUrl: "$(json_escape "$runtime_api_base")"
};
EOF
}

rewrite_index_base() {
  index_file="$INSTALL_PATH/index.html"
  [ -f "$index_file" ] || return 0

  base_href="$APP_PUBLIC_BASE_PATH/"
  [ "$APP_PUBLIC_BASE_PATH" = "/" ] && base_href="/"

  tmp_file="$index_file.tmp"
  sed "s#<base href=\"[^\"]*\" data-runtime-base />#<base href=\"$base_href\" data-runtime-base />#" "$index_file" > "$tmp_file"
  mv "$tmp_file" "$index_file"
}

APP_PUBLIC_BASE_PATH="$(normalize_path_prefix "${VITE_BASE_URL:-/}")"
APP_INTERNAL_BASE_PATH="$(normalize_path_prefix "${NGINX_BASE_URL:-$APP_PUBLIC_BASE_PATH}")"
TRANSIT_HUB_UPSTREAM="$(normalize_upstream "${TRANSIT_HUB_UPSTREAM:-}")"
WEB_ORIGIN="${TRANSIT_HUB_WEB_TOOLS_UPSTREAM:-}"
WEB_TOOLS_ENABLED=false
if [ -n "$WEB_ORIGIN" ]; then
  WEB_ORIGIN="${WEB_ORIGIN%/}"
  WEB_DNS="${WEB_TOOLS_RESOLVER:-$(awk '/^nameserver [0-9.]+$/ {print $2; exit}' /etc/resolv.conf)}"
  WEB_DNS="${WEB_DNS:-127.0.0.11}"
  if printf '%s\n' "$WEB_ORIGIN" | grep -Eq '^https?://[A-Za-z0-9._-]+(:[0-9]{1,5})?$' &&
     printf '%s\n' "$WEB_DNS" | awk -F '[.:]' 'NF!=4 && NF!=5 {exit 1} {for(i=1;i<=NF;i++) if ($i !~ /^[0-9]+$/ || $i>(i==5?65535:255) || (i==5 && !$i)) exit 1}' &&
     [ "$(printf '%s' "$WEB_ORIGIN$WEB_DNS" | wc -l)" -eq 0 ]; then
    WEB_TOOLS_ENABLED=true
  else
    echo 'Invalid Web Tools upstream or resolver. Web Tools disabled.' >&2
  fi
fi
API_PREFIX="$(resolve_internal_api_prefix)"
if [ "$API_PREFIX" = "/" ]; then
  API_LOCATION_PREFIX=""
else
  API_LOCATION_PREFIX="$API_PREFIX"
fi

rm -rf "${HTML_ROOT:?}"/*
if [ "$APP_INTERNAL_BASE_PATH" = "/" ]; then
  INSTALL_PATH="$HTML_ROOT"
else
  INSTALL_PATH="$HTML_ROOT$APP_INTERNAL_BASE_PATH"
fi

mkdir -p "$INSTALL_PATH" "$(dirname "$NGINX_CONF")"
cp -a "$DIST_SOURCE"/. "$INSTALL_PATH"/
rewrite_index_base
write_runtime_config

{
  cat <<'EOF'
limit_conn_zone $server_name zone=web_connections:1m;
map $http_upgrade $connection_upgrade {
    default upgrade;
    "" close;
}

server {
    listen 80;
    server_name _;
    client_max_body_size 100m;

    root /usr/share/nginx/html;
    index index.html;

EOF
  write_web_tools_locations "$API_LOCATION_PREFIX"
  write_admin_locations "$API_LOCATION_PREFIX"
  write_api_locations "$API_LOCATION_PREFIX"
  write_model_api_locations "$API_LOCATION_PREFIX"
  write_provider_locations "$API_LOCATION_PREFIX"
  write_mcp_locations "$API_LOCATION_PREFIX"
  write_app_locations
  cat <<'EOF'
}
EOF
} > "$NGINX_CONF"
