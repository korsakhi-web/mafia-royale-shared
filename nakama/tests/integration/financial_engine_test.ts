namespace MafiaRoyale.FinanceTest {
  const TEST_USER_ID = "7f623c56-5fe3-4e70-a433-4eb6fc4ff1bf";
  const RUN_COLLECTION = "mafia_royale_financial_test_runs";
  const LOCK_COLLECTION = "mafia_royale_financial_test_locks";
  const RUN_KEY = "financial_engine_integration_v1";
  const SCHEMA_VERSION = 1;
  const LOCK_LEASE_MS = 600000;

  type TestStatus = "running" | "interrupted" | "blocked" | "completed" | "failed";
  type ScenarioStatus = "passed" | "failed" | "unknown";

  interface TestBalance {
    personalCoins: number;
    giftCoins: number;
    totalGems: number;
  }

  interface ScenarioResult {
    scenario: string;
    status: ScenarioStatus;
    operationId: string;
    message: string;
  }

  interface TestRun {
    testRunId: string;
    testUserId: string;
    status: TestStatus;
    currentScenario: string | null;
    completedScenarios: string[];
    results: ScenarioResult[];
    initialBalance: TestBalance;
    finalBalance: TestBalance | null;
    error: string | null;
    createdAt: number;
    updatedAt: number;
    schemaVersion: number;
  }

  interface Stored<T> {
    value: T;
    version: string;
  }

  interface TestLock {
    ownerToken: string;
    expiresAt: number;
    schemaVersion: number;
  }

  function fail(message: string): never {
    throw new Error("TEST_ASSERTION_FAILED: " + message);
  }

  function assertEqual(actual: number | string | boolean, expected: number | string | boolean, label: string): void {
    if (actual !== expected) {
      fail(label + ": expected " + expected + ", got " + actual);
    }
  }

  function readOne<T>(nk: nkruntime.Nakama, collection: string, key: string): Stored<T> | null {
    var objects = nk.storageRead([{ collection: collection, key: key, userId: TEST_USER_ID }]);
    if (!objects || objects.length === 0) return null;
    if (objects.length !== 1 || typeof objects[0].version !== "string" || objects[0].version.length === 0) {
      throw new Error("Invalid test storage response: " + collection);
    }
    return { value: objects[0].value as T, version: objects[0].version };
  }

  function writeOne<T extends { [key: string]: any }>(nk: nkruntime.Nakama, collection: string, key: string, value: T, version: string): string {
    var acks = nk.storageWrite([{
      collection: collection,
      key: key,
      userId: TEST_USER_ID,
      value: value,
      version: version,
      permissionRead: 0,
      permissionWrite: 0
    }]);
    if (!acks || acks.length !== 1 || typeof acks[0].version !== "string" || acks[0].version.length === 0) {
      throw new Error("Test storage write was not acknowledged: " + collection);
    }
    return acks[0].version;
  }

  function acquireTestLock(nk: nkruntime.Nakama): { token: string; version: string } {
    var current = readOne<TestLock>(nk, LOCK_COLLECTION, RUN_KEY);
    var now = Date.now();
    if (current && current.value && current.value.expiresAt > now) {
      throw new Error("TEST_ALREADY_RUNNING");
    }
    var token = nk.uuidv4();
    var lock: TestLock = { ownerToken: token, expiresAt: now + LOCK_LEASE_MS, schemaVersion: SCHEMA_VERSION };
    try {
      var version = writeOne(nk, LOCK_COLLECTION, RUN_KEY, lock, current ? current.version : "*");
      return { token: token, version: version };
    } catch (error) {
      throw new Error("TEST_ALREADY_RUNNING: lock CAS conflict");
    }
  }

  function renewTestLock(nk: nkruntime.Nakama, lock: { token: string; version: string }): void {
    var current = readOne<TestLock>(nk, LOCK_COLLECTION, RUN_KEY);
    if (!current || current.value.ownerToken !== lock.token || current.version !== lock.version) {
      throw new Error("Test lock ownership or CAS version changed");
    }
    lock.version = writeOne(nk, LOCK_COLLECTION, RUN_KEY, {
      ownerToken: lock.token,
      expiresAt: Date.now() + LOCK_LEASE_MS,
      schemaVersion: SCHEMA_VERSION
    }, current.version);
  }

  function releaseTestLock(nk: nkruntime.Nakama, lock: { token: string; version: string }): void {
    try {
      var current = readOne<TestLock>(nk, LOCK_COLLECTION, RUN_KEY);
      if (!current || current.value.ownerToken !== lock.token) return;
      writeOne(nk, LOCK_COLLECTION, RUN_KEY, {
        ownerToken: "",
        expiresAt: 0,
        schemaVersion: SCHEMA_VERSION
      }, current.version);
    } catch (ignored) {
      // The lease expires automatically; do not hide the test result.
    }
  }

  function readRun(nk: nkruntime.Nakama): Stored<TestRun> | null {
    return readOne<TestRun>(nk, RUN_COLLECTION, RUN_KEY);
  }

  function saveRun(nk: nkruntime.Nakama, run: TestRun, version: string): string {
    run.updatedAt = Date.now();
    return writeOne(nk, RUN_COLLECTION, RUN_KEY, run, version);
  }

  function getBalance(nk: nkruntime.Nakama): TestBalance {
    var wallet = MafiaRoyale.Wallet.getWallet(nk, TEST_USER_ID);
    return {
      personalCoins: wallet.personalCoins,
      giftCoins: wallet.giftCoins,
      totalGems: wallet.totalGems
    };
  }

  function assertBalance(nk: nkruntime.Nakama, expected: TestBalance, label: string): void {
    var actual = getBalance(nk);
    assertEqual(actual.personalCoins, expected.personalCoins, label + ".personalCoins");
    assertEqual(actual.giftCoins, expected.giftCoins, label + ".giftCoins");
    assertEqual(actual.totalGems, expected.totalGems, label + ".totalGems");
  }

  function operationId(runId: string, scenario: string): string {
    return "wft-" + runId + "-" + scenario;
  }

  function recordScenario(nk: nkruntime.Nakama, stored: Stored<TestRun>, lock: { token: string; version: string }, name: string, opId: string, fn: () => string): Stored<TestRun> {
    renewTestLock(nk, lock);
    var run = stored.value;
    run.status = "running";
    run.currentScenario = name;
    run.error = null;
    var version = saveRun(nk, run, stored.version);
    try {
      var message = fn();
      run.completedScenarios.push(name);
      run.results.push({ scenario: name, status: "passed", operationId: opId, message: message });
      run.currentScenario = null;
      version = saveRun(nk, run, version);
      return { value: run, version: version };
    } catch (error) {
      var messageText = String(error);
      var assertionFailure = messageText.indexOf("TEST_ASSERTION_FAILED:") === 0;
      run.status = assertionFailure ? "failed" : "interrupted";
      run.error = messageText;
      run.results.push({ scenario: name, status: assertionFailure ? "failed" : "unknown", operationId: opId, message: messageText });
      try { saveRun(nk, run, version); } catch (ignored) {}
      throw error;
    }
  }

  function executeSuite(nk: nkruntime.Nakama, stored: Stored<TestRun>, lock: { token: string; version: string }): Stored<TestRun> {
    var run = stored.value;
    var v = stored.version;
    var id: (name: string) => string = function (name: string): string { return operationId(run.testRunId, name); };
    var result: Stored<TestRun> = { value: run, version: v };

    if (run.completedScenarios.indexOf("credit_personal") === -1) result = recordScenario(nk, result, lock, "credit_personal", id("credit_personal"), function () {
      var op = MafiaRoyale.Finance.FinancialEngine.creditPersonalCoins(nk, TEST_USER_ID, 200, id("credit_personal"));
      assertEqual(op.status, "fulfilled", "personal credit status");
      assertBalance(nk, { personalCoins: 200, giftCoins: 0, totalGems: 0 }, "personal credit");
      return "200 personal coins credited";
    });

    if (run.completedScenarios.indexOf("credit_gift") === -1) result = recordScenario(nk, result, lock, "credit_gift", id("credit_gift"), function () {
      var op = MafiaRoyale.Finance.FinancialEngine.creditGiftCoins(nk, TEST_USER_ID, 100, id("credit_gift"));
      assertEqual(op.status, "fulfilled", "gift credit status");
      assertBalance(nk, { personalCoins: 200, giftCoins: 100, totalGems: 0 }, "gift credit");
      return "100 gift coins credited";
    });

    if (run.completedScenarios.indexOf("credit_gems") === -1) result = recordScenario(nk, result, lock, "credit_gems", id("credit_gems"), function () {
      var op = MafiaRoyale.Finance.FinancialEngine.creditGems(nk, TEST_USER_ID, 1, id("credit_gems"));
      assertEqual(op.status, "fulfilled", "gem credit status");
      assertBalance(nk, { personalCoins: 200, giftCoins: 100, totalGems: 1 }, "gem credit");
      return "1 test gem credited; it will remain in the test wallet";
    });

    if (run.completedScenarios.indexOf("gift_first_spend") === -1) result = recordScenario(nk, result, lock, "gift_first_spend", id("gift_first_spend"), function () {
      var op = MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, TEST_USER_ID, 150, id("gift_first_spend"));
      if (op.status !== "pending" && op.status !== "fulfilled") fail("gift-first spend unexpected status: " + op.status);
      assertEqual(op.giftDebited, 100, "gift-first gift debit");
      assertEqual(op.personalDebited, 50, "gift-first personal debit");
      var resolved = MafiaRoyale.Finance.Recovery.resolve(nk, TEST_USER_ID, id("gift_first_spend"), function () { return "fulfilled"; });
      assertEqual(resolved.status, "fulfilled", "spend recovery status");
      assertBalance(nk, { personalCoins: 150, giftCoins: 0, totalGems: 1 }, "gift-first spend");
      return "150 spent: 100 gift coins before 50 personal coins";
    });

    if (run.completedScenarios.indexOf("insufficient_balance") === -1) result = recordScenario(nk, result, lock, "insufficient_balance", id("insufficient_balance"), function () {
      var before = getBalance(nk);
      var rejected = false;
      try { MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, TEST_USER_ID, 999999, id("insufficient_balance")); }
      catch (error) { rejected = String(error).indexOf("Insufficient coin balance") !== -1; }
      assertEqual(rejected, true, "insufficient balance rejection");
      assertBalance(nk, before, "insufficient balance no-change");
      return "insufficient spend rejected without changing the wallet";
    });

    if (run.completedScenarios.indexOf("idempotent_credit") === -1) result = recordScenario(nk, result, lock, "idempotent_credit", id("idempotent_credit"), function () {
      var first = MafiaRoyale.Finance.FinancialEngine.creditPersonalCoins(nk, TEST_USER_ID, 25, id("idempotent_credit"));
      var second = MafiaRoyale.Finance.FinancialEngine.creditPersonalCoins(nk, TEST_USER_ID, 25, id("idempotent_credit"));
      assertEqual(first.operationId, second.operationId, "idempotent operation id");
      assertBalance(nk, { personalCoins: 175, giftCoins: 0, totalGems: 1 }, "idempotent credit");
      return "repeated identical credit applied once";
    });

    if (run.completedScenarios.indexOf("idempotency_conflict") === -1) result = recordScenario(nk, result, lock, "idempotency_conflict", id("idempotency_conflict"), function () {
      var rejected = false;
      try { MafiaRoyale.Finance.FinancialEngine.creditPersonalCoins(nk, TEST_USER_ID, 26, id("idempotent_credit")); }
      catch (error) { rejected = String(error).indexOf("another request") !== -1; }
      assertEqual(rejected, true, "same operation ID different amount rejection");
      assertBalance(nk, { personalCoins: 175, giftCoins: 0, totalGems: 1 }, "idempotency conflict no-change");
      return "same operation ID with a different amount rejected";
    });

    if (run.completedScenarios.indexOf("recovery_fulfilled") === -1) result = recordScenario(nk, result, lock, "recovery_fulfilled", id("recovery_fulfilled"), function () {
      var op = MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, TEST_USER_ID, 10, id("recovery_fulfilled"));
      if (op.status !== "pending" && op.status !== "fulfilled") fail("fulfilled recovery unexpected status: " + op.status);
      var resolved = MafiaRoyale.Finance.Recovery.resolve(nk, TEST_USER_ID, id("recovery_fulfilled"), function () { return "fulfilled"; });
      assertEqual(resolved.status, "fulfilled", "fulfilled recovery final status");
      assertBalance(nk, { personalCoins: 165, giftCoins: 0, totalGems: 1 }, "fulfilled recovery");
      return "pending spend transitioned to fulfilled without refund";
    });

    if (run.completedScenarios.indexOf("recovery_refund") === -1) result = recordScenario(nk, result, lock, "recovery_refund", id("recovery_refund"), function () {
      var op = MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, TEST_USER_ID, 20, id("recovery_refund"));
      if (op.status !== "pending" && op.status !== "refunded") fail("refund recovery unexpected status: " + op.status);
      var resolved = MafiaRoyale.Finance.Recovery.resolve(nk, TEST_USER_ID, id("recovery_refund"), function () { return "failed"; });
      assertEqual(resolved.status, "refunded", "refund recovery final status");
      assertBalance(nk, { personalCoins: 165, giftCoins: 0, totalGems: 1 }, "verified refund");
      return "verified failed spend refunded exactly 20 personal coins";
    });

    if (run.completedScenarios.indexOf("recovery_unknown") === -1) result = recordScenario(nk, result, lock, "recovery_unknown", id("recovery_unknown"), function () {
      var op = MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, TEST_USER_ID, 15, id("recovery_unknown"));
      if (op.status !== "pending" && op.status !== "unknown" && op.status !== "fulfilled") fail("unknown recovery unexpected status: " + op.status);
      var unresolved = MafiaRoyale.Finance.Recovery.resolve(nk, TEST_USER_ID, id("recovery_unknown"), function () { return "unknown"; });
      assertEqual(unresolved.status, "unknown", "unknown recovery status");
      assertBalance(nk, { personalCoins: 150, giftCoins: 0, totalGems: 1 }, "unknown no-refund");
      return "unknown outcome retained debit; no automatic refund";
    });

    if (run.completedScenarios.indexOf("list_unresolved") === -1) result = recordScenario(nk, result, lock, "list_unresolved", id("recovery_unknown"), function () {
      var page = MafiaRoyale.Finance.Recovery.listUnresolved(nk, TEST_USER_ID);
      var found = false;
      for (var i = 0; i < page.operations.length; i++) {
        if (page.operations[i].operationId === id("recovery_unknown") && page.operations[i].status === "unknown") found = true;
      }
      if (!found) {
        var operationObjects = nk.storageRead([{
          collection: "mafia_royale_financial_operations",
          key: id("recovery_unknown"),
          userId: TEST_USER_ID
        }]);
        var prior = operationObjects && operationObjects.length === 1
          ? operationObjects[0].value as MafiaRoyale.Finance.FinancialOperation
          : null;
        if (!prior || prior.status !== "fulfilled") {
          fail("unknown operation does not appear in unresolved list");
        }
        return "unknown operation was previously observed unresolved and explicitly finalized as fulfilled";
      }
      var resolved = MafiaRoyale.Finance.Recovery.resolve(nk, TEST_USER_ID, id("recovery_unknown"), function () { return "fulfilled"; });
      assertEqual(resolved.status, "fulfilled", "unknown cleanup resolution");
      return "unknown operation appeared in unresolved list, then was explicitly resolved as fulfilled";
    });

    if (run.completedScenarios.indexOf("cleanup_coin_balance") === -1) result = recordScenario(nk, result, lock, "cleanup_coin_balance", id("cleanup_coin_balance"), function () {
      var op = MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, TEST_USER_ID, 150, id("cleanup_coin_balance"));
      if (op.status !== "pending" && op.status !== "fulfilled") fail("cleanup spend unexpected status: " + op.status);
      var resolved = MafiaRoyale.Finance.Recovery.resolve(nk, TEST_USER_ID, id("cleanup_coin_balance"), function () { return "fulfilled"; });
      assertEqual(resolved.status, "fulfilled", "cleanup spend final status");
      assertBalance(nk, { personalCoins: 0, giftCoins: 0, totalGems: 1 }, "final test balance");
      return "test coin balance returned to zero; one test gem remains";
    });

    run.status = "completed";
    run.currentScenario = null;
    run.finalBalance = getBalance(nk);
    run.error = null;
    v = saveRun(nk, run, result.version);
    return { value: run, version: v };
  }

  export function rpcFinancialEngineTest(
    ctx: nkruntime.Context,
    logger: nkruntime.Logger,
    nk: nkruntime.Nakama,
    payload: string
  ): string {
    if (ctx.userId) throw new Error("Server-to-server calls only");

    var request: { action?: unknown };
    try { request = JSON.parse(payload || "{}"); }
    catch (error) { throw new Error("Invalid test request"); }

    if (typeof request.action === "string" && request.action.indexOf("concurrency_") === 0) {
      return rpcFinancialEngineConcurrencyTest(ctx, logger, nk, payload);
    }

    if (Object.keys(request).length !== 1 || (request.action !== "run_all" && request.action !== "get_status")) {
      throw new Error("Only run_all and get_status actions are accepted");
    }

    if (request.action === "get_status") {
      var status = readRun(nk);
      return JSON.stringify({ ok: true, run: status ? status.value : null });
    }

    var lock = acquireTestLock(nk);
    try {
      var stored = readRun(nk);
      if (stored && stored.value.status === "completed") {
        return JSON.stringify({ ok: true, run: stored.value, alreadyCompleted: true });
      }

      if (!stored) {
        var existingOperations = nk.storageList(
          TEST_USER_ID,
          "mafia_royale_financial_operations",
          1
        );

        if (!existingOperations || !existingOperations.objects) {
          throw new Error("Could not verify test account financial history");
        }

        if (
          existingOperations.objects.length > 0 ||
          (existingOperations.cursor && existingOperations.cursor.length > 0)
        ) {
          throw new Error(
            "Test account already has financial operation history; refusing to run."
          );
        }

        var initial = getBalance(nk);
        if (initial.personalCoins !== 0 || initial.giftCoins !== 0 || initial.totalGems !== 0) {
          throw new Error("Test wallet must start empty; no financial operation was executed");
        }
        var runId = nk.uuidv4();
        var run: TestRun = {
          testRunId: runId,
          testUserId: TEST_USER_ID,
          status: "running",
          currentScenario: null,
          completedScenarios: [],
          results: [],
          initialBalance: initial,
          finalBalance: null,
          error: null,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          schemaVersion: SCHEMA_VERSION
        };
        var version = writeOne(nk, RUN_COLLECTION, RUN_KEY, run, "*");
        stored = { value: run, version: version };
      }

      if (stored.value.status === "blocked" || stored.value.status === "failed") {
        throw new Error("Test run is blocked or failed; inspect get_status before retrying");
      }

      var completed = executeSuite(nk, stored, lock);
      return JSON.stringify({ ok: true, run: completed.value });
    } finally {
      releaseTestLock(nk, lock);
    }
  }
}

