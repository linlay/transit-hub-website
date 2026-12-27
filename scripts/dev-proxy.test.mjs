import assert from "node:assert/strict";
import path from "node:path";
import http from "node:http";
import {createHash} from "node:crypto";
import {once} from "node:events";
import { createServer, loadConfigFromFile } from "vite";

const supplier = http.createServer(async (req, res) => {
  if (req.url.startsWith("/v1beta/")) {
    let body = "";
    for await (const chunk of req) body += chunk;
    res.end(JSON.stringify({ method: req.method, path: req.url, key: req.headers["x-goog-api-key"], body }));
    return;
  }
  res.end(req.url);
});
supplier.on("upgrade", (req, socket) => {
  assert.equal(req.url, "/bailian/api-ws/v1/inference");
  const accept = createHash("sha1")
    .update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
    .digest("base64");
  socket.end([
    "HTTP/1.1 101 Switching Protocols", "Upgrade: websocket", "Connection: Upgrade",
    "Sec-WebSocket-Accept: " + accept, "", "",
  ].join("\r\n"));
});
supplier.listen(0, "127.0.0.1");
await once(supplier, "listening");
const target = `http://127.0.0.1:${supplier.address().port}`;

const names = ["VITE_BASE_URL", "VITE_API_BASE_URL", "VITE_DEV_PROXY_TARGET","VITE_WEB_TOOLS_PROXY_TARGET"];
const original = Object.fromEntries(names.map(name => [name, process.env[name]]));
try {
  for (const prefix of ["", "/transit-hub"]) {
    process.env.VITE_BASE_URL = prefix || "/";
    process.env.VITE_API_BASE_URL = prefix;
    process.env.VITE_DEV_PROXY_TARGET = target;
    process.env.VITE_WEB_TOOLS_PROXY_TARGET = "http://127.0.0.1:8181";
    const loaded = await loadConfigFromFile({ command: "serve", mode: "development" }, path.resolve("vite.config.ts"));
    const proxy = loaded.config.server.proxy;
    const match = pathname => Object.entries(proxy).find(([key]) => key.startsWith("^") ? new RegExp(key).test(pathname) : pathname.startsWith(key));
    for (const endpoint of [
      "/admin/auth/me", "/api/product", "/api/product/logo", "/api/me", "/v1/models", "/bailian/v1/test", "/minimax/v1/test",
      "/v2/video_generation", "/v2/query/video_generation/test",
    ]) {
      const matched = match(prefix + endpoint);
      assert.ok(matched, `missing proxy: ${prefix}${endpoint}`);
      assert.equal(matched[1].target, target);
      assert.equal(matched[1].rewrite(prefix + endpoint), endpoint);
    }
    for (const endpoint of ["/v1/tools/web-search", "/v1/tools/web-fetch", "/admin/web-tools/traces?request_id=thr_1"]) {
      assert.equal(match(prefix + endpoint)[1].target, process.env.VITE_WEB_TOOLS_PROXY_TARGET);
      assert.equal(match(prefix + endpoint)[1].rewrite(prefix + endpoint), endpoint);
    }
    assert.equal(match(prefix + "/v1/tools/web-search-extra")[1].target, target);
    assert.equal(match(prefix + "/web-tools"), undefined);
    const asr = prefix + "/bailian/api-ws/v1/inference";
    assert.equal(match(asr)?.[1].ws, true);
    assert.equal(match(asr)?.[1].rewrite(asr), "/bailian/api-ws/v1/inference");
    const vite = await createServer({
      configFile: path.resolve("vite.config.ts"),
      optimizeDeps: { noDiscovery: true, include: [] },
      server: {host: "127.0.0.1", port: 0, hmr: false},
    });
    try {
      await vite.listen();
      for (const path of ["/v1beta/models/team:generateContent", "/v1beta/models/team:streamGenerateContent?alt=sse"]) {
        const body = '{ "contents": [], "future": 9007199254740993 }';
        const response = await fetch(`http://127.0.0.1:${vite.httpServer.address().port}${prefix}${path}`, {
          method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": "mock" }, body,
        });
        assert.deepEqual(await response.json(), { method: "POST", path, key: "mock", body });
      }
      for (const endpoint of [
        "/mcp", "/mcp?session=demo", "/anthropic/v1/models", "/anthropic/v1/models?limit=20", "/anthropic/v1/models/demo",
      ]) {
        const response = await fetch(`http://127.0.0.1:${vite.httpServer.address().port}${prefix}${endpoint}`);
        assert.equal(response.status, 200);
        assert.equal(await response.text(), endpoint, `wrong upstream path: ${prefix}${endpoint}`);
      }
      await new Promise((resolve, reject) => {
        const req = http.request({
          host: "127.0.0.1", port: vite.httpServer.address().port, path: asr,
          headers: {Upgrade: "websocket", Connection: "Upgrade", "Sec-WebSocket-Version": "13",
            "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ=="},
        });
        req.once("upgrade", (res, socket) => {
          socket.destroy();
          res.statusCode === 101 ? resolve() : reject(new Error(`unexpected upgrade status ${res.statusCode}`));
        });
        req.once("response", res => {res.resume(); reject(new Error(`expected upgrade, got ${res.statusCode}`));});
        req.once("error", reject);
        req.setTimeout(4000, () => req.destroy(new Error("ASR upgrade timed out")));
        req.end();
      });
    } finally {
      await vite.close();
    }
    for (const pathname of [
      "/mcp/", "/mcp/extra", "/mcp/extra?session=demo", "/mcp-access",
      "/api-keys", "/organizations", "/routing", "/anthropic/v1/models-extra", "/v1beta-extra",
    ]) {
      assert.equal(match(prefix + pathname), undefined, `unexpected proxy: ${prefix}${pathname}`);
    }
  }
  process.env.VITE_WEB_TOOLS_PROXY_TARGET = "";
  process.env.VITE_BASE_URL = "/";
  process.env.VITE_API_BASE_URL = "/";
  const disabled = await createServer({
    configFile: path.resolve("vite.config.ts"),
    optimizeDeps: { noDiscovery: true, include: [] },
    server: {host: "127.0.0.1", port: 0, hmr: false},
  });
  try {
    await disabled.listen();
    const response = await fetch(`http://127.0.0.1:${disabled.httpServer.address().port}/v1/tools/web-search`, {method: "POST"});
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, "web_tools_disabled");
  } finally {
    await disabled.close();
  }
  console.log("Vite proxy path boundaries, subpaths and configurable target passed.");
} finally {
  supplier.close();
  for (const name of names) {
    if (original[name] === undefined) delete process.env[name];
    else process.env[name] = original[name];
  }
}
