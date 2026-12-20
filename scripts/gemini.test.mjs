// Serve the production build and all API responses in memory. No gateway is contacted.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const origin = "https://console.invalid";
const dist = fileURLToPath(new URL("../dist", import.meta.url));
const target = { provider: "mixed", public_model: "team", upstream_model: "models/up", protocol: "gemini", pool: "main", account: "test" };
const model = {
  ...target, enabled: true, type: "chat", display_name: "Team", owned_by: "demo", created_at: "2026-01-01T00:00:00Z",
  provider_base_url: "https://provider.invalid", default_pool: "main", configured_pool: "main", effective_pool: "main",
  gateway_path: "/v1beta/models/team:streamGenerateContent", endpoint_key: "gemini_stream_generate_content",
  upstream_path: "/relay/up:streamGenerateContent", endpoint_templates: {
    gemini_generate_content: "/custom/{model}:generateContent",
    gemini_stream_generate_content: "/relay/{model}:streamGenerateContent",
  },
};
const provider = {
  name: target.provider, protocol: "openai", base_url: model.provider_base_url, default_pool: "main",
  models: [{ public: "chat", upstream: "chat", pool: "main" }, { public: "team", upstream: "models/up", protocol: "gemini", pool: "main" }],
  pools: [{ name: "main", accounts: [{ name: "test", enabled: true, weight: 1, circuit: { state: "closed" } }] }],
};
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (existsSync(chrome) ? chrome : undefined);
const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const errors = [], posts = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (url.origin !== origin) return route.abort();
    if (path.startsWith("/assets/")) return route.fulfill({ path: dist + path });
    if (path === "/runtime-config.js") return route.fulfill({ contentType: "text/javascript", body: 'window.__TRANSIT_HUB_CONFIG__={apiBaseUrl:"/gateway"};' });
    if (req.isNavigationRequest()) return route.fulfill({ path: dist + "/index.html" });
    if (req.method() === "POST") posts.push({ path, body: req.postDataJSON() });
    switch (path) {
      case "/gateway/admin/auth/me":
        return route.fulfill({ json: { role: "super_admin", user: { id: "test", username: "test", role: "super_admin", status: "active" } } });
      case "/gateway/admin/models/detail":
        return route.fulfill({ json: model });
      case "/gateway/admin/providers":
        return route.fulfill({ json: { providers: [provider] } });
      case "/gateway/admin/providers/test":
        return route.fulfill({ json: { ...target, status_code: 200, latency_ms: 2, ok: true } });
      case "/gateway/admin/playground/chat":
        return route.fulfill({ contentType: "text/event-stream", body: "event: meta\ndata: " + JSON.stringify(target) +
          '\n\nevent: delta\ndata: {"content":"Gemini reply"}\n\nevent: done\ndata: {"status_code":200,"latency_ms":2}\n\n' });
      default:
        return route.fulfill({ json: { items: [] } });
    }
  });

  await page.goto(origin + "/models/gemini/team");
  await page.locator(".code-panel").first().waitFor();
  const [sse, json, yaml] = await page.locator(".code-panel pre").allTextContents();
  assert.ok(sse.startsWith("curl -sS -N '" + origin + "/gateway/v1beta/models/team:streamGenerateContent?alt=sse'"));
  assert.ok(json.startsWith("curl -sS '" + origin + "/gateway/v1beta/models/team:generateContent'"));
  for (const example of [sse, json]) {
    assert.ok(example.includes("x-goog-api-key: $CLIENT_API_KEY"));
    assert.ok(example.includes('"contents"') && !example.includes('"model"'));
  }
  for (const [key, path] of Object.entries(model.endpoint_templates)) assert.ok(yaml.includes(key + ': "' + path + '"'));

  await page.goto(origin + "/providers");
  await page.locator("tr").filter({ hasText: "team" }).getByRole("button").click();
  await page.locator(".connectivity-toast.good").waitFor();
  assert.deepEqual(posts[0], { path: "/gateway/admin/providers/test", body: { provider: "mixed", public_model: "team" } });

  await page.goto(origin + "/playground");
  await page.locator(".playground-panel select").nth(1).selectOption({ label: "team · Gemini" });
  const input = page.locator(".playground-composer textarea");
  await input.fill("hello");
  await input.press("Enter");
  await page.getByText("Gemini reply", { exact: true }).waitFor();
  assert.equal(posts.length, 2);
  assert.equal(posts[1].path, "/gateway/admin/playground/chat");
  assert.equal(posts[1].body.provider, "mixed");
  assert.equal(posts[1].body.public_model, "team");
  assert.deepEqual(posts[1].body.messages, [{ role: "user", content: "hello" }]);
  assert.deepEqual(errors, []);
  console.log("Gemini model examples, mixed-provider test and Playground passed.");
} finally {
  await browser.close();
}