namespace MafiaRoyale.FinanceTest {
  const CONCURRENCY_TEST_USER_ID = "7f623c56-5fe3-4e70-a433-4eb6fc4ff1bf";
  const CONCURRENCY_RUN_COLLECTION = "mafia_royale_financial_concurrency_runs";
  const CONCURRENCY_RUN_KEY = "active";
  const CONCURRENCY_WALLET_COLLECTION = "mafia_royale_coin_wallets";
  const CONCURRENCY_OPERATION_COLLECTION = "mafia_royale_financial_operations";
  const CONCURRENCY_LOCK_COLLECTION = "mafia_royale_wallet_locks";
  const CONCURRENCY_SCHEMA_VERSION = 1;
  const CONCURRENCY_LOCK_LEASE_MS = 30000;

  interface ConcurrencyBalance {
    personalCoins: number;
    giftCoins: number;
    totalGems: number;
  }

  interface ConcurrencyRun {
    runId: string;
    status: "running" | "completed";
    initialBalance: ConcurrencyBalance;
    startedAt: number;
    finishedAt: number | null;
    cleanupOperationId: string | null;
    schemaVersion: number;
  }

  interface ConcurrencyStored<T> {
    value: T;
    version: string;
  }

  interface ConcurrencyWalletLock {
    userId: string;
    token: string;
    leaseUntil: number;
    schemaVersion: number;
  }

