// Run after npm run build. Every browser request is intercepted and answered locally.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
    (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : undefined),
});
try {
  const page = await browser.newPage({ locale: "en-US" });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const dist = new URL("../dist/", import.meta.url);
  const index = await readFile(new URL("index.html", dist), "utf8");
  const examples = {
    "": null,
    "/alpha": { name: "Example <A>", has_logo: true },
    "/beta": { name: "Example B", has_logo: true },
    "/neutral": {},
  };
  let base, api, config;
  const queries = [];
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (url.origin !== "https://example.test") return route.abort();
    if (path === api + "/api/product") {
      return config ? route.fulfill({ json: config }) : route.fulfill({ status: 404 });
    }
    if (path === api + "/api/product/logo") {
      if (base !== "/alpha") return route.fulfill({ status: 404 });
      return route.fulfill({ contentType: "image/png", body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64") });
    }
    if (path.startsWith(api + "/admin/")) {
      const endpoint = path.slice(api.length);
      if (endpoint === "/admin/traffic/analytics") queries.push(url.searchParams.get("timezone_offset"));
      const data = {
        "/admin/auth/me": { user: { username: "operator" }, role: "super_admin" },
        "/admin/traffic/options": { keys: [], models: [], providers: [] },
        "/admin/providers": { providers: [] },
        "/admin/employee-auth": { enabled: true, allowed_models: ["sample"], rate_limits: [], request_quota: 0, token_quota: 0, quota_microcredits: "0" },
        "/admin/employee-keys": { items: [], total: 0 },
        "/admin/upstream-prices": { items: [{
          id: "p1", provider: "demo", upstream_model: "sample", currency: "EUR",
          pricing_kind: "plan", effective_from: "2026-01-01T00:00:00Z", billing: {},
        }] },
      };
      return route.fulfill({ json: data[endpoint] ?? { items: [] } });
    }
    if (path === base + "/runtime-config.js") {
      return route.fulfill({ contentType: "text/javascript", body:
        "window.__TRANSIT_HUB_CONFIG__=" + JSON.stringify({ baseUrl: base || "/", apiBaseUrl: api || "/" }) });
    }
    if (path.startsWith(base + "/assets/")) {
      return route.fulfill({ contentType: path.endsWith(".js") ? "text/javascript" : "text/css",
        body: await readFile(new URL(path.slice(base.length + 1), dist)) });
    }
    if (route.request().isNavigationRequest()) {
      return route.fulfill({ contentType: "text/html", body: index.replace('href="/" data-runtime-base', 'href="' + base + '/" data-runtime-base') });
    }
    return route.fulfill({ status: 404 });
  });
  const go = path => page.goto("https://example.test" + base + path);
  for ([base, config] of Object.entries(examples)) {
    api = base === "/alpha" ? "/gateway" : base;
    await go("/login");
    assert.equal(await page.locator("h1").innerText(), config?.name || "Sign in");
    assert.equal(await page.title(), config?.name || "Admin Console");
    if (base === "/alpha") {
      await page.waitForFunction(() => document.querySelector(".login-logo")?.naturalWidth > 0);
    } else {
      await page.locator(".login-logo").waitFor({ state: "detached" });
    }
    if (!base) await page.evaluate(() => {
      localStorage.setItem("transit-hub.theme", "light");
      localStorage.setItem("transit-hub.locale", "en-US");
    });
    await go("/traffic");
    await page.locator(".traffic-results-toolbar").waitFor();
    assert.equal(await page.locator(".brand strong").innerText(), config?.name || "Admin Console");
    assert.equal(await page.locator("html").getAttribute("lang"), "en-US");
    assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
    assert.equal(queries.at(-1), "480");
    if (base === "/alpha") {
      await go("/traffic?timezone=UTC");
      await page.locator(".traffic-results-toolbar").waitFor();
      assert.equal(queries.at(-1), "0");
    }
    if (!base) {
      await go("/employee-keys");
      await page.getByRole("link", { name: "JWT auth", exact: true }).waitFor();
      assert.equal(await page.locator(".topbar-page").innerText(), "Authenticated users");
      await page.getByRole("button", { name: "Select users" }).waitFor();
      await page.getByRole("button", { name: "JWT user defaults" }).click();
      await page.getByText("Defaults apply to new users and to fields that inherit the default policy.").waitFor();
    }
    await go("/upstream-pricing");
    const currency = page.locator('input[list="currency-options"]');
    await page.getByRole("button", { name: "Change price" }).click();
    assert.equal(await currency.inputValue(), "EUR");
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Add upstream price" }).click();
    assert.equal(await currency.inputValue(), "");
    assert.deepEqual(await currency.evaluate(input => Array.from(input.list.options, option => option.value)), ["EUR"]);
    assert.equal(await currency.evaluate(input => input.validity.valueMissing), true);
    await currency.fill("cad");
    assert.equal(await currency.inputValue(), "CAD");
  }
  assert.deepEqual(errors, []);
  console.log("Product defaults, original preferences, optional logos, separate API prefix, reporting and purchasing passed.");
} finally {
  await browser.close();
}
