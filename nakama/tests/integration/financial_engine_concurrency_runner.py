#!/usr/bin/env python3
"""Independent HTTP concurrency runner for the isolated Mafia Royale Nakama server."""
import base64
import concurrent.futures
import json
import os
import sys
import time
import urllib.error
import urllib.request

BASE_URL = os.environ.get("MAFIA_NAKAMA_URL", "http://127.0.0.1:17453").rstrip("/")
RPC_URL = BASE_URL + "/v2/rpc/financial_engine_test"
API_KEY = os.environ.get("RUNTIME_HTTP_KEY")
if not API_KEY:
    raise SystemExit("RUNTIME_HTTP_KEY is not exported in this terminal")
AUTH = "Basic " + base64.b64encode((API_KEY + ":").encode()).decode()


def unwrap_response(raw):
    try:
        value = json.loads(raw)
    except Exception:
        return raw
    if isinstance(value, dict) and isinstance(value.get("payload"), str):
        try:
            return json.loads(value["payload"])
        except Exception:
            return value["payload"]
    if isinstance(value, str):
        try:
            return json.loads(value)
        except Exception:
            return value
    return value


def rpc(payload):
    body = json.dumps(json.dumps(payload, separators=(",", ":"))).encode()
    request = urllib.request.Request(
        RPC_URL,
        data=body,
        headers={"Authorization": AUTH, "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return unwrap_response(response.read().decode())
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode(errors="replace")
        raise RuntimeError("HTTP %s: %s" % (exc.code, detail))


def worker(run_id, worker_action, operation_id, amount=None, outcome=None, retry_busy=True):
    payload = {
        "action": "concurrency_worker",
        "runId": run_id,
        "workerAction": worker_action,
        "operationId": operation_id,
        "amount": amount,
        "outcome": outcome,
    }
    attempts = 8 if retry_busy else 1
    for attempt in range(attempts):
        try:
            return rpc(payload)
        except Exception as exc:
            message = str(exc)
            busy = "busy" in message.lower() or "WALLET_LOCK_BUSY" in message
            if not (retry_busy and busy and attempt + 1 < attempts):
                return {"ok": False, "error": message}
            time.sleep(0.04 * (attempt + 1))
    return {"ok": False, "error": "retry limit reached"}


def parallel(items, function):
    def guarded(item):
        try:
            return function(item)
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    with concurrent.futures.ThreadPoolExecutor(max_workers=len(items) or 1) as pool:
        futures = [pool.submit(guarded, item) for item in items]
        return [future.result() for future in futures]


def require_ok(result, label):
    if not isinstance(result, dict) or not result.get("ok"):
        raise RuntimeError("%s failed: %s" % (label, json.dumps(result, ensure_ascii=False)))


def main():
    report = {"server": BASE_URL, "scenarios": []}
    prepared = rpc({"action": "concurrency_prepare"})
    require_ok(prepared, "prepare")
    run_id = prepared["run"]["runId"]
    report["runId"] = run_id

    # C01: ten independent operation IDs, all must credit once.
    c01 = ["cct-%s-c01-%02d" % (run_id, i) for i in range(10)]
    r01 = parallel(c01, lambda op: worker(run_id, "credit_personal", op, 1))
    ok01 = sum(1 for item in r01 if isinstance(item, dict) and item.get("ok"))
    c01_status = rpc({"action": "concurrency_status", "runId": run_id})
    require_ok(c01_status, "C01 status")
    if c01_status["wallet"]["personalCoins"] != 10:
        raise RuntimeError("C01 wallet total is not exactly 10 personal coins")
    report["scenarios"].append({"id": "C01", "successes": ok01, "expected": 10, "wallet": c01_status["wallet"], "responses": r01})
    if ok01 != 10:
        raise RuntimeError("C01 did not produce ten successful unique credits")

    # C02: ten independent requests with one identical id and payload.
    same_id = "cct-%s-c02-same" % run_id
    r02 = parallel(list(range(10)), lambda _: worker(run_id, "credit_personal", same_id, 5))
    ok02 = sum(1 for item in r02 if isinstance(item, dict) and item.get("ok"))
    require_ok(rpc({"action": "concurrency_worker", "runId": run_id, "workerAction": "inspect", "operationId": same_id, "amount": None, "outcome": None}), "C02 inspect")
    c02_status = rpc({"action": "concurrency_status", "runId": run_id})
    require_ok(c02_status, "C02 status")
    if c02_status["wallet"]["personalCoins"] != 15:
        raise RuntimeError("C02 did not apply the repeated idempotent credit exactly once")
    report["scenarios"].append({"id": "C02", "successfulResponses": ok02, "wallet": c02_status["wallet"], "responses": r02})
    if ok02 != 10:
        raise RuntimeError("C02 did not return ten successful idempotent responses")

    # C03: 50 coins are seeded, then ten distinct 10-coin spends compete.
    seed_id = "cct-%s-c03-seed" % run_id
    require_ok(worker(run_id, "credit_personal", seed_id, 50), "C03 seed")
    c03_ids = ["cct-%s-c03-%02d" % (run_id, i) for i in range(10)]
    r03 = parallel(c03_ids, lambda op: worker(run_id, "spend", op, 10))
    successful_spends = []
    insufficient = 0
    for op, result in zip(c03_ids, r03):
        if isinstance(result, dict) and result.get("ok"):
            successful_spends.append(op)
        elif "Insufficient coin balance" in str(result):
            insufficient += 1
    for op in successful_spends:
        recovery = worker(run_id, "recover", op, None, "fulfilled")
        require_ok(recovery, "C03 recovery " + op)
    c03_status = rpc({"action": "concurrency_status", "runId": run_id})
    require_ok(c03_status, "C03 status")
    if c03_status["wallet"]["personalCoins"] != 15:
        raise RuntimeError("C03 wallet balance is incorrect after competing spends")
    report["scenarios"].append({"id": "C03", "successfulSpends": len(successful_spends), "insufficient": insufficient, "wallet": c03_status["wallet"], "responses": r03})
    if len(successful_spends) != 5 or insufficient != 5:
        raise RuntimeError("C03 expected exactly five 10-coin spends and five insufficient-balance rejections")

    # C04: same operation ID, different amounts. Exactly one request shape may win.
    conflict_id = "cct-%s-c04-conflict" % run_id
    amounts = list(range(1, 11))
    r04 = parallel(amounts, lambda amount: worker(run_id, "credit_personal", conflict_id, amount))
    inspected = worker(run_id, "inspect", conflict_id, None, None)
    require_ok(inspected, "C04 inspect")
    winning_amount = inspected["operation"]["amount"]
    c04_winners = sum(1 for item in r04 if isinstance(item, dict) and item.get("ok"))
    if c04_winners != 1:
        raise RuntimeError("C04 expected exactly one accepted request, got %d" % c04_winners)
    spend_conflict = worker(run_id, "spend", "cct-%s-c04-clean" % run_id, winning_amount)
    require_ok(spend_conflict, "C04 balance neutralization spend")
    require_ok(worker(run_id, "recover", "cct-%s-c04-clean" % run_id, None, "fulfilled"), "C04 balance neutralization recovery")
    c04_status = rpc({"action": "concurrency_status", "runId": run_id})
    require_ok(c04_status, "C04 status")
    if c04_status["wallet"]["personalCoins"] != 15:
        raise RuntimeError("C04 did not neutralize the single accepted conflicting credit")
    report["scenarios"].append({"id": "C04", "winningAmount": winning_amount, "wallet": c04_status["wallet"], "responses": r04})

    # C05: two independent claims race for one expired storage lock version.
    seeded = rpc({"action": "concurrency_lock_seed", "runId": run_id, "leaseOffsetMs": -1000})
    require_ok(seeded, "C05 seed")
    claims = parallel([0, 1], lambda _: rpc({"action": "concurrency_lock_cas", "runId": run_id, "mode": "claim", "expectedToken": None}))
    winners = [item for item in claims if isinstance(item, dict) and item.get("ok")]
    if len(winners) != 1:
        raise RuntimeError("C05 expected exactly one storage-CAS claimant; got %d" % len(winners))
    require_ok(rpc({"action": "concurrency_lock_cas", "runId": run_id, "mode": "clear", "expectedToken": winners[0]["token"]}), "C05 clear")
    report["scenarios"].append({"id": "C05", "storageCasWinnerCount": len(winners), "responses": claims, "note": "Storage-CAS lock acquisition semantics; does not directly invoke private engine acquireLock"})

    # C06: race a renewal against takeover at the lease-expiry boundary.
    seeded = rpc({"action": "concurrency_lock_seed", "runId": run_id, "leaseOffsetMs": 3000})
    require_ok(seeded, "C06 seed")
    seed_token = seeded["token"]
    time.sleep(2.50)
    race = parallel(["renew", "takeover"], lambda mode: rpc({
        "action": "concurrency_lock_cas",
        "runId": run_id,
        "mode": mode,
        "expectedToken": seed_token,
    }))
    lock_winners = [item for item in race if isinstance(item, dict) and item.get("ok")]
    if len(lock_winners) != 1:
        raise RuntimeError("C06 expected one storage-CAS winner at the lease boundary; got %d" % len(lock_winners))
    winner_token = lock_winners[0].get("token", seed_token)
    require_ok(rpc({"action": "concurrency_lock_cas", "runId": run_id, "mode": "clear", "expectedToken": winner_token}), "C06 clear")
    report["scenarios"].append({"id": "C06", "storageCasWinnerCount": len(lock_winners), "responses": race, "note": "Storage-CAS semantics only; not a direct invocation of private engine renewLock"})

    # C07: two independent recovery outcomes race for one pending spend.
    c07_id = "cct-%s-c07-recovery" % run_id
    require_ok(worker(run_id, "spend", c07_id, 5), "C07 seed spend")
    outcomes = parallel(["fulfilled", "failed"], lambda outcome: worker(run_id, "recover", c07_id, None, outcome))
    final_op = worker(run_id, "inspect", c07_id, None, None)
    require_ok(final_op, "C07 inspect")
    if final_op["operation"]["status"] not in ("fulfilled", "refunded"):
        raise RuntimeError("C07 did not reach a terminal operation state")
    c07_status = rpc({"action": "concurrency_status", "runId": run_id})
    require_ok(c07_status, "C07 status")
    expected_after_recovery = 10 if final_op["operation"]["status"] == "fulfilled" else 15
    if c07_status["wallet"]["personalCoins"] != expected_after_recovery:
        raise RuntimeError("C07 wallet balance does not match the single winning recovery transition")
    report["scenarios"].append({"id": "C07", "finalStatus": final_op["operation"]["status"], "wallet": c07_status["wallet"], "responses": outcomes})

    finished = rpc({"action": "concurrency_finish", "runId": run_id})
    require_ok(finished, "finish and wallet restoration")
    report["final"] = finished
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("CONCURRENCY TEST STOPPED: " + str(exc), file=sys.stderr)
        sys.exit(1)
