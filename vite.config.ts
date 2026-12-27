import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

function normalizeBaseUrl(value: string | undefined): string {
  const raw = (value ?? "/").trim();
  if (!raw || raw === "/") return "/";

  const path = /^https?:\/\//i.test(raw) ? new URL(raw).pathname : raw;
  const withLeadingSlash = path.startsWith("/") ? path : `/${path}`;
  const withoutTrailingSlash = withLeadingSlash.replace(/\/+$/, "");

  return withoutTrailingSlash || "/";
}

function normalizeApiBaseUrl(value: string | undefined, fallbackBaseUrl: string): string {
  const raw = value?.trim();
  if (!raw) return fallbackBaseUrl === "/" ? "" : fallbackBaseUrl;
  if (/^https?:\/\//i.test(raw)) return "";

  const baseUrl = normalizeBaseUrl(raw);
  return baseUrl === "/" ? "" : baseUrl;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const baseUrl = normalizeBaseUrl(env.VITE_BASE_URL);
  const apiBaseUrl = normalizeApiBaseUrl(env.VITE_API_BASE_URL, baseUrl);
  const stripApiBaseUrl = apiBaseUrl ? new RegExp(`^${escapeRegExp(apiBaseUrl)}`) : null;
  const webTarget = env.VITE_WEB_TOOLS_PROXY_TARGET?.trim();
  const devProxyTarget = env.VITE_DEV_PROXY_TARGET?.trim() || "http://localhost:8080";
  const proxyPath = (path: string) => {
    // Nginx and the gateway match /mcp exactly, allowing only a query string.
    const boundary = path === "/mcp" ? "(?:\\?|$)" : "(?:/|\\?|$)";
    return `^${escapeRegExp(`${apiBaseUrl}${path}`)}${boundary}`;
  };
  const rewriteProxyPath = (path: string) => (stripApiBaseUrl ? path.replace(stripApiBaseUrl, "") : path);

  return {
    base: "./",
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        [`^${escapeRegExp(apiBaseUrl)}/(?:v1/tools/web-(?:search|fetch)|admin/web-tools/[^/?]+)(?:\\?|$)`]: {
          target: webTarget || "http://127.0.0.1:8081",
          changeOrigin: true, rewrite: rewriteProxyPath, proxyTimeout: 45000,
          bypass(req, res) {
            if (webTarget) return;
            if (!res) return false;
            res.writeHead(503, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ code: "web_tools_disabled", error: "Web Tools disabled", retryable: false }));
            return req.url || "/";
          },
        },
        [proxyPath("/admin")]: {
          target: devProxyTarget,
          changeOrigin: true,
          rewrite: rewriteProxyPath,
        },
        [proxyPath("/api")]: {
          target: devProxyTarget,
          changeOrigin: true,
          rewrite: rewriteProxyPath,
        },
        ...Object.fromEntries(["/bailian", "/minimax", "/mcp"].map(path => [proxyPath(path), {
          target: devProxyTarget, changeOrigin: true, ws: path === "/bailian", rewrite: rewriteProxyPath, timeout: 600000, proxyTimeout: 600000,
        }])),
        ...Object.fromEntries(["/v1", "/v1beta", "/v2", "/anthropic/v1/models"].map(path => [proxyPath(path), {
          target: devProxyTarget, changeOrigin: true, rewrite: rewriteProxyPath,
        }])),
      },
    },
  };
});