  function concurrencyReadOne<T>(
    nk: nkruntime.Nakama,
    collection: string,
    key: string
  ): ConcurrencyStored<T> | null {
    var objects = nk.storageRead([{ collection: collection, key: key, userId: CONCURRENCY_TEST_USER_ID }]);
    if (!objects || objects.length === 0) return null;
    if (objects.length !== 1 || typeof objects[0].version !== "string" || objects[0].version.length === 0) {
      throw new Error("Invalid concurrency test storage response: " + collection);
    }
    return { value: objects[0].value as T, version: objects[0].version };
  }

  function concurrencyWriteOne<T extends { [key: string]: any }>(
    nk: nkruntime.Nakama,
    collection: string,
    key: string,
    value: T,
    version: string
  ): string {
    var acks = nk.storageWrite([{
      collection: collection,
      key: key,
      userId: CONCURRENCY_TEST_USER_ID,
      value: value,
      version: version,
      permissionRead: 0,
      permissionWrite: 0
    }]);
    if (!acks || acks.length !== 1 || typeof acks[0].version !== "string" || acks[0].version.length === 0) {
      throw new Error("Concurrency test storage write was not acknowledged: " + collection);
    }
    return acks[0].version;
  }

  function concurrencyBalance(nk: nkruntime.Nakama): ConcurrencyBalance {
    var wallet = MafiaRoyale.Wallet.getWallet(nk, CONCURRENCY_TEST_USER_ID);
    return {
      personalCoins: wallet.personalCoins,
      giftCoins: wallet.giftCoins,
      totalGems: wallet.totalGems
    };
  }

