import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildModelChain,
  executeWithModelFallback,
  FallbackExhaustedError,
} from './aiFallback';

test('buildModelChain deduplicates and preserves primary + fallback order', () => {
  const chain = buildModelChain('gpt-4o-mini', ['gpt-4o', 'gpt-4o-mini', 'qwen-vl', '  ']);
  assert.deepEqual(chain, ['gpt-4o-mini', 'gpt-4o', 'qwen-vl']);
});

test('executeWithModelFallback succeeds on primary without triggering fallbacks', async () => {
  const calls: string[] = [];
  const out = await executeWithModelFallback(['m1', 'm2', 'm3'], async (m) => {
    calls.push(m);
    return `ok-${m}`;
  });
  assert.equal(out.result, 'ok-m1');
  assert.equal(out.modelUsed, 'm1');
  assert.equal(out.fallbackUsed, false);
  assert.deepEqual(calls, ['m1']);
});

test('executeWithModelFallback falls back cleanly when primary and secondary fail', async () => {
  const out = await executeWithModelFallback(['m1', 'm2', 'm3'], async (m) => {
    if (m === 'm1') throw new Error('rate limit');
    if (m === 'm2') throw new Error('model overloaded');
    return 'recovered';
  });
  assert.equal(out.result, 'recovered');
  assert.equal(out.modelUsed, 'm3');
  assert.equal(out.fallbackUsed, true);
  assert.deepEqual(out.attemptedModels, ['m1', 'm2', 'm3']);
  assert.equal(out.attempts.length, 2);
});

test('executeWithModelFallback throws FallbackExhaustedError when all models fail', async () => {
  await assert.rejects(
    () =>
      executeWithModelFallback(['a', 'b'], async (m) => {
        throw new Error(`fail-${m}`);
      }),
    (err: unknown) => {
      assert.ok(err instanceof FallbackExhaustedError);
      assert.equal(err.attempts.length, 2);
      assert.ok(err.message.includes('fail-a'));
      assert.ok(err.message.includes('fail-b'));
      return true;
    }
  );
});
