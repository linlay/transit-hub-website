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
    const prices = [...financePrices];
    const models = [
      ["openai","chat","chat"], ["openai","picture","image-generation"],
      ["minimax_video_v2","MiniMax-H3","video"], ["minimax_video_v2","MiniMax-H3-Lite","video"],
    ].map(([protocol, public_model, type]) => ({
      protocol, public_model, type, display_name:public_model, upstream_model:public_model, provider:"local", enabled:true,
    }));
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
      if (path === "/admin/models") return route.fulfill({json:{items:models}});
      if (req.method() === "POST" || req.method() === "PATCH") {
        const body = req.postDataJSON();
        const id = "price-" + body.public_model;
        const updated = { ...body, id, updated_at:"2026-01-01T00:00:00Z" };
        if (req.method() === "POST") prices.push(updated);
        else prices[prices.findIndex(row => row.id === id)] = updated;
        return route.fulfill({json:updated});
      }
      return route.fulfill({ json: {items:path === "/admin/model-prices" ? prices : []} });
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
    const add = page.getByRole("button", {name:zh ? "添加价格" : "Add price", exact:true});
    const publicModel = dialog.getByLabel(zh ? "公开模型" : "Public model", {exact:true});
    const mode = dialog.locator("select").nth(1);
    const input = dialog.getByLabel(zh ? "每百万输入 Token 价格 · Credits" : "Input price / 1M tokens · Credits", {exact:true});
    const output = dialog.getByLabel(zh ? "每百万输出 Token 价格 · Credits" : "Output price / 1M tokens · Credits", {exact:true});
    const save = dialog.getByRole("button", {name:zh ? "保存价格" : "Save price", exact:true});
    const row = name => page.locator("tbody tr").filter({has:page.getByRole("button", {name, exact:true})});
    const edit = name => row(name).getByRole("button", {name:zh ? "编辑价格" : "Edit price", exact:true}).click();
    const optionValues = select => select.locator("option").evaluateAll(items => items.map(item => item.value));

    await add.click();
    const ids = await optionValues(protocol);
    for (const [id, expected] of [
      ["openai",["tokens","image","free"]], ["anthropic",["tokens","image","free"]], ["gemini",["free"]],
      ["dashscope_asr",["audio_seconds","free"]], ["minimax_tts",["characters","free"]], ["dashscope_tts",["characters","free"]],
    ]) {
      await protocol.selectOption(id);
      assert.deepEqual(await optionValues(mode), expected);
    }
    await protocol.selectOption("openai");
    await publicModel.fill("chat");
    assert.deepEqual(await optionValues(mode), ["tokens","free"]);
    await publicModel.fill("picture");
    await mode.selectOption("image");
    await dialog.locator('input[type="number"]').first().fill("5.2");
    await protocol.selectOption("minimax_video_v2");
    assert.equal(await publicModel.inputValue(), "");
    assert.deepEqual(await optionValues(dialog.locator("datalist")), ["MiniMax-H3","MiniMax-H3-Lite"]);
    assert.deepEqual(await optionValues(mode), ["tokens","free"]);
    assert.equal(await mode.inputValue(), "tokens");
    assert.equal(await input.inputValue(), "");
    await publicModel.fill("MiniMax-H3");
    await mode.selectOption("free");
    await publicModel.fill("MiniMax-H3-Lite");
    assert.equal(await mode.inputValue(), "tokens");
    await mode.selectOption("free");
    await protocol.selectOption("minimax_tts");
    assert.equal(await mode.inputValue(), "characters");
    await dialog.locator('input[type="number"]').fill("9.9");
    await protocol.selectOption("minimax_video_v2");
    assert.equal(await mode.inputValue(), "tokens");
    assert.equal(await publicModel.inputValue(), "");
    await publicModel.fill("MiniMax-H3");
    await input.fill("0");
    await output.fill("0");
    await save.click();
    await dialog.getByRole("alert").waitFor();
    assert.equal(writes.length, 1, "zero prices must not create a free tariff");

    for (const [name, inRate, outRate, inWire, outWire] of [
      ["MiniMax-H3","1.123456","2.654321","1123456","2654321"],
      ["MiniMax-H3-Lite","0.012345","0.000001","12345","1"],
    ]) {
      if (name.endsWith("Lite")) {
        await add.click();
        await protocol.selectOption("minimax_video_v2");
        await publicModel.fill(name);
      }
      await input.fill(inRate);
      await output.fill(outRate);
      await save.click();
      await dialog.waitFor({state:"detached"});
      const {method, path, body} = writes.at(-1);
      assert.equal(method, "POST");
      assert.equal(path, "/admin/model-prices");
      assert.equal(body.protocol, "minimax_video_v2");
      assert.equal(body.public_model, name);
      assert.equal(body.unit, "CREDITS");
      assert.equal(body.input_microcredits_per_1m_tokens, inWire);
      assert.equal(body.output_microcredits_per_1m_tokens, outWire);
      assert.equal(body.billing.mode, "tokens");
      assert.ok(!body.billing.image_prices && !body.billing.microcredits_per_audio_second && !body.billing.microcredits_per_10k_characters);
      await row(name).getByText(inRate + " / " + outRate + " Credits", {exact:true}).waitFor();
      await edit(name);
      assert.equal(await protocol.isDisabled(), true);
      assert.equal(await publicModel.isEditable(), false);
      assert.equal(await publicModel.inputValue(), name);
      assert.equal(await input.inputValue(), inRate);
      assert.equal(await output.inputValue(), outRate);
      await output.fill("3.000009");
      await save.click();
      await dialog.waitFor({state:"detached"});
      assert.equal(writes.at(-1).method, "PATCH");
      assert.equal(writes.at(-1).path, "/admin/model-prices/price-" + name);
      assert.equal(writes.at(-1).body.input_microcredits_per_1m_tokens, inWire);
      assert.equal(writes.at(-1).body.output_microcredits_per_1m_tokens, "3000009");
      await row(name).getByText(inRate + " / 3.000009 Credits", {exact:true}).waitFor();
    }
    await edit("MiniMax-H3-Lite");
    await mode.selectOption("free");
    await dialog.getByRole("button", {name:zh ? "保存为免费" : "Save as free"}).click();
    await dialog.waitFor({state:"detached"});
    assert.deepEqual(writes.at(-1).body.billing, {mode:"free"});
    assert.equal(writes.at(-1).body.input_microcredits_per_1m_tokens, "0");
    assert.equal(writes.at(-1).body.output_microcredits_per_1m_tokens, "0");
    await row("MiniMax-H3").getByText("1.123456 / 3.000009 Credits", {exact:true}).waitFor();

    await page.goto(origin + "/models");
    if (zh) await page.locator(".mobile-filter-trigger").click();
    const filter = page.getByLabel(zh ? "按协议筛选" : "Filter by protocol", {exact:true});
    await filter.waitFor();
    assert.deepEqual(await optionValues(filter), ["", ...ids]);
    await filter.selectOption("minimax_video_v2");
    await page.locator(".model-row").first().waitFor({state:"attached"});
    assert.deepEqual(await page.locator(".model-name-cell small").allTextContents(), ["MiniMax-H3","MiniMax-H3-Lite"]);
    await page.close();
    console.log(locale, "pricing admission passed");
  }
} finally {
  await browser.close();
}