  function concurrencyReadRun(nk: nkruntime.Nakama): ConcurrencyStored<ConcurrencyRun> | null {
    return concurrencyReadOne<ConcurrencyRun>(nk, CONCURRENCY_RUN_COLLECTION, CONCURRENCY_RUN_KEY);
  }

  function concurrencyRequireRun(nk: nkruntime.Nakama, runId: unknown): ConcurrencyStored<ConcurrencyRun> {
    var stored = concurrencyReadRun(nk);
    if (!stored || stored.value.schemaVersion !== CONCURRENCY_SCHEMA_VERSION || stored.value.status !== "running") {
      throw new Error("No active financial concurrency test run");
    }
    if (typeof runId !== "string" || runId !== stored.value.runId) {
      throw new Error("Concurrency test run ID mismatch");
    }
    return stored;
  }

  function concurrencyValidateOperationId(runId: string, operationId: unknown): string {
    if (typeof operationId !== "string" || operationId.length < 8 || operationId.length > 128 || operationId.indexOf("cct-" + runId + "-") !== 0) {
      throw new Error("Invalid concurrency operation ID or run prefix");
    }
    return operationId;
  }

  function concurrencyOperation(nk: nkruntime.Nakama, operationId: string): MafiaRoyale.Finance.FinancialOperation | null {
    var stored = concurrencyReadOne<MafiaRoyale.Finance.FinancialOperation>(nk, CONCURRENCY_OPERATION_COLLECTION, operationId);
    return stored ? stored.value : null;
  }

