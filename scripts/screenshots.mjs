/**
 * Visual QA: renders the customer journey and dashboard with the locally
 * installed Chrome (playwright-core, no browser download) and saves PNGs.
 *
 *   BASE_URL=http://localhost:3100 node scripts/screenshots.mjs [scenario...]
 *
 * Uses DATA_SOURCE=mock demo links only — never point this at production.
 */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const OUT = path.resolve(process.env.OUT_DIR ?? "screenshots");
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
mkdirSync(OUT, { recursive: true });

const sizes = {
  m320: { width: 320, height: 640 },
  m360: { width: 360, height: 740 },
  m390: { width: 390, height: 844 },
  m430: { width: 430, height: 932 },
  tab: { width: 820, height: 1180 },
  desk: { width: 1440, height: 900 },
};

const only = process.argv.slice(2);
const want = (name) => !only.length || only.some((o) => name.includes(o));

async function shot(page, name, full = true) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: full });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  console.log(`${overflow ? "OVERFLOW " : ""}${file}`);
}

async function tapScore(page, n) {
  await page.getByRole("radio", { name: new RegExp(`^${n} (out of|/)`) }).first().click();
  await page.waitForTimeout(700);
}
async function tapOption(page, label) {
  await page.getByRole("radio", { name: label }).first().click();
  await page.waitForTimeout(700);
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
try {
  for (const [sizeName, viewport] of Object.entries(sizes)) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: sizeName.startsWith("m") ? 2 : 1, reducedMotion: "reduce" });
    // returning visitor: skip intro for deterministic screenshots
    await ctx.addCookies([{ name: "mk_seen", value: "1", url: BASE }]);
    const page = await ctx.newPage();

    if (want(`welcome-${sizeName}`)) {
      await page.goto(`${BASE}/?t=demo-welcome`);
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.waitForLoadState("networkidle");
      await shot(page, `01-welcome-${sizeName}`);
    }

    if (want(`promoter-${sizeName}`)) {
      await page.goto(`${BASE}/?t=demo-welcome`);
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await tapScore(page, 10);
      await shot(page, `02-promoter-loved-${sizeName}`);
      await tapOption(page, "Designs & collection");
      await shot(page, `03-promoter-occasion-${sizeName}`);
      await tapOption(page, "Wedding in family");
      await shot(page, `04-promoter-timing-${sizeName}`);
      await tapOption(page, "1–3 months");
      await tapOption(page, "Instagram");
      await page.getByRole("textbox").fill("Beautiful bridal collection and very patient staff.");
      await page.getByRole("checkbox").check();
      await shot(page, `05-promoter-remarks-${sizeName}`);
    }

    if (want(`detractor-${sizeName}`)) {
      await page.goto(`${BASE}/`);
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await tapScore(page, 3);
      await shot(page, `06-detractor-issue-${sizeName}`);
      await tapOption(page, "Long waiting time");
      await shot(page, `07-detractor-courtesy-${sizeName}`);
      await tapOption(page, "Fair");
      await tapOption(page, "Yes, please call me");
      await page.getByRole("button", { name: "Submit feedback" }).click();
      await page.waitForTimeout(1200);
      await shot(page, `08-detractor-done-${sizeName}`);
    }
    await ctx.close();
  }

  // Languages (mobile) — NPS + a long-option question
  for (const lang of ["hi", "gu", "mr"]) {
    if (!want(`lang-${lang}`)) continue;
    const ctx = await browser.newContext({ viewport: sizes.m360, deviceScaleFactor: 2, reducedMotion: "reduce" });
    await ctx.addCookies([{ name: "mk_seen", value: "1", url: BASE }, { name: "mk_lang", value: lang, url: BASE }]);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/?t=demo-welcome`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await shot(page, `20-lang-${lang}-nps`);
    await page.getByRole("radio").nth(5).click();
    await page.waitForTimeout(700);
    await shot(page, `21-lang-${lang}-issue`);
    await page.getByRole("radio").nth(1).click();
    await page.waitForTimeout(700);
    await shot(page, `22-lang-${lang}-courtesy`);
    await ctx.close();
  }

  // Promoter completion + states (desktop & mobile)
  for (const [sizeName, viewport] of [["m375", { width: 375, height: 812 }], ["desk", sizes.desk]]) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, reducedMotion: "reduce" });
    await ctx.addCookies([{ name: "mk_seen", value: "1", url: BASE }]);
    const page = await ctx.newPage();
    if (want(`complete-${sizeName}`)) {
      await page.goto(`${BASE}/`);
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await tapScore(page, 9);
      await tapOption(page, "Trust & purity");
      await tapOption(page, "Nothing planned");
      await tapOption(page, "Friends / family");
      await page.getByRole("button", { name: "Submit feedback" }).click();
      await page.waitForTimeout(1500);
      await shot(page, `09-promoter-done-${sizeName}`);
    }
    if (want(`states-${sizeName}`)) {
      await page.goto(`${BASE}/?t=demo-complete`);
      await shot(page, `10-already-${sizeName}`);
      await page.goto(`${BASE}/?t=not-a-real-token`);
      await shot(page, `11-invalid-${sizeName}`);
      await page.goto(`${BASE}/?t=demo-expired`);
      await shot(page, `12-expired-${sizeName}`);
    }
    await ctx.close();
  }

  if (want("intro")) {
    const ctx = await browser.newContext({ viewport: sizes.m390, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/?t=demo-welcome`);
    await page.waitForTimeout(350);
    await shot(page, `00-intro-mid-m390`, false);
    await page.waitForTimeout(1200);
    await shot(page, `00-intro-end-m390`, false);
    await ctx.close();
  }

  if (want("manage")) {
    for (const [sizeName, viewport] of [["desk", sizes.desk], ["m390", sizes.m390]]) {
      const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(`${BASE}/manage/login`);
      await shot(page, `30-manage-login-${sizeName}`);
      const dev = page.getByRole("button", { name: /development sign-in/i });
      if (await dev.count()) {
        await dev.click();
        await page.waitForURL(/\/manage(\?|$)/);
        await page.waitForLoadState("networkidle");
        await shot(page, `31-manage-overview-${sizeName}`);
        for (const sub of ["callbacks", "occasions", "testimonials", "explorer"]) {
          await page.goto(`${BASE}/manage/${sub}`);
          await page.waitForLoadState("networkidle");
          await shot(page, `32-manage-${sub}-${sizeName}`);
        }
      }
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
