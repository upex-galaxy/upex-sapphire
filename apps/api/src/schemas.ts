import { z } from 'zod';

export const requests = z.registry<{ id: string }>();
export const responses = z.registry<{ id: string }>();

const request = <T extends z.ZodType>(id: string, schema: T): T => {
  requests.add(schema, { id });
  return schema;
};
const response = <T extends z.ZodType>(id: string, schema: T): T => {
  responses.add(schema, { id });
  return schema;
};

export const LoginRequest = request('LoginRequest', z.object({ email: z.string().min(1), password: z.string().min(1) }));
export const BookRequest = request('BookRequest', z.object({ slotId: z.number().int(), reason: z.string().max(200).optional(), patientId: z.number().int().optional() }));
export const EligibilityRequest = request('EligibilityRequest', z.object({ memberId: z.string().min(1), serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }));
export const SubmitClaimRequest = request('SubmitClaimRequest', z.object({ appointmentId: z.number().int(), diagnosisCode: z.string().max(10).optional() }));
export const ResetRequest = request('ResetRequest', z.object({ profile: z.enum(['clean', 'dq-basic']).default('clean'), seed: z.number().int().default(42) }));

const id = z.number().int();
const cents = z.number().int();
const dateTime = z.iso.datetime();
const date = z.iso.date();

export const ErrorBody = response('Error', z.strictObject({ error: z.strictObject({ code: z.string(), message: z.string() }) }));

const Role = z.enum(['patient', 'receptionist', 'claims_analyst']);
const user = { id, role: Role, patientId: id.nullable(), name: z.string() };

export const Health = response('Health', z.strictObject({ status: z.literal('ok'), service: z.string() }));
export const Ready = response('Ready', z.strictObject({ status: z.literal('ready'), now: dateTime }));
export const Build = response('Build', z.strictObject({ sha: z.string() }));
export const DemoAccountList = response('DemoAccountList', z.strictObject({ password: z.string(), accounts: z.array(z.strictObject({ role: Role, email: z.email(), name: z.string() })) }));
export const Session = response('Session', z.strictObject({ token: z.string(), user: z.strictObject({ ...user, email: z.email() }) }));
export const Me = response('Me', z.strictObject({ user: z.strictObject(user) }));

export const Doctor = response('Doctor', z.strictObject({ id, name: z.string(), specialty: z.string(), feeCents: cents }));
export const DoctorList = response('DoctorList', z.strictObject({ items: z.array(Doctor) }));
export const Slot = response('Slot', z.strictObject({ id, doctorId: id, startsAt: dateTime, endsAt: dateTime }));
export const SlotList = response('SlotList', z.strictObject({ items: z.array(Slot) }));

export const AppointmentStatus = z.enum(['BOOKED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED']);
export const Appointment = response(
  'Appointment',
  z.strictObject({
    id, patientId: id, patientName: z.string(), doctorId: id, doctorName: z.string(), specialty: z.string(), slotId: id,
    startsAt: dateTime, endsAt: dateTime, status: AppointmentStatus, reason: z.string().nullable(), checkedInAt: dateTime.nullable(), claimId: id.nullable(),
  }),
);
export const AppointmentList = response('AppointmentList', z.strictObject({ items: z.array(Appointment) }));

export const Policy = response(
  'Policy',
  z.strictObject({
    id, patientId: id, memberId: z.string(), planName: z.string(), startDate: date, endDate: date,
    deductibleCents: cents, deductibleMetCents: cents, deductibleRemainingCents: cents, coinsurancePct: z.number().int(),
  }),
);
export const Eligibility = response(
  'Eligibility',
  z.strictObject({ result: z.enum(['ELIGIBLE', 'NOT_ELIGIBLE']), reason: z.enum(['ACTIVE', 'NO_POLICY', 'NOT_STARTED', 'EXPIRED']), serviceDate: date, policy: Policy.nullable() }),
);

export const ClaimStatus = z.enum(['SUBMITTED', 'APPROVED', 'DENIED']);
const claim = {
  id, appointmentId: id, patientId: id, patientName: z.string(), doctorName: z.string(), memberId: z.string().nullable(), status: ClaimStatus,
  allowedCents: cents, patientShareCents: cents.nullable(), payerShareCents: cents.nullable(), diagnosisCode: z.string().nullable(),
  denialReason: z.string().nullable(), serviceAt: dateTime, submittedAt: dateTime, decidedAt: dateTime.nullable(),
};
export const Claim = response('Claim', z.strictObject(claim));
export const ClaimList = response('ClaimList', z.strictObject({ items: z.array(Claim) }));
export const ClaimDetail = response(
  'ClaimDetail',
  z.strictObject({ ...claim, ledger: z.array(z.strictObject({ id, kind: z.enum(['PATIENT_CHARGE', 'PAYER_PAYMENT']), amountCents: cents, createdAt: dateTime })) }),
);
export const ResetResult = response(
  'ResetResult',
  z.strictObject({ status: z.literal('reset'), profile: z.enum(['clean', 'dq-basic']), seed: z.number().int(), patients: z.number().int(), claims: z.number().int() }),
);
