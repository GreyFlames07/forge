import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
// @forge:test_case
// id: project_work_browser_journey
// name: Project Work Browser Journey
// description: Use the real local API and file store to save a ticket and recover its acceptance criteria after browser reload.
// verifies:
// - criterion: criterion:ticket_edit_integrity
//   description: Confirm browser edits survive a new page load without mocked persistence.
// @forge:end
// Real local dashboard API and file persistence; no intercepted requests or coding-provider simulation.
test('AC1 AC2 AC3 AC4 AC5 ticket persists through a browser reload and exposes acceptance details', async ({page}, info)=>{
  await page.goto('/?page=Project%20management');
  await page.getByRole('button',{name:'Board',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Work'})).toBeVisible();
  await page.getByRole('button',{name:'New ticket'}).click();
  const title=`Browser acceptance ${info.project.name} ${Date.now()}`;
  try {
  await page.getByLabel('Title',{exact:true}).fill(title);
  await page.getByRole('button',{name:'Add criterion'}).click();
  await page.getByLabel('AC1',{exact:true}).fill('Ticket survives a page reload');
  await page.getByRole('button',{name:'Create ticket'}).click();
  await expect(page.getByRole('region',{name:'Ticket list'}).getByText(title,{exact:true})).toBeVisible();
  await page.getByLabel('Title',{exact:true}).fill(`${title} edited`);
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:'Keep editing'}).click();
  await expect(page.getByLabel('Title',{exact:true})).toHaveValue(`${title} edited`);
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    // The narrow detail overlay covers the selected card; use its visible close action.
    await page.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('button',{name:'Discard',exact:true}).click();
    await page.getByRole('region',{name:'Ticket list'}).getByText(title,{exact:true}).click();
  } else {
    await page.getByRole('region',{name:'Ticket list'}).getByText(title,{exact:true}).click();
    await page.getByRole('button',{name:'Discard',exact:true}).click();
  }
  await expect(page.getByLabel('Title',{exact:true})).toHaveValue(title);
  await page.getByRole('textbox',{name:'Description',exact:true}).fill('Kept after cancel and save');
  await expect(page.getByRole('textbox',{name:'Description',exact:true})).toHaveValue('Kept after cancel and save');
  await page.getByRole('button',{name:'Overview',exact:true}).click();
  await page.getByRole('button',{name:'Keep editing'}).click();
  await expect(page.getByRole('textbox',{name:'Description',exact:true})).toHaveValue('Kept after cancel and save');
  const dialogPromise=page.waitForEvent('dialog');
  await page.evaluate(()=>setTimeout(()=>location.reload(),0));
  const dialog=await dialogPromise;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.dismiss();

  await expect(page.getByRole('textbox',{name:'Description',exact:true})).toHaveValue('Kept after cancel and save');
  await page.getByRole('button',{name:'Save ticket'}).click();
  await expect(page.getByRole('button',{name:'Save ticket'})).toBeEnabled();
  await page.reload();
  await page.getByRole('button',{name:'Board',exact:true}).click();
  await page.getByRole('region',{name:'Ticket list'}).getByText(title,{exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Description',exact:true})).toHaveValue('Kept after cancel and save');
  await expect(page.getByLabel('AC1',{exact:true})).toHaveValue('Ticket survives a page reload');
  await expect(page.getByRole('button',{name:'Start agent'})).toBeDisabled();
  await expect(page.getByRole('region',{name:'Ticket board'})).toBeVisible();
  await expect(page.getByRole('region',{name:'Backlog tickets'}).getByText(title,{exact:true})).toBeVisible();
  await page.getByRole('region',{name:'Ticket details'}).getByRole('combobox',{name:'Status',exact:true}).click();
  await page.getByRole('option',{name:'in review',exact:true}).click();
  await page.getByRole('button',{name:'Save ticket'}).click();
  await expect(page.getByRole('region',{name:'In review tickets'}).getByText(title,{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('searchbox',{name:'Search tickets'}).fill('no-matching-ticket');
  await expect(page.getByText('No tickets match these filters.')).toBeVisible();
  await page.getByRole('searchbox',{name:'Search tickets'}).fill(title);
  await page.getByRole('button',{name:'List',exact:true}).click();
  await expect(page.getByRole('region',{name:'Ticket list'}).getByText(title,{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Board',exact:true}).click();
  await page.getByRole('region',{name:'In review tickets'}).getByText(title,{exact:true}).click();
  await expect(page.getByRole('region',{name:'Ticket details'}).getByText('Verification incomplete · 0/2 acceptance checks')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath('project-management.png'),fullPage:true});
  } finally {
    const repository=fileURLToPath(new URL('../../../',import.meta.url));
    const root=process.env.FORGE_MODEL_ROOT || repository;
    execFileSync(`${repository}packages/cli/.venv/bin/python`, ['-c',
      "import json,sys,pathlib; paths=(pathlib.Path(sys.argv[1])/'.forge/tickets').glob('*.json'); [p.unlink() for p in paths if json.loads(p.read_text()).get('title')==sys.argv[2]]", root,title]);
  }
});
