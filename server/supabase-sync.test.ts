import assert from 'node:assert/strict';
import test from 'node:test';
import { isSupabaseConfigured } from './supabase.ts';
import { describeSupabaseError } from './supabase-sync.ts';

test('describeSupabaseError extracts PostgREST code and message cleanly', () => {
  assert.deepEqual(
    describeSupabaseError({
      code: 'PGRST205',
      message: "Could not find the table 'public.orders' in the schema cache",
    }),
    {
      code: 'PGRST205',
      message: "Could not find the table 'public.orders' in the schema cache",
    },
  );
  assert.deepEqual(describeSupabaseError(new Error('network timeout')), {
    code: 'SUPABASE_ERR',
    message: 'network timeout',
  });
});

test('isSupabaseConfigured rejects empty and placeholder service keys', () => {
  const prev = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    assert.equal(isSupabaseConfigured(), false);

    process.env.SUPABASE_SERVICE_ROLE_KEY = 'MY_SERVICE_KEY';
    assert.equal(isSupabaseConfigured(), false);

    process.env.SUPABASE_SERVICE_ROLE_KEY = 'short';
    assert.equal(isSupabaseConfigured(), false);
  } finally {
    if (prev === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = prev;
    }
  }
});
