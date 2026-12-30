import { beforeAll, describe, expect, test } from 'bun:test';
import type { z } from 'zod';
import { createApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { migrate, openPglite, type Db } from '../src/db/index.ts';
import { DEMO_PASSWORD, resetAndSeed } from '../src/db/seed.ts';
import { openApiDocument } from '../src/openapi.ts';
import * as s from '../src/schemas.ts';

const cfg = loadConfig({});
let db: Db;
let app: ReturnType<typeof createApp>;
const spec = openApiDocument as any;
const operations = Object.entries(spec.paths).flatMap(([path, item]) => Object.entries(item as object).map(([method, op]) => ({ path, method, op: op as any })));

beforeAll(async () => {
  db = await openPglite();
  app = createApp(db, cfg);
  await migrate(db);
  await resetAndSeed(db, { seed: 42, profile: 'clean', referenceNow: new Date(cfg.referenceNow) });
});

async function call(template: string, init: { method?: string; path?: string; token?: string; json?: unknown } = {}) {
  const method = init.method ?? (init.json ? 'POST' : 'GET');
  const res = await app.request(init.path ?? template, {
    method,
    headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) },
    body: init.json ? JSON.stringify(init.json) : undefined,
  });
  const declared = spec.paths[template]?.[method.toLowerCase()]?.responses ?? {};
  expect(Object.keys(declared)).toContain(String(res.status));
  return { status: res.status, body: (await res.json()) as any };
}

const matches = (schema: z.ZodType, r: { status: number; body: unknown }, status = 200) => {
  expect(r.status).toBe(status);
  schema.parse(r.body);
};

describe('openapi document', () => {
  test('every API route is documented and nothing else is', () => {
    const served = app.routes
      .filter((r) => r.method !== 'ALL' && !['/*', '/openapi.json', '/docs'].includes(r.path))
      .map((r) => `${r.method.toLowerCase()} ${r.path.replace(/:(\w+)/g, '{$1}')}`);
    expect(operations.map((o) => `${o.method} ${o.path}`).sort()).toEqual([...new Set(served)].sort());
  });
  test('operations are complete and every $ref resolves', () => {
    expect(new Set(operations.map((o) => o.op.operationId)).size).toBe(operations.length);
    for (const { path, method, op } of operations) {
      const success = op.responses['200'] ?? op.responses['201'];
      expect(success.content['application/json'].schema.$ref).toBeDefined();
      for (const [, name] of path.matchAll(/\{(\w+)\}/g)) expect(op.parameters.some((p: any) => p.in === 'path' && p.name === name)).toBe(true);
      if (method === 'post' && !/cancel|check-in|complete|decision/.test(path)) {
        expect(op.requestBody.content['application/json'].schema.$ref).toBeDefined();
        expect(op.responses['400']).toBeDefined();
      }
      if (op.security.some((r: object) => 'bearerAuth' in r)) expect(op.responses['401']).toBeDefined();
    }
    for (const [, name] of JSON.stringify(spec).matchAll(/"\$ref":"#\/components\/schemas\/([^"]+)"/g)) expect(spec.components.schemas[name!]).toBeDefined();
    expect(spec.components.schemas.ResetRequest.required ?? []).toEqual([]);
  });
  test('real responses match the documented schemas and statuses', async () => {
    const token = async (email: string) => {
      const r = await call('/auth/login', { json: { email, password: DEMO_PASSWORD } });
      matches(s.Session, r);
      return r.body.token as string;
    };
    const patient = await token('patient@sapphire.test');
    const staff = await token('reception@sapphire.test');
    const analyst = await token('analyst@sapphire.test');
    matches(s.Health, await call('/health'));
    matches(s.Ready, await call('/ready'));
    matches(s.Build, await call('/meta/build'));
    matches(s.DemoAccountList, await call('/meta/demo-accounts'));
    matches(s.Me, await call('/auth/me', { token: patient }));
    matches(s.DoctorList, await call('/doctors', { token: patient }));
    const slots = await call('/slots', { token: patient, path: '/slots?doctorId=2&date=2027-01-06' });
    matches(s.SlotList, slots);
    matches(s.AppointmentList, await call('/appointments', { token: staff }));
    const booked = await call('/appointments', { token: patient, json: { slotId: slots.body.items[0].id } });
    matches(s.Appointment, booked, 201);
    const id = booked.body.id;
    expect((await call('/appointments', { token: patient, json: { slotId: slots.body.items[0].id } })).status).toBe(409);
    matches(s.Appointment, await call('/appointments/{id}', { token: patient, path: `/appointments/${id}` }));
    matches(s.ErrorBody, await call('/appointments/{id}', { token: patient, path: '/appointments/999999' }), 404);
    matches(s.ErrorBody, await call('/appointments/{id}/check-in', { token: patient, method: 'POST', path: `/appointments/${id}/check-in` }), 422);
    matches(s.Appointment, await call('/appointments/{id}/complete', { token: staff, method: 'POST', path: `/appointments/${id}/complete` }));
    matches(s.ErrorBody, await call('/appointments/{id}/cancel', { token: patient, method: 'POST', path: `/appointments/${id}/cancel` }), 409);
    matches(s.Policy, await call('/insurance/policy', { token: patient }));
    matches(s.Eligibility, await call('/insurance/eligibility', { token: analyst, json: { memberId: 'SAP-0001' } }));
    matches(s.ErrorBody, await call('/insurance/eligibility', { token: analyst, json: { memberId: '' } }), 400);
    const claim = await call('/claims', { token: patient, json: { appointmentId: id, diagnosisCode: 'I10' } });
    matches(s.Claim, claim, 201);
    matches(s.ClaimList, await call('/claims', { token: analyst }));
    matches(s.ErrorBody, await call('/claims/{id}/decision', { token: staff, method: 'POST', path: `/claims/${claim.body.id}/decision` }), 403);
    matches(s.Claim, await call('/claims/{id}/decision', { token: analyst, method: 'POST', path: `/claims/${claim.body.id}/decision` }));
    matches(s.ClaimDetail, await call('/claims/{id}', { token: analyst, path: `/claims/${claim.body.id}` }));
    matches(s.ErrorBody, await call('/auth/me'), 401);
    matches(s.ResetResult, await call('/admin/reset', { json: { profile: 'clean' } }));
  });
  test('the docs viewer is served on both prefixes and loads the document next to it', async () => {
    for (const path of ['/docs', '/api/docs']) {
      const res = await app.request(path);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/html');
      expect(await res.text()).toContain("url: './openapi.json'");
    }
  });
});
