import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { NAV } from '../../src/ui/nav';

/** Every page and every tab against the WCAG 2.2 AA rules that a program can check. A person still has to judge the rest. */
const PAGES = NAV.flatMap((g) => g.pages as readonly string[]);
async function check(page: Page, at: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).disableRules(['label-content-name-mismatch']).analyze(); // drawings: the name says in words what the short marks inside show
  expect.soft(r.violations.flatMap((v) => v.nodes.map((n) => `${at} ${v.id}: ${n.target.join(' ')} ${(n.any[0]?.message ?? '').slice(0, 160)}`)), at).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${at} scrolls sideways`).toBeLessThanOrEqual(1);
}
const KINDS = [{ name: 'light', theme: 'light', big: false, w: 1440 }, { name: 'dark on a phone', theme: 'dark', big: false, w: 390 }, { name: 'large dark text', theme: 'dark', big: true, w: 1280 }, { name: 'large text on a phone', theme: 'light', big: true, w: 390 }];
for (const k of KINDS) for (let part = 0; part < 4; part++) test(`access rules, ${k.name}, part ${part + 1}`, async ({ page }) => {
  test.setTimeout(150_000); await page.setViewportSize({ width: k.w, height: 900 }); await page.addInitScript(([theme, big]) => localStorage.setItem('meridian-prefs', JSON.stringify({ state: { theme, big, level: 'engineer' }, version: 0 })), [k.theme, k.big] as const);
  for (const id of PAGES.filter((_, i) => i % 4 === part)) {
    await page.goto(id === 'overview' ? '/' : '/' + id); await page.locator('main h1, main h2').first().waitFor(); await page.waitForTimeout(500); await check(page, id); if (id === 'port3d') continue;
    const tabs = page.locator('main [data-tabs] button'); for (let i = 1; i < (await tabs.count()); i++) { await tabs.nth(i).click(); await page.waitForTimeout(350); await check(page, `${id}/${await tabs.nth(i).textContent()}`); }
  }
});