  function concurrencyLockRead(nk: nkruntime.Nakama): ConcurrencyStored<ConcurrencyWalletLock> | null {
    return concurrencyReadOne<ConcurrencyWalletLock>(nk, CONCURRENCY_LOCK_COLLECTION, CONCURRENCY_TEST_USER_ID);
  }

  function concurrencyLockSeed(nk: nkruntime.Nakama, runId: string, leaseOffsetMs: number): string {
    var current = concurrencyLockRead(nk);
    if (current && current.value && current.value.token && current.value.leaseUntil > Date.now()) {
      throw new Error("Cannot seed concurrency lock while a wallet lock is active");
    }
    var token = "cct-seed-" + runId;
    var value: ConcurrencyWalletLock = {
      userId: CONCURRENCY_TEST_USER_ID,
      token: token,
      leaseUntil: Date.now() + leaseOffsetMs,
      schemaVersion: CONCURRENCY_SCHEMA_VERSION
    };
    concurrencyWriteOne(nk, CONCURRENCY_LOCK_COLLECTION, CONCURRENCY_TEST_USER_ID, value, current ? current.version : "*");
    return token;
  }

  function concurrencyLockCas(nk: nkruntime.Nakama, mode: string, expectedToken: unknown): any {
    var current = concurrencyLockRead(nk);
    if (!current || !current.value || current.value.userId !== CONCURRENCY_TEST_USER_ID || current.value.schemaVersion !== CONCURRENCY_SCHEMA_VERSION) {
      throw new Error("Wallet lock record is missing or invalid");
    }
    var now = Date.now();
    if (mode === "claim" || mode === "takeover") {
      if (current.value.leaseUntil > now) {
        throw new Error("WALLET_LOCK_BUSY");
      }
      var token = nk.uuidv4();
      var claimed: ConcurrencyWalletLock = {
        userId: CONCURRENCY_TEST_USER_ID,
        token: token,
        leaseUntil: now + CONCURRENCY_LOCK_LEASE_MS,
        schemaVersion: CONCURRENCY_SCHEMA_VERSION
      };
      var version = concurrencyWriteOne(nk, CONCURRENCY_LOCK_COLLECTION, CONCURRENCY_TEST_USER_ID, claimed, current.version);
      return { ok: true, mode: mode, token: token, version: version, leaseUntil: claimed.leaseUntil };
    }
    if (mode === "renew") {
      if (typeof expectedToken !== "string" || current.value.token !== expectedToken || current.value.leaseUntil <= now) {
        throw new Error("WALLET_LOCK_NOT_OWNED_OR_EXPIRED");
      }
      var renewed: ConcurrencyWalletLock = {
        userId: CONCURRENCY_TEST_USER_ID,
        token: current.value.token,
        leaseUntil: now + CONCURRENCY_LOCK_LEASE_MS,
        schemaVersion: CONCURRENCY_SCHEMA_VERSION
      };
      var renewedVersion = concurrencyWriteOne(nk, CONCURRENCY_LOCK_COLLECTION, CONCURRENCY_TEST_USER_ID, renewed, current.version);
      return { ok: true, mode: mode, token: renewed.token, version: renewedVersion, leaseUntil: renewed.leaseUntil };
    }
    if (mode === "clear") {
      if (typeof expectedToken !== "string" || current.value.token !== expectedToken) {
        throw new Error("WALLET_LOCK_NOT_OWNED");
      }
      var cleared: ConcurrencyWalletLock = {
        userId: CONCURRENCY_TEST_USER_ID,
        token: "",
        leaseUntil: 0,
        schemaVersion: CONCURRENCY_SCHEMA_VERSION
      };
      var clearedVersion = concurrencyWriteOne(nk, CONCURRENCY_LOCK_COLLECTION, CONCURRENCY_TEST_USER_ID, cleared, current.version);
      return { ok: true, mode: mode, version: clearedVersion };
    }
    throw new Error("Unsupported concurrency lock mode");
  }

