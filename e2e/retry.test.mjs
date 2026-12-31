import { setup } from './fixtures.mjs';

const { page, state, check, step, vis, button, tab, finish } = await setup();


await step('retry', async () => {
  state.delay = 200; state.empty = true;
  await tab('Write').click();
  await page.getByText('ORIGINAL', { exact: true }).filter({ visible: true }).first().click();
  await vis('button[aria-label="Get AI Suggestion for Scene Text"]').click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: 'Get Suggestion' }).click();
  await dlg.getByText(/No suggestion generated/).waitFor();
  check('retry shown on empty result', await button('Retry').count() === 1 && await button('Continue Generating').count() === 0);
  state.empty = false;
  await button('Retry').click();
  await dlg.getByText(`Generated ${state.calls}`).waitFor();
  check('retry gets suggestion', state.calls === 2);
  await dlg.getByRole('tab', { name: 'Query' }).click();
  await dlg.getByLabel('Continue from previous').click();
  await dlg.getByRole('button', { name: 'Get Suggestion' }).click();
  await dlg.getByText('ORIGINALGenerated 3').waitFor();
  await button('Retry').click();
  await dlg.getByText('ORIGINALGenerated 4').waitFor();
  check('retry in continue mode does not stack', await dlg.getByText(/Generated 3/).count() === 0);
});

await finish();
