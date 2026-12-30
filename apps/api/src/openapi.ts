import { z } from 'zod';
import { AppointmentStatus, ClaimStatus, requests, responses } from './schemas.ts';

type Json = Record<string, unknown>;

function components(registry: typeof requests, io: 'input' | 'output'): Record<string, Json> {
  const { schemas } = z.toJSONSchema(registry, { io, uri: (id) => `#/components/schemas/${id}` });
  return Object.fromEntries(
    Object.entries(schemas as Record<string, Json>).map(([name, { $schema: _schema, $id: _id, id: _metaId, ...schema }]) => [name, schema]),
  );
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (name: string, example?: unknown) => ({ 'application/json': { schema: ref(name), ...(example ? { example } : {}) } });

type Failure = 400 | 401 | 403 | 404 | 409 | 422 | 503;
const FAILURE: Record<Failure, string> = {
  400: 'Invalid request body',
  401: 'Missing or invalid credentials',
  403: 'Not allowed',
  404: 'Not found (also returned for resources owned by another patient)',
  409: 'Conflict with the current state',
  422: 'Business rule rejected the request',
  503: 'Database is busy, retry after the Retry-After header',
};

function failure(status: Failure, codes: string[]) {
  return {
    description: `${FAILURE[status]}: ${codes.join(', ')}`,
    ...(status === 503 ? { headers: { 'Retry-After': { schema: { type: 'integer' } } } } : {}),
    content: {
      'application/json': {
        schema: ref('Error'),
        examples: Object.fromEntries(codes.map((code) => [code, { value: { error: { code, message: FAILURE[status] } } }])),
      },
    },
  };
}

interface Operation {
  id: string;
  tag: string;
  summary: string;
  ok: string;
  status?: 200 | 201;
  secured?: boolean;
  database?: boolean;
  body?: { schema: string; example: unknown; optional?: boolean };
  parameters?: Json[];
  errors?: Partial<Record<Exclude<Failure, 503>, string[]>>;
  security?: Array<Record<string, string[]>>;
}

function op({ id, tag, summary, ok, status = 200, secured = true, database = true, body, parameters, errors = {}, security }: Operation) {
  const failures: Partial<Record<Failure, string[]>> = {
    ...(body ? { 400: ['VALIDATION_ERROR'] } : {}),
    ...(secured ? { 401: ['UNAUTHENTICATED'] } : {}),
    ...errors,
    ...(database ? { 503: ['SERVICE_UNAVAILABLE'] } : {}),
  };
  return {
    operationId: id,
    tags: [tag],
    summary,
    security: security ?? (secured ? [{ bearerAuth: [] }] : []),
    ...(parameters ? { parameters } : {}),
    ...(body ? { requestBody: { required: !body.optional, content: json(body.schema, body.example) } } : {}),
    responses: {
      [status]: { description: status === 201 ? 'Created' : 'OK', content: json(ok) },
      ...Object.fromEntries(Object.entries(failures).map(([code, codes]) => [code, failure(Number(code) as Failure, codes)])),
    },
  };
}

const pathId = (description: string) => [{ name: 'id', in: 'path', required: true, description, schema: { type: 'integer' }, example: 1 }];
const query = (name: string, schema: Json, description: string) => ({ name, in: 'query', required: false, description, schema });
const dateSchema = { type: 'string', format: 'date' };

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'UPEX Sapphire API',
    version: '0.1.0',
    description:
      'Health and insurance practice API for UPEX Dojo. Money is integer cents. Sign in with POST /auth/login (demo accounts: GET /meta/demo-accounts) and send the token as a Bearer header. The application clock is frozen (see GET /ready).',
  },
  servers: [{ url: './', description: 'The server that serves this document' }],
  tags: ['Meta', 'Auth', 'Clinic', 'Appointments', 'Insurance', 'Claims', 'Admin'].map((name) => ({ name })),
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer' },
      adminToken: { type: 'apiKey', in: 'header', name: 'x-admin-token', description: 'Required only when the server sets ADMIN_TOKEN' },
    },
    schemas: { ...components(requests, 'input'), ...components(responses, 'output') },
  },
  paths: {
    '/health': { get: op({ id: 'getHealth', tag: 'Meta', summary: 'Liveness', ok: 'Health', secured: false, database: false }) },
    '/ready': { get: op({ id: 'getReady', tag: 'Meta', summary: 'Readiness (checks the database) and the application clock', ok: 'Ready', secured: false }) },
    '/meta/build': { get: op({ id: 'getBuild', tag: 'Meta', summary: 'Commit of the running build (dev when unknown)', ok: 'Build', secured: false, database: false }) },
    '/meta/demo-accounts': { get: op({ id: 'getDemoAccounts', tag: 'Meta', summary: 'Demo accounts and their shared password (test data only)', ok: 'DemoAccountList', secured: false, database: false }) },
    '/auth/login': {
      post: op({
        id: 'login', tag: 'Auth', summary: 'Sign in with email and password', ok: 'Session', secured: false,
        body: { schema: 'LoginRequest', example: { email: 'patient@sapphire.test', password: 'Sapphire123!' } },
        errors: { 401: ['INVALID_CREDENTIALS'] },
      }),
    },
    '/auth/me': { get: op({ id: 'getMe', tag: 'Auth', summary: 'Current user', ok: 'Me', database: false }) },
    '/doctors': { get: op({ id: 'listDoctors', tag: 'Clinic', summary: 'List doctors and fees', ok: 'DoctorList' }) },
    '/slots': {
      get: op({
        id: 'listSlots', tag: 'Clinic', summary: 'Open future slots', ok: 'SlotList',
        parameters: [query('doctorId', { type: 'integer' }, 'Only this doctor'), query('date', dateSchema, 'Only this UTC day')],
      }),
    },
    '/appointments': {
      get: op({
        id: 'listAppointments', tag: 'Appointments', summary: 'List appointments (patients see only their own)', ok: 'AppointmentList',
        parameters: [query('status', { type: 'string', enum: AppointmentStatus.options }, 'Only this status'), query('date', dateSchema, 'Only this UTC day')],
        errors: { 403: ['FORBIDDEN'] },
      }),
      post: op({
        id: 'bookAppointment', tag: 'Appointments', summary: 'Book a slot; staff must send patientId', ok: 'Appointment', status: 201,
        body: { schema: 'BookRequest', example: { slotId: 1, reason: 'Annual check' } },
        errors: { 403: ['FORBIDDEN'], 404: ['SLOT_NOT_FOUND'], 409: ['SLOT_TAKEN', 'APPOINTMENT_OVERLAP'], 422: ['SLOT_IN_PAST'] },
      }),
    },
    '/appointments/{id}': {
      get: op({ id: 'getAppointment', tag: 'Appointments', summary: 'Get one appointment', ok: 'Appointment', parameters: pathId('Appointment id'), errors: { 403: ['FORBIDDEN'], 404: ['NOT_FOUND'] } }),
    },
    '/appointments/{id}/cancel': {
      post: op({
        id: 'cancelAppointment', tag: 'Appointments', summary: 'Cancel a booked appointment', ok: 'Appointment', parameters: pathId('Appointment id'),
        errors: { 403: ['FORBIDDEN'], 404: ['NOT_FOUND'], 409: ['INVALID_STATE'] },
      }),
    },
    '/appointments/{id}/check-in': {
      post: op({
        id: 'checkInAppointment', tag: 'Appointments', summary: 'Check in (opens 60 minutes before start); idempotent', ok: 'Appointment', parameters: pathId('Appointment id'),
        errors: { 403: ['FORBIDDEN'], 404: ['NOT_FOUND'], 409: ['INVALID_STATE'], 422: ['CHECKIN_WINDOW_CLOSED'] },
      }),
    },
    '/appointments/{id}/complete': {
      post: op({
        id: 'completeAppointment', tag: 'Appointments', summary: 'Complete the visit (receptionist)', ok: 'Appointment', parameters: pathId('Appointment id'),
        errors: { 403: ['FORBIDDEN'], 404: ['NOT_FOUND'], 409: ['INVALID_STATE'] },
      }),
    },
    '/insurance/policy': { get: op({ id: 'getMyPolicy', tag: 'Insurance', summary: 'My policy (patient)', ok: 'Policy', errors: { 403: ['FORBIDDEN'], 404: ['NOT_FOUND'] } }) },
    '/insurance/eligibility': {
      post: op({
        id: 'checkEligibility', tag: 'Insurance', summary: 'Eligibility check by member id and service date (today when omitted)', ok: 'Eligibility',
        body: { schema: 'EligibilityRequest', example: { memberId: 'SAP-0001', serviceDate: '2027-01-04' } },
        errors: { 404: ['NOT_FOUND'] },
      }),
    },
    '/claims': {
      get: op({
        id: 'listClaims', tag: 'Claims', summary: 'List claims (patients see only their own)', ok: 'ClaimList',
        parameters: [query('status', { type: 'string', enum: ClaimStatus.options }, 'Only this status')],
      }),
      post: op({
        id: 'submitClaim', tag: 'Claims', summary: 'Submit a claim for a completed visit', ok: 'Claim', status: 201,
        body: { schema: 'SubmitClaimRequest', example: { appointmentId: 1, diagnosisCode: 'I10' } },
        errors: { 403: ['FORBIDDEN'], 404: ['NOT_FOUND'], 409: ['CLAIM_EXISTS'], 422: ['APPOINTMENT_NOT_COMPLETED'] },
      }),
    },
    '/claims/{id}': { get: op({ id: 'getClaim', tag: 'Claims', summary: 'Claim detail with ledger entries', ok: 'ClaimDetail', parameters: pathId('Claim id'), errors: { 404: ['NOT_FOUND'] } }) },
    '/claims/{id}/decision': {
      post: op({
        id: 'decideClaim', tag: 'Claims', summary: 'Decide a claim once (claims analyst)', ok: 'Claim', parameters: pathId('Claim id'),
        errors: { 403: ['FORBIDDEN'], 404: ['NOT_FOUND'], 409: ['CLAIM_ALREADY_DECIDED'] },
      }),
    },
    '/admin/reset': {
      post: op({
        id: 'resetData', tag: 'Admin', summary: 'Drop all data and reseed. Returns 404 when ENABLE_ADMIN=false', ok: 'ResetResult', secured: false,
        security: [{}, { adminToken: [] }],
        body: { schema: 'ResetRequest', example: { profile: 'clean', seed: 42 }, optional: true },
        errors: { 403: ['FORBIDDEN'], 404: ['NOT_FOUND'] },
      }),
    },
  },
};
