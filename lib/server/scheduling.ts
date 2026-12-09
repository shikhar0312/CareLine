import { randomUUID } from "node:crypto";

async function rpc<T>(operation: string, parameters: Record<string, unknown>): Promise<T> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("CareLine scheduling is unavailable");
  const response = await fetch(new URL("/rest/v1/rpc/" + operation, url), {
    method: "POST",
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify(parameters),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("CareLine scheduling is unavailable");
  return response.json();
}

export function findDoctors(specialty?: string) {
  return rpc<{ id: number; name: string; specialty: string }[]>("careline_doctors", {
    p_specialty: specialty?.trim() || null,
  });
}

function assertId(id: number) {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid scheduling identifier");
}

export function listOpenSlots(doctorId: number) {
  assertId(doctorId);
  return rpc<{ id: number; doctor_id: number; starts_at: string }[]>("careline_open_slots", {
    p_doctor: doctorId,
  });
}

type Booking = { status: "confirmed"; reference: string } | { status: "unavailable" | "operation_mismatch" };

export function bookSlot(slotId: number, operationId: string) {
  assertId(slotId);
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(operationId)) {
    throw new Error("Invalid booking operation identifier");
  }
  return rpc<Booking>("careline_book", { p_slot: slotId, p_operation: operationId });
}

export function createVoiceBooking() {
  let offered = new Map<number, { doctor_id: number; starts_at: string }>();
  let pending: { slot: number; operation: string; turn: number } | undefined;
  let saved: Booking | undefined;
  async function availability(specialty?: string) {
    const doctors = await findDoctors(specialty);
    const schedules = await Promise.all(doctors.map(async doctor => ({
      ...doctor, slots: await listOpenSlots(doctor.id),
    })));
    offered = new Map(schedules.flatMap(d => d.slots.map(s => [s.id, s] as const)));
    pending = undefined;
    return schedules;
  }
  return async (name: string, args: Record<string, unknown>, turn: number) => {
    if (saved) return saved;
    if (name === "availability") {
      const specialty = args.specialty;
      if (specialty !== undefined && typeof specialty !== "string") return {status:"invalid_specialty"};
      return availability(specialty);
    }
    const slot = args.slot;
    if (typeof slot !== "number" || !offered.has(slot)) return {status:"choose_offered_slot"};
    if (name === "prepare") {
      pending = {slot, operation: randomUUID(), turn};
      return {status:"ask_for_confirmation", ...offered.get(slot)};
    }
    if (name !== "confirm" || pending?.slot !== slot || turn <= pending.turn) {
      return {status:"need_verbal_confirmation"};
    }
    const result = await bookSlot(slot, pending.operation);
    if (result.status === "unavailable") return {...result, alternatives: await availability()};
    if (result.status === "confirmed") saved = result;
    return result;
  };
}
