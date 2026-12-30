const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { chromium } = require("playwright");
const { fixtures } = require("./fixtures.cjs");

const extension = path.resolve(process.env.REBO_EXTENSION || ".");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "rebo-regression-"));
const errors = [];
const routeFixture = fixtures();
const css = (name) => ".weibo-grid-reader__" + name;
const near = (actual, expected, tolerance = 2) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + " != " + expected);
let context, page, popup;
async function start() {
  context = await chromium.launchPersistentContext(profile, {
    channel: "chromium", headless: true, viewport: { width: 1920, height: 1080 },
    args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension]
  });
  context.setDefaultTimeout(6000);
  context.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  context.on("weberror", e => errors.push(e.error().message));
  await context.route(/^https?:/, async route => {
    if (route.request().method() !== "GET") errors.push("Blocked write " + route.request().method());
    return routeFixture(route);
  });
  page = context.pages()[0];
  await page.goto("https://weibo.com/");
  await page.locator("[data-card-open]").first().waitFor();
  const icon = await page.locator("[data-reader-icon]").getAttribute("src");
  popup = await context.newPage();
  await page.bringToFront();
  await popup.goto(new URL("/popup.html", icon).href);
  console.log("Chrome", context.browser().version(), await popup.locator("[data-status]").textContent());
  await popup.locator("[data-rebo-reading]").waitFor();
  assert.equal(await popup.locator("[data-reading]").count(), 16);
}
const card = id => page.locator('[data-weibo-grid-status-id="' + id + '"]');
const dialog = () => page.locator(css("detail-dialog"));
const reading = () => dialog().locator(css("detail-reading"));
const comments = () => dialog().locator(css("detail-comment-context") + ":visible " + css("comment-list") + " > " + css("comment"));
const waitCount = async (locator, n) => {
  await locator.nth(n - 1).waitFor({ state: "attached" });
  assert.equal(await locator.count(), n);
};
async function open(id) {
  await card(id).locator("[data-card-open]").click();
  await comments().first().waitFor();
  await dialog().evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)));
}
async function close(mask = false) {
  if (mask) await page.mouse.click(3, 3);
  else await page.keyboard.press("Escape");
  await dialog().waitFor({ state: "detached" });
  await page.waitForFunction(() => !history.state?.weiboGridReaderDetail);
}
const change = async (name, value) => {
  const input = popup.locator('[data-reading="' + name + '"]');
  if (typeof value === "boolean") {
    if (await input.isChecked() !== value) await input.locator("..").click();
  } else {
    await input.last().fill(String(value));
    await input.last().press("Tab");
  }
  await page.waitForFunction(([key, next]) => {
    const el = document.querySelector('[data-reading="' + key + '"]:not([type=range])');
    return (el.type === "checkbox" ? el.checked : el.valueAsNumber) === next;
  }, [name, value]);
};
async function measure(media, width = 73, height = 88, pct = 60) {
  const data = await dialog().evaluate(el => {
    const rect = el.getBoundingClientRect();
    const find = key => el.querySelector(".weibo-grid-reader__detail-" + key);
    const read = find("reading");
    const content = find("main");
    const side = find("side");
    const elements = [read, content, side, find("side-content"), find("text")];
    return {
      vw: innerWidth, vh: innerHeight, width: rect.width, height: rect.height,
      cx: rect.x + rect.width / 2, cy: rect.y + rect.height / 2,
      inside: el.clientHeight, readHeight: read.clientHeight, readWidth: read.clientWidth,
      media: find("stage")?.clientWidth || 0, insideWidth: el.clientWidth,
      overflow: elements.map(e => getComputedStyle(e).overflowY),
      gap: side.getBoundingClientRect().top - content.getBoundingClientRect().bottom,
      scrollable: read.scrollHeight > read.clientHeight,
      horizontal: read.scrollWidth - read.clientWidth
    };
  });
  near(data.width, data.vw * width / 100);
  near(data.height, data.vh * height / 100);
  near(data.cx, data.vw / 2);
  near(data.cy, data.vh / 2);
  near(data.readHeight, data.inside);
  near(data.media, media ? data.insideWidth * pct / 100 : 0);
  assert.deepEqual(data.overflow, ["auto", "visible", "visible", "visible", "visible"]);
  near(data.gap, 0);
  assert.ok(data.scrollable && data.horizontal <= 1);
  return [data.vw, data.vh, data.width, data.height, data.readHeight, data.media];
}
const screenshot = async (locator, name) => {
  if (process.env.REBO_SCREENSHOTS) {
    await locator.screenshot({ path: "img/" + name + ".png", animations: "disabled" });
  }
};

