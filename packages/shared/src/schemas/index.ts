// Schemi zod per ogni input RPC di docs/07 (T-05, TC-253). Le chiavi sono i parametri p_* della RPC.
// Il client valida prima di chiamare; il server ricontrolla tutto (07 regola 1).
import { z } from 'zod';

const uuid = z.uuid();
const ts = z.iso.datetime({ offset: true });
const date = z.iso.date();
const coord = z.number().nullable();
const reason = z.string().trim();

// enum di 04
export const expenseCategory = z.enum(['fuel', 'meals', 'hotel', 'taxi', 'parking', 'dog', 'other']);
export const dogStatus = z.enum(['operational', 'training', 'resting', 'injured']);
export const ozMode = z.enum(['confirmed_on_site', 'arrival_corrected']);
export const hoursStatus = z.enum(['out_of_zone', 'open', 'end_requested', 'corrected', 'closed_by_tl', 'clock_skew', 'never_opened']);
export const pushPlatform = z.enum(['ios', 'android', 'web']);

// check_conflicts / save_shift (07)
export const shiftDraftSchema = z.object({
  shift_id: uuid.nullable(),
  project_id: uuid,
  starts_at: ts,
  ends_at: ts,
  requires_k9: z.boolean(),
  assignments: z.array(z.object({ profile_id: uuid, dog_id: uuid.nullable(), is_team_leader: z.boolean() })),
});
export const shiftSaveDraftSchema = shiftDraftSchema.extend({
  is_open_ended: z.boolean(),
  notes: z.string().max(2000).nullable(),
  location_name: z.string().nullable().optional(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  radius_m: z.number().int().positive().nullable().optional(),
  updated_at: ts.nullable(),
});

// azioni della coda (07 regola 3b, D-28): idempotenza, ore del telefono, p_offline
const queued = { p_client_op_id: uuid, p_device_at: ts, p_device_now: ts, p_offline: z.boolean() };
const shiftOp = z.object({ ...queued, p_shift_id: uuid });
const onlyShift = z.object({ p_shift_id: uuid });
const onlyEntry = z.object({ p_time_entry_id: uuid });
const onlyReport = z.object({ p_report_id: uuid });
const onlySwap = z.object({ p_swap_id: uuid });
const onlyLeave = z.object({ p_leave_id: uuid });
const token = z.object({ p_token: z.string().min(1) });

export const rpcSchemas: Record<string, z.ZodObject<z.ZodRawShape>> = {
  // Timbratura
  punch_in: z.object({
    ...queued,
    p_shift_id: uuid,
    p_lat: coord,
    p_lng: coord,
    p_accuracy_m: coord,
    p_confirm_out_of_zone: z.boolean(),
    p_mocked: z.boolean(),
  }),
  start_break: shiftOp,
  end_break: shiftOp,
  request_end: shiftOp,
  cancel_end_request: onlyShift,
  confirm_end: onlyEntry,
  deny_end: onlyEntry,
  resolve_out_of_zone: z.object({ p_time_entry_id: uuid, p_mode: ozMode, p_arrival_at: ts.nullable() }),
  transfer_team_leader: z.object({ p_shift_id: uuid, p_to_profile: uuid }),
  close_service: z.object({ p_shift_id: uuid, p_time_entry_ids: z.array(uuid) }),
  save_service_report: z.object({ p_shift_id: uuid, p_notes: z.string().max(2000) }),
  service_summary: onlyShift,
  my_shift_report: onlyShift,
  shift_history: onlyShift,
  // Pianificazione
  check_conflicts: z.object({ p_draft: shiftDraftSchema }),
  save_shift: z.object({ p_draft: shiftSaveDraftSchema, p_force: z.boolean() }),
  delete_shift: onlyShift,
  set_dog_status: z.object({ p_dog_id: uuid, p_status: dogStatus }),
  // Cambi
  swap_candidates: onlyShift,
  request_swap: z.object({ p_shift_id: uuid, p_to_profile: uuid }),
  respond_swap: z.object({ p_swap_id: uuid, p_accept: z.boolean() }),
  cancel_swap: onlySwap,
  // Ferie (R-50…R-52)
  request_leave: z.object({ p_start: date, p_end: date, p_note: z.string().nullable() }),
  cancel_leave: onlyLeave,
  decide_leave: z.object({ p_leave_id: uuid, p_approve: z.boolean() }),
  revoke_leave: z.object({ p_leave_id: uuid, p_reason: reason.min(5) }),
  // Spese
  add_expense: z.object({
    ...queued,
    p_expense_id: uuid,
    p_category: expenseCategory,
    p_amount_cents: z.number().int().positive(),
    p_vip_advance: z.boolean(),
    p_project_id: uuid.nullable(),
    p_receipt_path: z.string().regex(/^[0-9a-f-]{36}\/\d{4}-\d{2}\/[0-9a-f-]{36}\.jpg$/),
    p_note: z.string().nullable(),
  }),
  delete_expense: z.object({ p_expense_id: uuid }),
  send_expense_report: onlyReport,
  reopen_expense_report: onlyReport,
  decide_expense_report: z.object({
    p_report_id: uuid,
    p_approve: z.boolean(),
    p_approved_expense_ids: z.array(uuid).nullable(),
    p_reason: z.string().nullable(),
  }),
  // Ore
  correct_time_entry: z.object({
    p_time_entry_id: uuid,
    p_clock_in_at: ts,
    p_clock_out_at: ts.nullable(),
    p_clear_out_of_zone: z.boolean(),
    p_reason: reason.min(1),
  }),
  close_month: z.object({ p_month: date }),
  reopen_month: z.object({ p_month: date, p_reason: reason.min(1) }),
  hours_report: z.object({
    p_from: date,
    p_to: date,
    p_profile_id: uuid.nullable(),
    p_project_id: uuid.nullable(),
    p_status: hoursStatus.nullable(),
  }),
  // SOS
  send_sos: z.object({ ...queued, p_lat: coord, p_lng: coord, p_accuracy_m: coord }),
  resolve_sos: z.object({ p_sos_id: uuid, p_reason: z.string().max(500).nullish() }), // D-69 S-6: motivo se non è il proprio
  report_sos: z.object({ p_sos_id: uuid, p_text: z.string().min(5).max(2000) }), // D-69 S-6
  respond_sos: z.object({ p_sos_id: uuid, p_response: z.enum(['accepted', 'declined']) }), // D-69 S-2
  update_sos_position: z.object({ p_sos_id: uuid, p_lat: z.number(), p_lng: z.number(), p_accuracy_m: coord }), // D-69 S-8
  // Notifiche e chat
  mark_notifications_read: z.object({ p_ids: z.array(uuid).nullable(), p_all: z.boolean().nullable() }),
  mark_channel_read: z.object({ p_channel_id: uuid, p_seen: z.boolean() }),
  register_push_token: z.object({ p_token: z.string().min(1), p_platform: pushPlatform, p_web_keys: z.record(z.string(), z.string()).nullable() }),
  unregister_push_token: token,
};

export type RpcName = keyof typeof rpcSchemas;
