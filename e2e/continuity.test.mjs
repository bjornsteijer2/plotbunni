import { setup } from './fixtures.mjs';

let answer = '```json\n[{"quote":"blue eyes","conflictsWith":"Alice has green eyes","explanation":"The colour changes."}]\n```';
const { page, state, check, step, data, vis, tab, finish } = await setup({ s1: { content: 'Alice has blue eyes.', context: ['c1'] }, reply: () => answer });

const dlg = () => page.getByRole('dialog');
const run = () => dlg().getByRole('button', { name: 'Check this scene' }).click();

await step('findings', async () => {
  state.delay = 100;
  await tab('Write').click();
  await vis('button[title="Continuity check"]').click();
  check('warns that findings may be wrong', await dlg().getByText(/may be wrong/).count() === 1);
  const before = JSON.stringify((await data()).scenes);
  await run();
  await dlg().getByText('Alice has green eyes').waitFor();
  check('shows the finding', await dlg().getByText('blue eyes', { exact: true }).count() === 1);
  const sent = state.bodies.at(-1).messages.at(-1).content;
  check('sends the prompt, linked concept and scene', sent.startsWith('List statements') && /CONCEPTS:\nAlice/.test(sent) && sent.includes('Alice has blue eyes.') && !sent.includes('Zed Town'), sent);
  check('never edits', JSON.stringify((await data()).scenes) === before);
});
await step('plain-text', async () => {
  answer = 'Nothing stands out to me.';
  await run();
  await dlg().getByText('Nothing stands out to me.').waitFor();
  check('a reply that is not a list is shown as text', true);
  answer = '[]';
  await run();
  await dlg().getByText('No contradictions found.').waitFor();
  check('an empty list says none found', true);
});

await step('too-long', async () => {
  await page.keyboard.press('Escape');
  await page.getByText('Alice has blue eyes.').filter({ visible: true }).first().click();
  await page.locator('textarea:visible').filter({ hasText: 'Alice has blue eyes.' }).first().fill('word '.repeat(15000));
  await vis('button[title="Continuity check"]').click();
  const calls = state.calls;
  await run();
  await dlg().getByRole('alert').waitFor({ timeout: 8000 });
  check('a scene that does not fit is reported, not cut', state.calls === calls, `${calls} -> ${state.calls}`);
});

await finish();