  export function rpcFinancialEngineConcurrencyTest(
    ctx: nkruntime.Context,
    logger: nkruntime.Logger,
    nk: nkruntime.Nakama,
    payload: string
  ): string {
    if (ctx.userId) throw new Error("Server-to-server calls only");
    if (!ctx.env || ctx.env["MAFIA_FINANCIAL_TEST_ENABLED"] !== "true") {
      throw new Error("Financial concurrency test is disabled");
    }

    var request: any;
    try { request = JSON.parse(payload || "{}"); }
    catch (error) { throw new Error("Invalid concurrency test request"); }
    if (!request || typeof request !== "object" || Object.keys(request).length < 1) {
      throw new Error("Invalid concurrency test request");
    }

    if (request.action === "concurrency_prepare") {
      if (Object.keys(request).length !== 1) throw new Error("Unexpected prepare parameters");
      var existing = concurrencyReadRun(nk);
      if (existing && existing.value.status === "running") throw new Error("CONCURRENCY_TEST_ALREADY_RUNNING");
      var legacyTestLock = concurrencyReadOne<{ ownerToken: string; expiresAt: number }>(nk, "mafia_royale_financial_test_locks", "financial_engine_integration_v1");
      if (legacyTestLock && legacyTestLock.value && legacyTestLock.value.ownerToken && legacyTestLock.value.expiresAt > Date.now()) {
        throw new Error("The original financial integration suite is running; do not overlap test suites");
      }
      var activeWalletLock = concurrencyLockRead(nk);
      if (activeWalletLock && activeWalletLock.value && activeWalletLock.value.token && activeWalletLock.value.leaseUntil > Date.now()) {
        throw new Error("Wallet lock is active; refusing to begin concurrency tests");
      }
      var initial = concurrencyBalance(nk);
      if (initial.personalCoins !== 0 || initial.giftCoins !== 0) {
        throw new Error("Test wallet must start with zero coins; no wallet mutation was performed");
      }
      var run: ConcurrencyRun = {
        runId: nk.uuidv4(),
        status: "running",
        initialBalance: initial,
        startedAt: Date.now(),
        finishedAt: null,
        cleanupOperationId: null,
        schemaVersion: CONCURRENCY_SCHEMA_VERSION
      };
      var runVersion = concurrencyWriteOne(nk, CONCURRENCY_RUN_COLLECTION, CONCURRENCY_RUN_KEY, run, existing ? existing.version : "*");
      return JSON.stringify({ ok: true, run: run, version: runVersion });
    }

    if (request.action === "concurrency_status") {
      if (Object.keys(request).length !== 2) throw new Error("Status requires runId");
      var statusRun = concurrencyRequireRun(nk, request.runId);
      return JSON.stringify({ ok: true, run: statusRun.value, wallet: concurrencyBalance(nk) });
    }

    if (request.action === "concurrency_worker") {
      if (Object.keys(request).length !== 6) throw new Error("Worker requires runId, workerAction, operationId, amount and outcome fields");
      var workerRun = concurrencyRequireRun(nk, request.runId);
      var opId = concurrencyValidateOperationId(workerRun.value.runId, request.operationId);
      if (typeof request.workerAction !== "string") throw new Error("Invalid concurrency worker action");
      var amount = request.amount;
      if (request.workerAction === "credit_personal" || request.workerAction === "spend") {
        if (typeof amount !== "number" || !isFinite(amount) || Math.floor(amount) !== amount || amount <= 0 || amount > 1000000) {
          throw new Error("Invalid concurrency worker amount");
        }
        var operation = request.workerAction === "credit_personal"
          ? MafiaRoyale.Finance.FinancialEngine.creditPersonalCoins(nk, CONCURRENCY_TEST_USER_ID, amount, opId)
          : MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, CONCURRENCY_TEST_USER_ID, amount, opId);
        return JSON.stringify({ ok: true, operation: operation, wallet: concurrencyBalance(nk) });
      }
      if (request.workerAction === "recover") {
        if (request.outcome !== "fulfilled" && request.outcome !== "failed" && request.outcome !== "unknown") {
          throw new Error("Invalid recovery outcome");
        }
        var recovered = MafiaRoyale.Finance.Recovery.resolve(nk, CONCURRENCY_TEST_USER_ID, opId, function () {
          return request.outcome as MafiaRoyale.Finance.RecoveryOutcome;
        });
        return JSON.stringify({ ok: true, operation: recovered, wallet: concurrencyBalance(nk) });
      }
      if (request.workerAction === "inspect") {
        return JSON.stringify({ ok: true, operation: concurrencyOperation(nk, opId), wallet: concurrencyBalance(nk) });
      }
      throw new Error("Unsupported concurrency worker action");
    }

