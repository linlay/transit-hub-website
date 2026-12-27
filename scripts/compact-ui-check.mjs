import assert from 'node:assert/strict';
import path from 'node:path';

async function checkMobileChartAxes(page, expectedCharts, description) {
  const gridLine = '.recharts-cartesian-grid-horizontal line:first-child';
  await page.waitForFunction(({ gridLine, expectedCharts }) =>
    document.querySelectorAll(`.chart ${gridLine}`).length === expectedCharts, { gridLine, expectedCharts });
  const charts = await page.locator('.chart').evaluateAll((elements, gridLine) => elements.map(chart => {
    const box = chart.getBoundingClientRect();
    const plot = chart.querySelector(gridLine).getBoundingClientRect();
    const ticks = [...chart.querySelectorAll('.recharts-cartesian-axis-tick-value')];
    return {
      left: plot.left - box.left,
      right: box.right - plot.right,
      clipped: ticks.filter(tick => {
        const label = tick.getBoundingClientRect();
        return label.left < box.left - 1 || label.right > box.right + 1;
      }).map(tick => tick.textContent),
    };
  }), gridLine);
  for (const { left, right, clipped } of charts) {
    assert.ok(left <= 51 && right <= 51, `${description}: chart gutters are ${left}px and ${right}px`);
    assert.deepEqual(clipped, [], `${description}: axis labels fit within the chart`);
  }
}

