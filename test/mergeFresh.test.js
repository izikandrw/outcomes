const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let mergeFresh;
before(async () => {
  ({ mergeFresh } = await import('../web/src/lib/mergeFresh.js'));
});

const row = (id, updated_at, name = `insight ${id}`) => ({ id, name, updated_at });

test('records the server added since the page loaded are appended', () => {
  const current = [row('1', '2026-12-08T19:00:00Z')];
  const fresh = [row('1', '2026-12-08T19:00:00Z'), row('2', '2026-12-08T20:01:00Z')];
  assert.deepEqual(mergeFresh(current, fresh).map((item) => item.id), ['1', '2']);
});

test('a record the server changed more recently replaces the page copy', () => {
  const current = [row('1', '2026-12-08T19:00:00Z', 'old')];
  const fresh = [row('1', '2026-12-08T19:05:00Z', 'approved elsewhere')];
  assert.equal(mergeFresh(current, fresh)[0].name, 'approved elsewhere');
});

test('an edit still saving is not undone by an older server copy', () => {
  const current = [row('1', '2026-12-08T19:00:00Z', 'typed just now')];
  const fresh = [row('1', '2026-12-08T19:00:00Z', 'before the edit')];
  assert.equal(mergeFresh(current, fresh)[0].name, 'typed just now');
});

test('a record created here after the fetch began is kept', () => {
  const current = [row('1', '2026-12-08T19:00:00Z'), row('9', '2026-12-08T20:00:00Z')];
  const fresh = [row('1', '2026-12-08T19:00:00Z')];
  assert.deepEqual(mergeFresh(current, fresh).map((item) => item.id), ['1', '9']);
});

test('ids compare as strings, and nothing new returns the same array', () => {
  const current = [row(1, '2026-12-08T19:00:00Z')];
  const fresh = [row('1', '2026-12-08T19:00:00Z')];
  assert.equal(mergeFresh(current, fresh), current);
});
