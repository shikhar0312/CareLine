"""Run against a migrated, seeded demo database using psql or local Docker."""
import json
import os
import subprocess
import uuid
from concurrent.futures import ThreadPoolExecutor

container = os.environ.get("CARELINE_DB_CONTAINER")
command = ["docker", "exec", container, "psql", "-U", "postgres"] if container else ["psql"]
command += ["-XqAt", "-v", "ON_ERROR_STOP=1", "-c"]


def sql(statement):
    return subprocess.check_output(command + [statement], text=True).strip()


def book(slot, operation):
    return json.loads(sql(f"select public.careline_book({slot}, '{operation}')"))


assert sql("select count(distinct specialty) from public.careline_doctors()") == "5"
assert sql("select count(*) from public.careline_doctors('Cardiology')") == "1"
assert sql("select has_function_privilege('anon','public.careline_book(bigint,uuid)','execute')") == "f"
slot = int(sql("insert into careline.slots (doctor_id, starts_at) values "
               "(1, clock_timestamp() + interval '30 days') returning id"))
try:
    visible = f"select count(*) from public.careline_open_slots(1) where id = {slot}"
    assert sql(visible) == "1"
    requests = [uuid.uuid4(), uuid.uuid4()]
    with ThreadPoolExecutor(max_workers=2) as workers:
        results = list(workers.map(lambda key: book(slot, key), requests))
    assert sorted(item["status"] for item in results) == ["confirmed", "unavailable"]
    winner = next(i for i, item in enumerate(results) if item["status"] == "confirmed")
    assert book(slot, requests[winner]) == results[winner]
    assert sql(visible) == "0"
    print("Passed doctor lookup, access, availability, competing bookings and retry.")
finally:
    sql(f"begin; delete from careline.bookings where slot_id = {slot}; "
        f"delete from careline.slots where id = {slot}; commit;")