export async function checkCompactUI(page, address, output, locale, msg) {
  await page.setViewportSize({width:1280,height:900});
  await page.goto(address+'/audit-logs');
  const source=page.getByRole('combobox',{name:msg('Source'),exact:true});
  await source.click();
  await page.getByRole('listbox').waitFor({state:'visible'});
  await page.getByRole('listbox').getByRole('option',{name:'MCP',exact:true}).click();
  assert.equal(await source.inputValue(),'mcp','pointer select commits original value');
  await source.focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('Home');await page.keyboard.press('Enter');
  assert.equal(await source.inputValue(),'','keyboard Home/Enter selects first option');
  await source.click();await page.keyboard.press('Tab');assert.equal(await page.getByRole('listbox').count(),0);
  await source.focus();await page.keyboard.press('Tab');
  const focus=await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle);
  assert.equal(focus,'solid','Tab focus visible');
  await page.goto(address+'/upstream-pricing');
  await page.getByRole('button',{name:msg('Add upstream price'),exact:true}).click();
  const dialog=page.locator('dialog.dialog');
  await dialog.locator('select').first().click();
  assert.ok(await page.getByRole('listbox').evaluate(e=>e.matches(':popover-open')),'select top layer in dialog');
  await page.keyboard.press('Escape');assert.equal(await dialog.count(),1,'first Escape only dismisses select');
  await dialog.locator('.date-trigger').click();
  assert.ok(await page.locator('.calendar-popover').evaluate(e=>e.matches(':popover-open')),'calendar top layer in dialog');
  await page.locator('.calendar-today').click();
  assert.match(await dialog.locator('.date-control input').inputValue(),/^2026-11-16T00:00$/,'local datetime preserved');
  const input=dialog.locator('.date-control input');
  await input.fill('invalid');await input.blur();await page.waitForFunction(()=>document.querySelector('.date-control input')?.getAttribute('aria-invalid')==='true');assert.equal(await input.evaluate(e=>e.checkValidity()),false,'invalid date rejected');
  await page.keyboard.press('Escape');
  const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  assert.equal(await page.evaluate(()=>matchMedia('(pointer:coarse)').matches),true);
  await page.goto(address+'/users');
  assert.ok(await page.locator('main input').first().evaluate(e=>e.getBoundingClientRect().height>=44),'coarse input target');
  assert.ok(await page.locator('.topbar .primary').evaluate(e=>e.getBoundingClientRect().height>=44),'coarse button target');
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp.detach();
  await page.evaluate(()=>localStorage.setItem('transit-hub.theme','light'));
  for (const width of [320, 390, 760, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    console.log(`Compact matrix ${locale} ${width}`);
    if (width <= 760) {
      await page.goto(address + '/');
      await checkMobileChartAxes(page, 2, `${locale} ${width}px dashboard`);
    }
    for (const theme of ['light', 'dark']) {
      await page.evaluate(theme => { localStorage.setItem('transit-hub.theme', theme); document.documentElement.dataset.theme = theme; }, theme);
      for (const route of ['/employee-keys', '/traffic', '/users', '/directory', '/pricing', '/ledger', '/audit-logs', '/request-trace', '/mcp-access']) {
        await page.goto(address + route);
        await page.locator('main section.page').first().waitFor();
        await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
        assert.equal(await page.evaluate(() => document.body.scrollWidth > innerWidth + 2), false, `${width} ${theme} ${route} overflow`);
        assert.ok(await page.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight + 1), `${width} ${route} document scroll`);
        if (width === 1024 && theme === 'light' && route === '/employee-keys') {
          const wrapped = await page.locator('#main-navigation .nav-group-label, #main-navigation a span').evaluateAll(labels => labels.filter(label => {
            const text = document.createRange();
            text.selectNodeContents(label);
            return text.getClientRects().length > 1;
          }).map(label => label.textContent));
          assert.deepEqual(wrapped, [], `${locale} desktop navigation labels fit on one line`);
          await page.locator('.sidebar').screenshot({path:path.join(output, `${locale}-sidebar.png`)});
        }
        if (route === '/traffic' && width <= 760) await checkMobileChartAxes(page, 4, `${locale} ${width}px ${theme} traffic`);
        if(route==='/request-trace'){
          const details=page.getByRole('button',{name:msg('View details'),exact:true}).first();
          await details.waitFor();
          const pagination=page.locator('.request-trace-page .employee-keys-pagination');
          assert.equal(await pagination.locator('.muted-cell').evaluate(e=>getComputedStyle(e).fontSize),'12px');
          if(width===320)assert.ok(await pagination.getByRole('button').evaluateAll(buttons=>buttons.every(b=>b.offsetWidth>=44 && b.offsetHeight>=44)),'touch pagination targets');
          const widths=await page.locator('.trace-summary-table thead th').evaluateAll(cells=>cells.map(cell=>cell.getBoundingClientRect().width));
          const [time,member,prompt,protocol,model,calls,failed,actions]=widths;
          assert.deepEqual([time,protocol,model,calls,failed,actions].map(Math.round),[112,88,128,80,80,64],`fixed trace columns at ${width}px`);
          assert.ok(Math.abs(prompt-2*member)<=1,`prompt gets twice the member width at ${width}px`);
          assert.ok(await details.evaluate(button=>{
            const rect=button.getBoundingClientRect();
            return button.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
          }),`trace details visible without scrolling at ${width}px`);
          if(width===320 && theme==='light'){
            const promptCell=page.locator('.trace-summary-table tbody tr').first().locator('td').nth(2);
            assert.ok(await promptCell.evaluate(cell=>cell.textContent===cell.title && cell.scrollWidth>cell.clientWidth && getComputedStyle(cell).textOverflow==='ellipsis'),'narrow column clips the rendered preview at its edge');
            const keyCell=page.getByRole('cell',{name:'key_service_demo_long_id',exact:true});
            assert.ok(await keyCell.evaluate(cell=>cell.textContent===cell.title && cell.scrollWidth>cell.clientWidth && getComputedStyle(cell).textOverflow==='ellipsis'),'narrow member column clips the identifier at its edge');
            await details.click();
            const calls=page.getByRole('dialog',{name:msg('Call details'),exact:true});
            await calls.getByRole('button',{name:'thr_demo_retry',exact:true}).waitFor();
            assert.ok(await calls.evaluate(e=>e.getBoundingClientRect().right<=innerWidth && e.scrollWidth<=e.clientWidth+1),'calls table scrolls inside the dialog');
            await page.keyboard.press('Escape');await calls.waitFor({state:'detached'});
          }
        }
        if(theme==='dark'&&((width===1280&&route==='/traffic')||(width===320&&route==='/employee-keys')))await page.screenshot({path:path.join(output,`${locale}-compact-${width}-dark-${route.slice(1)}.png`)});
        if (route === '/audit-logs') {
          if(width<=760)await page.locator('.mobile-filter-trigger').click();
          assert.equal(await page.locator('.date-control input').first().evaluate(e => e.getBoundingClientRect().height), width <= 760 ? 44 : 32);
          const calendar = page.locator('.date-trigger').first();
          await calendar.click();
          const popup = page.locator('.calendar-popover');
          await popup.waitFor({state:'visible'});
          assert.ok(await popup.evaluate(e => { const r=e.getBoundingClientRect(); return e.matches(':popover-open') && r.left>=0 && r.right<=innerWidth && r.bottom<=innerHeight; }), 'calendar top-layer bounds');
          await page.screenshot({ path: path.join(output, `${locale}-compact-${width}-${theme}.png`) });
          await page.keyboard.press('ArrowRight');
          await page.keyboard.press('Escape');
          await popup.waitFor({state:'detached'});
          if(width<=760){await page.keyboard.press('Escape');await page.locator('dialog.dialog').waitFor({state:'detached'});}
        }
      }
    }
  }
  console.log(`Compact UI passed: ${locale}, 90 theme/viewport/route checks, themed select/calendar, modal top layer, keyboard and date validation.`);
}
