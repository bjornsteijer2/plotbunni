import { setup } from './fixtures.mjs';

const { page, state, check, step, data, until, vis, tab, finish } = await setup({ s1: { content: 'one two three' }, reply: () => 'ai words here and here and here' });

const dlg = () => page.getByRole('dialog');
const today = (n) => page.getByText(new RegExp(`^Written today: ${n}( |$)`)).filter({ visible: true }).first().waitFor();

await step('typed', async () => {
  await tab('Write').click();
  await page.getByText('3 words', { exact: true }).filter({ visible: true }).first().waitFor();
  check('scene shows its count', true);
  await today(0);
  await page.getByText('one two three', { exact: true }).filter({ visible: true }).first().click();
  await page.locator('textarea:visible').filter({ hasText: 'one two three' }).first().fill('one two three four five');
  await today(2);
  check('typed words count toward today', await until((d) => d.wordLog?.start === 3), JSON.stringify((await data()).wordLog));
});
await step('ai-accept', async () => {
  state.delay = 100;
  await vis('button[aria-label="Get AI Suggestion for Scene Text"]').click();
  await dlg().getByRole('button', { name: 'Get Suggestion' }).click();
  await dlg().getByText('ai words here and here and here').waitFor();
  await dlg().getByRole('button', { name: /^Accept/ }).click();
  await page.getByRole('button', { name: 'Replace', exact: true }).click();
  await page.getByText('7 words', { exact: true }).filter({ visible: true }).first().waitFor();
  await today(2);
  check('accepted AI words are not counted', true);
});
await step('replace-all', async () => {
  await vis('button[title="Find and replace"]').click();
  await dlg().getByLabel('Find', { exact: true }).fill('here');
  await dlg().getByLabel('Replace with').fill('there and then');
  await dlg().getByRole('button', { name: 'Replace selected (3)' }).click();
  await dlg().getByRole('button', { name: 'Close' }).click();
  await page.getByText('13 words', { exact: true }).filter({ visible: true }).first().waitFor();
  await today(2);
  check('replaced words are not counted', true);
});
await step('restore', async () => {
  await vis('button[aria-label="Version history"]').click();
  await dlg().getByText('Before AI suggestion').first().click();
  await dlg().getByRole('button', { name: 'Restore this version' }).click();
  await page.getByText('5 words', { exact: true }).filter({ visible: true }).first().waitFor();
  await today(2);
  check('restored words are not counted', true);
});
await step('goal', async () => {
  await vis('#daily-goal').fill('500');
  await page.getByText('Written today: 2 of 500', { exact: true }).filter({ visible: true }).first().waitFor();
  check('goal is shown and stored', await until((d) => d.dailyGoal === 500));
});

await step('ai-writer', async () => {
  await vis('button[title="AI Novel Writer"]').click();
  await dlg().getByRole('button', { name: /Start Writing/ }).click();
  await dlg().getByText(/saved 3 of 3/).first().waitFor();
  await dlg().getByRole('button', { name: 'Close' }).first().click();
  await today(2);
  check('words from the AI Novel Writer are not counted', true);
});

await finish();
