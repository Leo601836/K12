import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Script } from 'node:vm';

const source = await readFile(new URL('../public/product/index.html', import.meta.url), 'utf8');
const start = source.indexOf('let extractionConsentPending=false;');
const end = source.indexOf('async function runPaperAction', start);
assert.ok(start >= 0 && end > start);

function setupDialog() {
  const dialog = new EventTarget();
  dialog.returnValue = '';
  dialog.opens = 0;
  dialog.showModal = () => { dialog.opens += 1; };
  dialog.close = (value = '') => { dialog.returnValue = value; dialog.dispatchEvent(new Event('close')); };
  const context = { $: () => dialog };
  new Script(`${source.slice(start, end)}\nglobalThis.ask=confirmPaperExtraction;`).runInNewContext(context);
  return { dialog, ask: context.ask };
}

test('paper extraction consent waits for explicit send and suppresses duplicate prompts', async () => {
  const { dialog, ask } = setupDialog();
  let settled = false;
  const pending = ask().then(value => { settled = true; return value; });
  await Promise.resolve();
  assert.equal(settled, false);
  assert.equal(await ask(), false);
  assert.equal(dialog.opens, 1);
  dialog.close('send');
  assert.equal(await pending, true);
});

test('cancel, Escape and unavailable dialogs never grant extraction consent', async () => {
  const { dialog, ask } = setupDialog();
  for (const value of ['cancel', '']) {
    const pending = ask();
    dialog.close(value);
    assert.equal(await pending, false);
  }
  dialog.showModal = () => { throw new Error('dialog unavailable'); };
  assert.equal(await ask(), false);
  assert.equal(await ask(), false);
});
