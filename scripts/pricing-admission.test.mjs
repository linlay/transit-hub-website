// Only the local production build and synthetic API responses are used.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { financePrices } from "./finance-fixtures.mjs";

const origin = "https://pricing.invalid";
const dist = fileURLToPath(new URL("../dist", import.meta.url));
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (existsSync(chrome) ? chrome : undefined);
const browser = await chromium.launch({ executablePath });
try {
  for (const locale of ["zh-CN", "en-US"]) {
    const zh = locale === "zh-CN";
    const page = await browser.newPage({ viewport: { width: zh ? 375 : 1280, height: 850 } });
    page.setDefaultTimeout(5000);
    await page.addInitScript(lang => localStorage.setItem("transit-hub.locale", lang), locale);
    const writes = [];
    await page.route("**/*", route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      const path = url.pathname;
      if (path.startsWith("/assets/")) return route.fulfill({ path: dist + path });
      if (req.isNavigationRequest()) return route.fulfill({ path: dist + "/index.html" });
      if (path === "/runtime-config.js") return route.fulfill({ contentType:"text/javascript", body:"" });
      if (path === "/admin/auth/me") return route.fulfill({ json: {role:"super_admin", user:{id:"demo",username:"demo",role:"super_admin",status:"active"}} });
      if (req.method() !== "GET") writes.push({ method:req.method(), path, body:req.postDataJSON() });
      return route.fulfill({ json: {items:path === "/admin/model-prices" ? financePrices : []} });
    });
    await page.goto(origin + "/pricing");
    await page.getByText(zh ? /网关会拒绝新请求/ : /New requests are blocked/).waitFor();
    await page.getByRole("button", {name:zh ? "添加价格" : "Add price", exact:true}).click();
    const dialog = page.getByRole("dialog");
    const protocol = dialog.getByLabel(zh ? "协议" : "Protocol", {exact:true});
    for (const [id, expected] of [["minimax_video_v2","tokens"],["minimax_tts","characters"],["dashscope_asr","audio_seconds"]]) {
      await protocol.selectOption(id);
      assert.equal(await dialog.locator("select").nth(1).inputValue(), expected);
    }
    await protocol.selectOption("gemini");
    await dialog.getByLabel(zh ? "公开模型" : "Public model", {exact:true}).fill("test-chat");
    assert.equal(writes.length, 0);
    await dialog.getByRole("button", {name:zh ? "保存为免费" : "Save as free"}).click();
    await dialog.waitFor({state:"detached"});
    assert.equal(writes.length, 1);
    assert.equal(writes[0].path, "/admin/model-prices");
    assert.equal(writes[0].body.protocol, "gemini");
    assert.equal(writes[0].body.billing.mode, "free");
    await page.locator("tbody tr").filter({hasText:"demo-model"}).getByRole("button", {name:zh ? "删除" : "Delete", exact:true}).click();
    await page.getByText(zh ? /网关将拒绝该模型的新请求/ : /New requests for this model will be blocked/).waitFor();
    await page.keyboard.press("Escape");
    assert.equal(writes.length, 1);
    await page.close();
    console.log(locale, "pricing admission passed");
  }
} finally {
  await browser.close();
}
