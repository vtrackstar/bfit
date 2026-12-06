import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const url=pathToFileURL(resolve('coaching/index.html')).href;
const cases=[
 ['strength','10 / 10 / 10','11 of 12','92%','45 lb','30 of 30','consider 50 lb',4],
 ['difficulty','10 / 8 / 6','11 of 12','92%','45 lb','24 of 30','keep 45 lb',4],
 ['schedule','Not recorded','10 of 12','83%','40 lb','not recorded','Saturday',3],
 ['fatigue','10 / 9 / 8','11 of 12','92%','45 lb','27 of 30','Hold progression',4]
];
test('four coaching scenarios, shared views, chart and reset',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url);
 const root=page.locator('#coaching-dashboard');await root.locator('summary').click();
 const selector=root.locator('#training-scenario');
 for(const [key,reps,attendance,pct,load,total,next,points] of cases){
  await root.locator('[data-training-view=workout]').click();await selector.selectOption(key);
  await expect(root.locator('[data-training-reps]')).toHaveText(reps);
  await root.locator('[data-training-view=progress]').click();
  await expect(selector).toHaveValue(key);
  await expect(root.locator('[data-training-attendance]')).toContainText(attendance);
  await expect(root.locator('[data-training-attendance]')).toContainText(pct);
  await expect(root.locator('[data-training-latest]')).toHaveText(load);
  await expect(root.locator('[data-training-total]')).toContainText(total);
  await expect(root.locator('circle[data-week]')).toHaveCount(points);
  await expect(root.locator('circle[data-week="4"]')).toHaveCount(key==='schedule'?0:1);
  await expect(root.locator('circle[data-week="5"]')).toHaveCount(0);
  await root.locator('[data-training-view=review]').click();
  await expect(root.locator('[data-training-next]')).toContainText(next);
  await expect(root.locator('[data-training-reply]')).not.toBeEmpty();
  await expect(root.locator('#training-output a[href="#nutrition-example"]')).toHaveCount(key==='fatigue'?1:0);
 }
 await root.locator('#training-reset').click();await expect(selector).toHaveValue('strength');await expect(root.locator('[data-training-view=workout]')).toHaveAttribute('aria-pressed','true');
 await page.reload();await expect(selector).toHaveValue('strength');expect(errors).toEqual([]);
});
test('nutrition arithmetic, independent modes and reset',async({page})=>{
 await page.goto(url+'#nutrition-example');await expect(page.locator('#nutrition-example')).toHaveAttribute('open','');
 await expect(page.locator('#demoOutput')).toContainText('705.9 calories');
 await expect(page.locator('#demoOutput')).toContainText('Logged so far');
 await page.locator('[data-demo-row="0"][data-field=qty]').fill('80');
 await expect(page.locator('#demoOutput')).toContainText('818.4 calories');
 await page.locator('[data-demo-row="0"][data-field=qty]').fill('-1');
 await expect(page.locator('#demoError')).toContainText('0 to 2,000');
 await expect(page.locator('#demoOutput')).toContainText('818.4 calories');
 await page.locator('[data-demo-mode=plan]').click();await expect(page.locator('#demoOutput')).toContainText('2,441.8 calories');
 await page.locator('[data-demo-mode=log]').click();await expect(page.locator('#demoOutput')).toContainText('818.4 calories');
 await page.locator('#demoAdd').click();await expect(page.locator('[data-demo-remove]')).toHaveCount(5);
 await page.locator('[data-demo-remove="4"]').click();await expect(page.locator('[data-demo-remove]')).toHaveCount(4);
 await page.locator('#demoReset').click();await expect(page.locator('#demoOutput')).toContainText('705.9 calories');
 await expect(page.locator('#demoCharts svg')).toHaveCount(4);
});
test('pricing, roles, anchors, keyboard and viewport',async({page})=>{
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:900});await page.goto('about:blank');await page.goto(url);
  await expect(page.locator('header')).toContainText('Premium $199 every 30 days · Elite $499 every 30 days');
  await page.locator('header a[href="#coaching-options"]').click();
  await expect(page.locator('#coaching-options')).toHaveAttribute('open','');
  await expect(page.locator('[data-billing-option]')).toHaveCount(2);
  await expect(page.locator('[data-billing-option="coaching_premium_30d"]')).toContainText('$199.00');
  await expect(page.locator('[data-billing-option="coaching_elite_30d"]')).toContainText('$499.00');
  await expect(page.locator('[data-billing-option$="_3m"], [data-billing-option$="_6m"]')).toHaveCount(0);
  await expect(page.locator('.coaching-table')).toContainText('Up to two short exercise clips');
  await expect(page.locator('.coaching-table')).toContainText('Up to four short clips');
  await expect(page.locator('a.coaching-cta[href="https://docs.google.com/forms/d/e/1FAIpQLSee5GS6iR-x2fJWDPmnKjL1-Aip5hxS4qSaDjH13gv9VcvV0g/viewform"]')).toHaveCount(2);
  await expect(page.locator('#nutrition-qualifications h3')).toHaveCount(2);
  await page.locator('#coaching-dashboard summary').click();
  await page.locator('#training-scenario').focus();await page.keyboard.press('ArrowDown');await expect(page.locator('#training-scenario')).toHaveValue('difficulty');
  await page.locator('[data-training-view=progress]').click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 }
});
