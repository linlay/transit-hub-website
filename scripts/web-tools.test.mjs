// Exercise the optional UI using built assets and synthetic management APIs.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
    (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined),
});
try {
  for (const enabled of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
    page.setDefaultTimeout(6000);
    const errors = [],
      writes = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem("transit-hub.locale", "en-US"));
    await page.route("**/*", async (route) => {
      const req = route.request(),
        path = new URL(req.url()).pathname;
      const respond = (json) => route.fulfill({ json });
      if (path === "/runtime-config.js")
        return route.fulfill({
          contentType: "application/javascript",
          body: `window.__TRANSIT_HUB_CONFIG__={webTools:${enabled}};`,
        });
      if (path.startsWith("/assets/"))
        return route.fulfill({
          body: await readFile("dist" + path),
          contentType: path.endsWith(".css") ? "text/css" : "application/javascript",
        });
      if (path === "/admin/auth/me")
        return respond({
          user: { id: "admin", username: "reviewer" },
          role: "platform_admin",
          capabilities: { channels: true },
        });
      if (path === "/admin/web-tools/catalog")
        return respond({
          items: ["web-search", "web-fetch"].map((public_model) => ({
            service: {
              public_model,
              protocol: public_model.replace("-", "_"),
              billing: { mode: "free", microcredits_per_request: "0" },
            },
            settings: { revision: 2, disabled: false, pin: "", disabled_providers: null },
            routes: [
              {
                provider: "deepseek",
                pool: "web",
                adapter: "deepseek_web",
                upstream: public_model.slice(4),
                data_region: "cn",
                currency: "CNY",
                micros_per_request: "5000",
                accounts: [{ name: "main" }],
              },
            ],
          })),
          grants: [],
          accounts: [],
        });
      if (path === "/admin/web-tools/settings") {
        writes.push(req.postDataJSON());
        return respond({ ok: true });
      }
      if (path === "/admin/web-tools/traces")
        return respond([
          {
            document: {
              request_id: "thr_0123456789ABCDEFGHIJKLMNOP",
              at: "2026-12-01T00:00:00Z",
              model: "web-search",
              status: 200,
              charged_microcredits: "12345",
              attempts: [
                {
                  provider: "deepseek",
                  account: "main",
                  pool: "web",
                  upstream_cost_micros: "5000",
                  currency: "CNY",
                  duration_ms: 24,
                },
              ],
            },
          },
        ]);
      if (path.startsWith("/admin/") || path.startsWith("/api/")) return respond({ items: [] });
      return route.fulfill({ body: await readFile("dist/index.html"), contentType: "text/html" });
    });
    await page.goto(enabled ? "https://hub.example/web-tools" : "https://hub.example/playground");
    await page.locator("main section.page").first().waitFor();
    assert.equal(await page.locator('a[href="/web-tools"]').count(), Number(enabled));
    if (enabled) {
      await page.getByText("POST /v1/tools/web-search", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Configure", exact: true }).first().click();
      await page.getByLabel("Billing mode", { exact: true }).selectOption("requests");
      await page.getByLabel("Credits per request", { exact: true }).fill("0.012345");
      await page.getByLabel("Change reason").fill("synthetic price test");
      await page.getByRole("button", { name: "Apply changes" }).click();
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      assert.equal(writes[0].settings.billing.microcredits_per_request, "12345");
      assert.equal(writes[0].settings.revision, 2);
      await page.setViewportSize({ width: 360, height: 780 });
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth + 1));
      await page.getByLabel("Web tools", { exact: true }).selectOption("Unified Credits");
      const upload = page.getByLabel("Open Credits statement");
      const statement = {
        charged_microcredits: "9007199254746010",
        format: "transit-hub-credits-v1",
        from: "2026-12-20",
        items: [
          {
            adjustment_microcredits: "-15",
            backfill_microcredits: "81",
            charged_microcredits: "9007199254746010",
            gap_microcredits: "17",
            model_microcredits: "9007199254740993",
            owner_id: "独立测试组",
            owner_type: "virtual_org",
            web_billable_requests: "1",
            web_microcredits: "5000",
          },
        ],
        timezone: "Asia/Shanghai",
        to_exclusive: "2026-12-21",
      };
      const payload = {
        ...statement,
        statement_id: createHash("sha256").update(JSON.stringify(statement)).digest("hex"),
      };
      const loadStatement = async (data) =>
        upload.setInputFiles({
          name: "credits.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(data)),
        });
      await loadStatement(payload);
      await page.getByText("9007199254.74601 Credits", { exact: true }).waitFor();
      await page.getByRole("cell", { name: /独立测试组/ }).waitFor();
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth + 1));
      await loadStatement({ ...payload, charged_microcredits: "0" });
      await page.getByRole("alert").filter({ hasText: "Invalid statement" }).waitFor();
      assert.equal(await page.getByRole("cell", { name: /独立测试组/ }).count(), 0);
      assert.equal(writes.length, 1);
      await page.getByLabel("Web tools", { exact: true }).selectOption("Recent requests");
      await page.getByText("thr_0123456789ABCDEFGHIJKLMNOP", { exact: true }).click();
      await page
        .getByRole("dialog")
        .getByText(/0.005 CNY/)
        .waitFor();
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
console.log("Web Tools optional navigation, pricing, mobile layout and trace passed.");