    if (request.action === "concurrency_lock_seed") {
      if (Object.keys(request).length !== 3) throw new Error("Lock seed requires runId and leaseOffsetMs");
      var lockRun = concurrencyRequireRun(nk, request.runId);
      if (typeof request.leaseOffsetMs !== "number" || !isFinite(request.leaseOffsetMs) || Math.floor(request.leaseOffsetMs) !== request.leaseOffsetMs || request.leaseOffsetMs < -60000 || request.leaseOffsetMs > 5000) {
        throw new Error("Invalid lock seed lease offset");
      }
      var seededToken = concurrencyLockSeed(nk, lockRun.value.runId, request.leaseOffsetMs);
      return JSON.stringify({ ok: true, token: seededToken, leaseOffsetMs: request.leaseOffsetMs, note: "Storage-CAS test fixture only; this does not invoke the private engine lock functions" });
    }

    if (request.action === "concurrency_lock_cas") {
      if (Object.keys(request).length !== 4) throw new Error("Lock CAS requires runId, mode and expectedToken");
      concurrencyRequireRun(nk, request.runId);
      var lockResult = concurrencyLockCas(nk, request.mode, request.expectedToken);
      return JSON.stringify(lockResult);
    }

    if (request.action === "concurrency_finish") {
      if (Object.keys(request).length !== 2) throw new Error("Finish requires runId");
      var finishRun = concurrencyRequireRun(nk, request.runId);
      var cleanupId = "cct-" + finishRun.value.runId + "-cleanup";
      var priorCleanup = concurrencyOperation(nk, cleanupId);
      if (priorCleanup && (priorCleanup.status === "pending" || priorCleanup.status === "unknown")) {
        priorCleanup = MafiaRoyale.Finance.Recovery.resolve(nk, CONCURRENCY_TEST_USER_ID, cleanupId, function () { return "fulfilled"; });
      }
      if (priorCleanup && priorCleanup.status === "refunded") {
        throw new Error("Prior cleanup operation was refunded; inspect wallet before continuing");
      }
      var activeLockBeforeCleanup = concurrencyLockRead(nk);
      if (activeLockBeforeCleanup && activeLockBeforeCleanup.value && activeLockBeforeCleanup.value.token && activeLockBeforeCleanup.value.leaseUntil > Date.now()) {
        throw new Error("A wallet lock is still active; clear the test lock before finishing");
      }
      var cursor: string | undefined = undefined;
      do {
        var operationPage = nk.storageList(CONCURRENCY_TEST_USER_ID, CONCURRENCY_OPERATION_COLLECTION, 100, cursor);
        var operationObjects = operationPage && operationPage.objects ? operationPage.objects : [];
        for (var operationIndex = 0; operationIndex < operationObjects.length; operationIndex++) {
          var candidate = operationObjects[operationIndex] && operationObjects[operationIndex].value as MafiaRoyale.Finance.FinancialOperation;
          if (candidate && typeof candidate.operationId === "string" && candidate.operationId.indexOf("cct-" + finishRun.value.runId + "-") === 0 && (candidate.status === "pending" || candidate.status === "unknown")) {
            throw new Error("Unresolved concurrency test operation remains: " + candidate.operationId);
          }
        }
        cursor = operationPage && operationPage.cursor ? operationPage.cursor : undefined;
      } while (cursor);
      var currentBalance = concurrencyBalance(nk);
      var coinTotal = currentBalance.personalCoins + currentBalance.giftCoins;
      var initialTotal = finishRun.value.initialBalance.personalCoins + finishRun.value.initialBalance.giftCoins;
      if (coinTotal > initialTotal) {
        var cleanup = MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, CONCURRENCY_TEST_USER_ID, coinTotal - initialTotal, cleanupId);
        var finalCleanup = MafiaRoyale.Finance.Recovery.resolve(nk, CONCURRENCY_TEST_USER_ID, cleanupId, function () { return "fulfilled"; });
        if (finalCleanup.status !== "fulfilled") throw new Error("Concurrency cleanup spend did not reach fulfilled status");
        finishRun.value.cleanupOperationId = cleanupId;
      } else if (coinTotal < initialTotal) {
        if (currentBalance.giftCoins !== finishRun.value.initialBalance.giftCoins) {
          throw new Error("Gift coin balance changed unexpectedly; refusing automatic compensation");
        }
        var restoreAmount = initialTotal - coinTotal;
        var restore = MafiaRoyale.Finance.FinancialEngine.creditPersonalCoins(nk, CONCURRENCY_TEST_USER_ID, restoreAmount, cleanupId);
        if (restore.status !== "fulfilled") throw new Error("Concurrency cleanup credit did not reach fulfilled status");
        finishRun.value.cleanupOperationId = cleanupId;
      }
      var afterCleanup = concurrencyBalance(nk);
      if (afterCleanup.personalCoins !== finishRun.value.initialBalance.personalCoins || afterCleanup.giftCoins !== finishRun.value.initialBalance.giftCoins || afterCleanup.totalGems !== finishRun.value.initialBalance.totalGems) {
        throw new Error("Final wallet does not match the initial test baseline");
      }
      finishRun.value.status = "completed";
      finishRun.value.finishedAt = Date.now();
      var finalVersion = concurrencyWriteOne(nk, CONCURRENCY_RUN_COLLECTION, CONCURRENCY_RUN_KEY, finishRun.value, finishRun.version);
      return JSON.stringify({ ok: true, run: finishRun.value, finalBalance: afterCleanup, version: finalVersion });
    }

    throw new Error("Unsupported financial concurrency test action");
  }
}