async function run() {
  await start();
  const top = () => reading().evaluate(el => el.scrollTop);
  const bottom = () => reading().evaluate(el => { el.scrollTop = el.scrollHeight; return el.scrollTop; });
  await screenshot(popup.locator(".panel"), "preferences");
  await open(6);
  for (const [width, height] of [[1920, 1080], [2560, 1440], [2560, 1600]]) {
    await page.setViewportSize({ width, height });
    console.log("geometry", await measure(true));
    if (width === 1920) await screenshot(dialog(), "reading");
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  for (const factor of [0.8, 1.25, 1.5, 1]) {
    const zoom = await popup.evaluate(async factor => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.setZoom(tab.id, factor);
      return chrome.tabs.getZoom(tab.id);
    }, factor);
    near(zoom, factor, 0.01);
    await page.waitForFunction(f => Math.abs(innerWidth * f - 1920) < 3, factor);
    console.log("zoom", zoom, await measure(true));
  }
  await page.setViewportSize({ width: 650, height: 850 });
  const narrowStage = await dialog().locator(css("detail-stage")).boundingBox();
  near((await reading().boundingBox()).y, narrowStage.y + narrowStage.height);
  await page.setViewportSize({ width: 1920, height: 1080 });
  const image = dialog().locator(css("detail-full-image"));
  const position = await image.boundingBox();
  await dialog().locator(css("comment-more-replies")).click();
  await waitCount(comments().first().locator(css("comment")), 6);
  await reading().hover();
  await page.mouse.wheel(0, 450);
  await page.waitForFunction(() => document.querySelector(".weibo-grid-reader__detail-reading").scrollTop > 300);
  assert.deepEqual(await image.boundingBox(), position);
  const beforeSwitch = await top();
  await dialog().locator(css("detail-thumbnail")).nth(1).click();
  assert.match(await image.getAttribute("src"), /portrait/);
  near(await top(), beforeSwitch);
  await image.click();
  const lightbox = page.locator(css("comment-image-preview-layer"));
  await lightbox.waitFor();
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.querySelector(".weibo-grid-reader__comment-image-preview-full").src.endsWith("evening"));
  await page.keyboard.press("+");
  await page.locator(css("comment-image-preview-layer--zoomed")).waitFor();
  await page.keyboard.press("Escape");
  await lightbox.waitFor({ state: "detached" });
  near(await top(), beforeSwitch);
  for (const n of [40, 60]) {
    const last = await bottom();
    await waitCount(comments(), n);
    near(await top(), last);
    assert.deepEqual(await image.boundingBox(), position);
  }
  await change("unified", false);
  assert.equal(await dialog().locator(css("detail-side-content")).evaluate(el => getComputedStyle(el).overflowY), "auto");
  await change("unified", true);
  await change("enlarge", false);
  assert.equal(await image.evaluate(el => getComputedStyle(el).objectFit), "scale-down");
  await change("enlarge", true);
  await close(true);
  console.log("gallery, zoom, 6 replies, 3 comment pages, stable scroll OK");
  for (const id of [1, 3, 4, 5, 8, 10]) {
    await open(id);
    const media = [3, 4, 5, 10].includes(id);
    await measure(media);
    if (media) {
      await page.waitForFunction(() => document.querySelector(".weibo-grid-reader__detail-full-image").naturalWidth > 0);
      const [fit, ratio] = await image.evaluate(el => [getComputedStyle(el).objectFit, el.naturalHeight / el.naturalWidth]);
      assert.equal(fit, "contain");
      assert.equal(ratio, id === 3 ? 0.75 : id === 5 ? 10 : 1.5);
    }
    if (id === 1) {
      await dialog().locator(css("detail-comment")).click();
      await dialog().locator(css("comment-emoji-trigger")).first().click();
      await page.locator(css("comment-emoji-panel") + ":visible").waitFor();
      await dialog().locator(css("comment-emoji-trigger")).first().click();
      await dialog().locator("textarea:visible").fill("仅本地草稿");
      await bottom();
      await waitCount(comments(), 40);
      assert.equal(await dialog().locator("textarea:visible").inputValue(), "仅本地草稿");
    }
    if (id === 8 || id === 10) {
      const tabs = dialog().getByRole("tab");
      await tabs.last().click();
      await waitCount(comments(), 20);
      await tabs.first().click();
      await waitCount(comments(), 20);
      const posts = await dialog().locator(css("detail-text")).allTextContents();
      assert.equal(posts.length, 2);
    }
    await close();
  }
  console.log("short, landscape, portrait, tall, text & photo repost OK");
  await open(2);
  await dialog().locator(css("paragraph")).first().waitFor();
  await measure(false);
  await close();
  for (const id of [2, 11]) {
    const toggle = card(id).locator(css("long-text-toggle"));
    const text = card(id).locator(css("text"));
    await toggle.click();
    await card(id).getByRole("button", { name: "收起", exact: true }).waitFor();
    if (id === 2) {
      assert.equal(await text.locator(css("paragraph")).count(), 3);
      assert.equal(await text.locator(css("break")).count(), 4);
      assert.equal(await text.locator("a").count(), 2);
      assert.equal(await text.locator("img").count(), 1);
      assert.ok((await text.boundingBox()).height > 500);
      await change("smart", true);
      assert.equal(await text.locator(css("smart-break")).count(), 0);
      await change("preserve", false);
      assert.equal(await text.locator(css("paragraph")).first().evaluate(e => getComputedStyle(e).display), "inline");
      await change("preserve", true);
    } else {
      assert.equal(await text.textContent(), "山\n海@云\n晴");
      assert.equal(await text.locator("a").count(), 1);
    }
    await toggle.click();
    assert.ok((await text.boundingBox()).height < 120);
  }
  await open(9);
  await dialog().locator(css("smart-break")).first().waitFor();
  await change("smart", false);
  await dialog().locator(css("smart-break")).first().waitFor({ state: "hidden" });
  await close();
  await open(12);
  assert.equal(await dialog().locator(css("detail-text")).textContent(), "甲\n乙\n\n丙");
  await close();
  console.log("long post, collapse, rich links, emoji, HTML, raw and optional breaks OK");
  await open(7);
  const video = dialog().locator("video");
  await video.evaluate(async el => { el.muted = true; el.volume = 0.4; await el.play(); });
  await bottom();
  await waitCount(comments(), 40);
  await page.waitForFunction(() => document.querySelector("#weibo-grid-reader-detail video").currentTime > 0.2);
  assert.equal(await video.evaluate(el => el.paused), false);
  await dialog().locator("select").selectOption("1");
  await page.waitForFunction(() => {
    const el = document.querySelector("#weibo-grid-reader-detail video");
    return el.currentSrc.endsWith("sd.webm") && !el.paused && el.volume === 0.4;
  });
  await video.evaluate(async el => { el.pause(); await el.requestFullscreen(); });
  assert.ok(await video.evaluate(el => el.paused && document.fullscreenElement === el));
  await page.evaluate(() => document.exitFullscreen());
  await close();
  console.log("video playback, quality, volume, fullscreen and comments OK");
  await page.evaluate(() => document.body.dataset.theme = "dark");
  await page.locator("html.weibo-grid-reader-theme-dark").waitFor();
  await open(6);
  await screenshot(dialog(), "reading-dark");
  const darkColor = await dialog().evaluate(el => getComputedStyle(el).backgroundColor);
  await page.evaluate(() => document.body.dataset.theme = "light");
  await page.locator("html.weibo-grid-reader-theme-dark").waitFor({ state: "detached" });
  assert.notEqual(await dialog().evaluate(el => getComputedStyle(el).backgroundColor), darkColor);
  for (const [key, value] of Object.entries({ width: 80, height: 90, media: 55, font: 21, line: 1.9, gap: 18 })) {
    await change(key, value);
  }
  await measure(true, 80, 90, 55);
  const font = await dialog().locator(css("detail-text")).evaluate(el => getComputedStyle(el).fontSize);
  assert.equal(font, "21px");
  await close();
  await context.close();
  await start();
  await open(6);
  await measure(true, 80, 90, 55);
  await popup.locator("[data-reading-reset]").click();
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--rebo-width") === "73vw");
  await measure(true);
  await close();
  console.log("themes, preferences, restart & reset OK");
  await page.locator("[data-reader-button]").click();
  const slider = page.locator("[data-reader-panel] input[type=range][data-reading=width]");
  await slider.press("ArrowRight");
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--rebo-width") === "74vw");
  await slider.press("ArrowLeft");
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--rebo-width") === "73vw");
  await page.locator("[data-reader-panel] [data-density-label='4']").click();
  await page.locator("#weibo-grid-reader-surface[data-columns='4']").waitFor();
  await page.locator("[data-reader-panel]").waitFor({ state: "hidden" });
  await open(6);
  await measure(true);
  await close();
  for (let i = 0; i < 20; i++) {
    await open(i % 2 ? 1 : 6);
    await close(i % 2 === 0);
    assert.equal(await page.locator("#weibo-grid-reader-detail").count(), 0);
  }
  assert.deepEqual(errors, []);
  console.log("4-column layout, 20 open/close cycles, zero console/page errors or writes OK");
}
run().catch(async error => {
  console.error(error, errors);
  if (page && !page.isClosed()) {
    console.log(await page.locator("body").innerText().then(s => s.slice(0, 100)));
    await page.screenshot({ path: "test-results/failure.png" });
  }
  process.exitCode = 1;
}).finally(async () => {
  await context?.close();
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
});
