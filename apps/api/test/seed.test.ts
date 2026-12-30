import { describe, expect, test } from 'bun:test';
import { loadConfig } from '../src/config.ts';
import { openPglite } from '../src/db/index.ts';
import { resetAndSeed } from '../src/db/seed.ts';

const cfg = loadConfig({});

describe('dq-basic dollars-vs-cents defect', () => {
  const wrongUnit = `SELECT f.claim_id, f.paid_cents, c.payer_share_cents FROM payer_feed_rows f JOIN claims c ON c.id = f.claim_id
    WHERE f.paid_cents > 0 AND f.paid_cents = c.payer_share_cents / 100`;
  test('exactly one remittance carries a non-zero dollar amount, on several seeds', async () => {
    const db = await openPglite();
    for (const seed of [42, 1, 7, 2027]) {
      await resetAndSeed(db, { seed, profile: 'dq-basic', referenceNow: new Date(cfg.referenceNow) });
      const rows = await db.query(wrongUnit);
      expect(rows.length).toBe(1);
      expect(rows[0]!.paid_cents).toBeGreaterThanOrEqual(1);
    }
    await resetAndSeed(db, { seed: 42, profile: 'clean', referenceNow: new Date(cfg.referenceNow) });
    expect((await db.query(wrongUnit)).length).toBe(0);
    await db.close();
  });
});
