import "server-only";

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
