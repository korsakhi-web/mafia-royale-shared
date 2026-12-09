namespace MafiaRoyale.Finance {
  const WALLET_COLLECTION = "mafia_royale_coin_wallets";
  const OPERATION_COLLECTION = "mafia_royale_financial_operations";
  const LOCK_COLLECTION = "mafia_royale_wallet_locks";
  const SCHEMA_VERSION = 1;
  const MAX_SAFE_INTEGER = 9007199254740991;
  const LOCK_LEASE_MS = 30000;
  const LOCK_RENEW_BEFORE_MS = 10000;
  const MAX_LOCK_LIFETIME_MS = 120000;

  export type OperationStatus =
    "pending" | "unknown" | "fulfilled" | "refunded";

  export type RecoveryOutcome =
    "fulfilled" | "failed" | "unknown";

  export interface WalletData {
    userId: string;
    personalCoins: number;
    giftCoins: number;
    totalGems: number;
    schemaVersion: number;
  }

  export interface FinancialOperation {
    operationId: string;
    userId: string;
    kind: string;
    amount: number;
    status: OperationStatus;
    giftDebited: number;
    personalDebited: number;
    createdAt: number;
    updatedAt: number;
    refundId: string | null;
    schemaVersion: number;
  }

  interface Stored<T> {
    value: T;
    version: string;
  }

  interface WalletLock {
    userId: string;
    token: string;
    leaseUntil: number;
    schemaVersion: number;
  }

  interface AcquiredLock {
    value: WalletLock;
    version: string;
    acquiredAt: number;
    hardDeadline: number;
  }

  function validAmount(value: number): boolean {
    return typeof value === "number" &&
      isFinite(value) &&
      Math.floor(value) === value &&
      value >= 0 &&
      value <= MAX_SAFE_INTEGER;
  }

  function validateIdentity(userId: string, operationId: string): void {
    if (typeof userId !== "string" || userId.length === 0) {
      throw new Error("User ID is required");
    }

    if (
      typeof operationId !== "string" ||
      operationId.length < 8 ||
      operationId.length > 128
    ) {
      throw new Error("Invalid operation ID");
    }
  }

  function readWallet(
    nk: nkruntime.Nakama,
    userId: string
  ): Stored<WalletData> {
    if (typeof userId !== "string" || userId.length === 0) {
      throw new Error("Invalid wallet userId");
    }

    var objects = nk.storageRead([{
      collection: WALLET_COLLECTION,
      key: userId,
      userId: userId
    }]);

    if (!objects || objects.length === 0) {
      MafiaRoyale.Wallet.getWallet(nk, userId);

      objects = nk.storageRead([{
        collection: WALLET_COLLECTION,
        key: userId,
        userId: userId
      }]);
    }

    if (!objects || objects.length !== 1) {
      throw new Error("Wallet could not be loaded");
    }

    var value = objects[0].value;
    var version = objects[0].version;

    if (
      value === null ||
      typeof value !== "object" ||
      value.userId !== userId ||
      value.schemaVersion !== SCHEMA_VERSION ||
      !validAmount(value.personalCoins) ||
      !validAmount(value.giftCoins) ||
      !validAmount(value.totalGems) ||
      value.personalCoins > MAX_SAFE_INTEGER - value.giftCoins ||
      typeof version !== "string" ||
      version.length === 0
    ) {
      throw new Error("Invalid wallet data or storage version");
    }

    return {
      value: {
        userId: userId,
        personalCoins: value.personalCoins,
        giftCoins: value.giftCoins,
        totalGems: value.totalGems,
        schemaVersion: SCHEMA_VERSION
      },
      version: version
    };
  }

  function validateFinancialOperation(
    value: FinancialOperation,
    userId: string,
    operationId?: string
  ): boolean {
    if (
      !value ||
      typeof value !== "object" ||
      value.userId !== userId ||
      typeof value.operationId !== "string" ||
      value.operationId.length < 8 ||
      value.operationId.length > 128 ||
      (operationId !== undefined && value.operationId !== operationId) ||
      value.schemaVersion !== SCHEMA_VERSION ||
      !validAmount(value.amount) ||
      value.amount <= 0 ||
      (value.kind !== "personal_coins" &&
        value.kind !== "gift_coins" &&
        value.kind !== "gems" &&
        value.kind !== "spend_coins") ||
      (value.status !== "pending" &&
        value.status !== "unknown" &&
        value.status !== "fulfilled" &&
        value.status !== "refunded") ||
      !validAmount(value.giftDebited) ||
      !validAmount(value.personalDebited) ||
      (value.kind === "spend_coins"
        ? value.giftDebited > MAX_SAFE_INTEGER - value.personalDebited ||
          value.giftDebited + value.personalDebited !== value.amount
        : value.giftDebited !== 0 || value.personalDebited !== 0) ||
      typeof value.createdAt !== "number" ||
      !isFinite(value.createdAt) ||
      typeof value.updatedAt !== "number" ||
      !isFinite(value.updatedAt) ||
      value.updatedAt < value.createdAt ||
      (value.status === "refunded"
        ? typeof value.refundId !== "string" || value.refundId.length === 0
        : value.refundId !== null)
    ) {
      return false;
    }

    return true;
  }

  function readOperation(
    nk: nkruntime.Nakama,
    userId: string,
    operationId: string
  ): Stored<FinancialOperation> | null {
    validateIdentity(userId, operationId);

    var objects = nk.storageRead([{
      collection: OPERATION_COLLECTION,
      key: operationId,
      userId: userId
    }]);

    if (!objects || objects.length === 0) {
      return null;
    }

    if (objects.length !== 1) {
      throw new Error("Multiple financial operation records found");
    }

    var value = objects[0].value as FinancialOperation;
    var version = objects[0].version;

    if (
      !validateFinancialOperation(value, userId, operationId) ||
      typeof version !== "string" ||
      version.length === 0
    ) {
      throw new Error("Invalid financial operation record");
    }

    return {
      value: value,
      version: version
    };
  }

  function sameRequest(
    operation: FinancialOperation,
    kind: string,
    amount: number
  ): boolean {
    return operation.kind === kind && operation.amount === amount;
  }

  function assertSameRequest(
    operation: FinancialOperation,
    kind: string,
    amount: number
  ): void {
    if (!sameRequest(operation, kind, amount)) {
      throw new Error("Operation ID was already used for another request");
    }
  }

  namespace WalletCore {
    export function credit(
      wallet: WalletData,
      kind: string,
      amount: number
    ): WalletData {
      if (
        !wallet ||
        typeof wallet.userId !== "string" ||
        wallet.userId.length === 0 ||
        !validAmount(wallet.personalCoins) ||
        !validAmount(wallet.giftCoins) ||
        !validAmount(wallet.totalGems) ||
        wallet.schemaVersion !== SCHEMA_VERSION
      ) {
        throw new Error("Invalid wallet balance for credit");
      }

      if (!validAmount(amount) || amount <= 0) {
        throw new Error("Invalid credit amount");
      }

      if (
        wallet.personalCoins > MAX_SAFE_INTEGER - wallet.giftCoins
      ) {
        throw new Error("Wallet coin balance exceeds safe integer limit");
      }

      var updated: WalletData = {
        userId: wallet.userId,
        personalCoins: wallet.personalCoins,
        giftCoins: wallet.giftCoins,
        totalGems: wallet.totalGems,
        schemaVersion: SCHEMA_VERSION
      };

      if (kind === "personal_coins") {
        if (
          amount > MAX_SAFE_INTEGER - updated.personalCoins ||
          amount > MAX_SAFE_INTEGER - updated.personalCoins - updated.giftCoins
        ) {
          throw new Error("Coin balance limit exceeded");
        }
        updated.personalCoins += amount;
      } else if (kind === "gift_coins") {
        if (
          amount > MAX_SAFE_INTEGER - updated.giftCoins ||
          amount > MAX_SAFE_INTEGER - updated.personalCoins - updated.giftCoins
        ) {
          throw new Error("Coin balance limit exceeded");
        }
        updated.giftCoins += amount;
      } else if (kind === "gems") {
        if (amount > MAX_SAFE_INTEGER - updated.totalGems) {
          throw new Error("Gem balance limit exceeded");
        }
        updated.totalGems += amount;
      } else {
        throw new Error("Unsupported credit type");
      }

      return updated;
    }

    export function debitCoins(
      wallet: WalletData,
      amount: number
    ): {
      wallet: WalletData;
      giftDebited: number;
      personalDebited: number;
    } {
      if (
        !wallet ||
        typeof wallet.userId !== "string" ||
        wallet.userId.length === 0 ||
        !validAmount(wallet.giftCoins) ||
        !validAmount(wallet.personalCoins) ||
        !validAmount(wallet.totalGems) ||
        wallet.schemaVersion !== SCHEMA_VERSION
      ) {
        throw new Error("Invalid wallet balance for debit");
      }

      if (!validAmount(amount) || amount <= 0) {
        throw new Error("Invalid debit amount");
      }

      if (
        wallet.giftCoins > MAX_SAFE_INTEGER - wallet.personalCoins
      ) {
        throw new Error("Wallet coin balance exceeds safe integer limit");
      }

      var totalCoins = wallet.giftCoins + wallet.personalCoins;

      if (amount > totalCoins) {
        throw new Error("Insufficient coin balance");
      }

      var giftDebited = Math.min(wallet.giftCoins, amount);
      var personalDebited = amount - giftDebited;

      return {
        wallet: {
          userId: wallet.userId,
          personalCoins: wallet.personalCoins - personalDebited,
          giftCoins: wallet.giftCoins - giftDebited,
          totalGems: wallet.totalGems,
          schemaVersion: SCHEMA_VERSION
        },
        giftDebited: giftDebited,
        personalDebited: personalDebited
      };
    }

    export function refundCoins(
      wallet: WalletData,
      operation: FinancialOperation
    ): WalletData {
      if (
        !wallet ||
        typeof wallet.userId !== "string" ||
        wallet.userId.length === 0 ||
        wallet.schemaVersion !== SCHEMA_VERSION ||
        !operation ||
        operation.kind !== "spend_coins" ||
        operation.userId !== wallet.userId
      ) {
        throw new Error("Invalid refund operation identity or type");
      }

      if (
        !validAmount(operation.amount) ||
        operation.amount <= 0 ||
        !validAmount(operation.giftDebited) ||
        !validAmount(operation.personalDebited) ||
        operation.giftDebited > MAX_SAFE_INTEGER - operation.personalDebited ||
        operation.giftDebited + operation.personalDebited !== operation.amount
      ) {
        throw new Error("Invalid refund breakdown");
      }

      if (
        !validAmount(wallet.giftCoins) ||
        !validAmount(wallet.personalCoins) ||
        !validAmount(wallet.totalGems)
      ) {
        throw new Error("Invalid wallet balance for refund");
      }

      if (
        wallet.giftCoins > MAX_SAFE_INTEGER - wallet.personalCoins
      ) {
        throw new Error("Wallet coin balance exceeds safe integer limit");
      }

      var totalRefund = operation.amount;
      var currentCoins = wallet.giftCoins + wallet.personalCoins;

      if (totalRefund > MAX_SAFE_INTEGER - currentCoins) {
        throw new Error("Refund would exceed wallet balance limit");
      }

      return {
        userId: wallet.userId,
        personalCoins: wallet.personalCoins + operation.personalDebited,
        giftCoins: wallet.giftCoins + operation.giftDebited,
        totalGems: wallet.totalGems,
        schemaVersion: SCHEMA_VERSION
      };
    }
  }

  namespace OperationManager {
    export function create(
      userId: string,
      operationId: string,
      kind: string,
      amount: number,
      status: OperationStatus,
      giftDebited: number,
      personalDebited: number
    ): FinancialOperation {
      var now = Date.now();

      return {
        operationId: operationId,
        userId: userId,
        kind: kind,
        amount: amount,
        status: status,
        giftDebited: giftDebited,
        personalDebited: personalDebited,
        createdAt: now,
        updatedAt: now,
        refundId: null,
        schemaVersion: SCHEMA_VERSION
      };
    }

    export function updateStatus(
      operation: FinancialOperation,
      status: OperationStatus,
      refundId: string | null
    ): FinancialOperation {
      return {
        operationId: operation.operationId,
        userId: operation.userId,
        kind: operation.kind,
        amount: operation.amount,
        status: status,
        giftDebited: operation.giftDebited,
        personalDebited: operation.personalDebited,
        createdAt: operation.createdAt,
        updatedAt: Date.now(),
        refundId: refundId,
        schemaVersion: SCHEMA_VERSION
      };
    }
  }

  namespace IdempotencyManager {
    export function find(
      nk: nkruntime.Nakama,
      userId: string,
      operationId: string,
      kind: string,
      amount: number
    ): Stored<FinancialOperation> | null {
      var existing = readOperation(nk, userId, operationId);

      if (existing !== null) {
        assertSameRequest(existing.value, kind, amount);
      }

      return existing;
    }
  }

  namespace AtomicStorageWriter {
    export function commit(
      nk: nkruntime.Nakama,
      userId: string,
      wallet: Stored<WalletData> | null,
      operation: Stored<FinancialOperation> | null,
      lock: AcquiredLock,
      walletValue: WalletData | null,
      operationValue: FinancialOperation,
      createOperation: boolean
    ): void {
      if (
        !lock ||
        !lock.value ||
        lock.value.userId !== userId ||
        typeof lock.value.token !== "string" ||
        lock.value.token.length === 0 ||
        typeof lock.version !== "string" ||
        lock.version.length === 0
      ) {
        throw new Error("Invalid acquired wallet lock");
      }

      if ((wallet === null) !== (walletValue === null)) {
        throw new Error("Wallet write arguments are inconsistent");
      }

      if (wallet !== null) {
        if (
          !wallet.value ||
          wallet.value.userId !== userId ||
          wallet.value.schemaVersion !== SCHEMA_VERSION ||
          typeof wallet.version !== "string" ||
          wallet.version.length === 0
        ) {
          throw new Error("Invalid stored wallet or wallet version");
        }
      }

      if (
        !validateFinancialOperation(
          operationValue,
          userId,
          operationValue && operationValue.operationId
        )
      ) {
        throw new Error("Invalid financial operation write value");
      }

      if (createOperation && operation !== null) {
        throw new Error("New operation must not have an existing record");
      }

      if (!createOperation && operation === null) {
        throw new Error("Operation update requires an existing record");
      }

      if (operation !== null) {
        if (
          typeof operation.version !== "string" ||
          operation.version.length === 0 ||
          !validateFinancialOperation(
            operation.value,
            userId,
            operationValue.operationId
          )
        ) {
          throw new Error("Invalid stored operation or operation version");
        }
      }

      lock = renewLock(nk, userId, lock);

      var lockValue: WalletLock = {
        userId: userId,
        token: "",
        leaseUntil: 0,
        schemaVersion: SCHEMA_VERSION
      };

      var writes: nkruntime.StorageWriteRequest[] = [];

      if (walletValue !== null && wallet !== null) {
        writes.push({
          collection: WALLET_COLLECTION,
          key: userId,
          userId: userId,
          value: walletValue,
          version: wallet.version,
          permissionRead: 0,
          permissionWrite: 0
        });
      }

      writes.push({
        collection: OPERATION_COLLECTION,
        key: operationValue.operationId,
        userId: userId,
        value: operationValue,
        version: createOperation ? "*" : (operation as Stored<FinancialOperation>).version,
        permissionRead: 0,
        permissionWrite: 0
      });

      writes.push({
        collection: LOCK_COLLECTION,
        key: userId,
        userId: userId,
        value: lockValue,
        version: lock.version,
        permissionRead: 0,
        permissionWrite: 0
      });

      var acks = nk.storageWrite(writes);

      if (!acks || acks.length !== writes.length) {
        throw new Error("Atomic financial write was not fully acknowledged");
      }
    }
  }

  function acquireLock(
    nk: nkruntime.Nakama,
    userId: string
  ): AcquiredLock {
    var token = nk.uuidv4();
    var objects = nk.storageRead([{
      collection: LOCK_COLLECTION,
      key: userId,
      userId: userId
    }]);

    if (objects && objects.length > 1) {
      throw new Error("Multiple wallet lock records found");
    }

    var acquiredAt = Date.now();
    var hardDeadline = acquiredAt + MAX_LOCK_LIFETIME_MS;

    var lock: WalletLock = {
      userId: userId,
      token: token,
      leaseUntil: Math.min(
        acquiredAt + LOCK_LEASE_MS,
        hardDeadline
      ),
      schemaVersion: SCHEMA_VERSION
    };

    var version = "*";

    if (objects && objects.length > 0) {
      if (
        typeof objects[0].version !== "string" ||
        objects[0].version.length === 0
      ) {
        throw new Error("Invalid wallet lock storage version");
      }

      var current = objects[0].value as WalletLock;

      if (
        !current ||
        current.userId !== userId ||
        current.schemaVersion !== SCHEMA_VERSION ||
        typeof current.token !== "string" ||
        typeof current.leaseUntil !== "number" ||
        !isFinite(current.leaseUntil) ||
        current.leaseUntil < 0 ||
        (current.token.length === 0 && current.leaseUntil !== 0) ||
        (current.token.length > 0 && current.leaseUntil === 0)
      ) {
        throw new Error("Invalid wallet lock record");
      }

      if (current.leaseUntil > Date.now()) {
        throw new Error("Wallet is busy; retry with the same operation ID");
      }

      version = objects[0].version;
    }

    try {
      var acks = nk.storageWrite([{
        collection: LOCK_COLLECTION,
        key: userId,
        userId: userId,
        value: lock,
        version: version,
        permissionRead: 0,
        permissionWrite: 0
      }]);

      if (!acks || acks.length !== 1) {
        throw new Error("Wallet lock was not acknowledged");
      }

      return {
        value: lock,
        version: acks[0].version,
        acquiredAt: acquiredAt,
        hardDeadline: hardDeadline
      };
    } catch (error) {
      var check: nkruntime.StorageObject[];

      try {
        check = nk.storageRead([{
          collection: LOCK_COLLECTION,
          key: userId,
          userId: userId
        }]);
      } catch (readError) {
        throw new Error(
          "Wallet lock acquisition outcome could not be verified. "
          + "No financial operation was committed. Retry with the same "
          + "operation ID after the lock lease expires. "
          + String(readError)
        );
      }

      if (
        check &&
        check.length === 1 &&
        check[0].value.userId === userId &&
        check[0].value.token === token &&
        check[0].value.schemaVersion === SCHEMA_VERSION &&
        check[0].value.leaseUntil === lock.leaseUntil &&
        check[0].value.leaseUntil > Date.now()
      ) {
        return {
          value: lock,
          version: check[0].version,
          acquiredAt: acquiredAt,
          hardDeadline: hardDeadline
        };
      }

      throw new Error(
        "Could not verify wallet lock acquisition. "
        + "Retry with the same operation ID after the lock lease expires."
      );
    }
  }

  function renewLock(
    nk: nkruntime.Nakama,
    userId: string,
    lock: AcquiredLock
  ): AcquiredLock {
    var now = Date.now();

    if (
      !lock ||
      !lock.value ||
      lock.value.userId !== userId ||
      !lock.value.token ||
      !lock.version ||
      now >= lock.hardDeadline
    ) {
      throw new Error("Wallet lock is no longer valid");
    }

    var current = nk.storageRead([{
      collection: LOCK_COLLECTION,
      key: userId,
      userId: userId
    }]);

    if (
      !current ||
      current.length !== 1 ||
      current[0].version !== lock.version
    ) {
      throw new Error("Wallet lock ownership or version changed");
    }

    var currentValue = current[0].value as WalletLock;

    if (
      !currentValue ||
      currentValue.userId !== userId ||
      currentValue.token !== lock.value.token ||
      currentValue.schemaVersion !== SCHEMA_VERSION ||
      typeof currentValue.leaseUntil !== "number" ||
      !isFinite(currentValue.leaseUntil) ||
      currentValue.leaseUntil <= now
    ) {
      throw new Error("Wallet lock expired or is no longer owned");
    }

    if (currentValue.leaseUntil - now > LOCK_RENEW_BEFORE_MS) {
      return lock;
    }

    var nextLeaseUntil = Math.min(
      now + LOCK_LEASE_MS,
      lock.hardDeadline
    );

    if (nextLeaseUntil <= now) {
      throw new Error("Wallet lock reached its maximum lifetime");
    }

    var renewedValue: WalletLock = {
      userId: userId,
      token: lock.value.token,
      leaseUntil: nextLeaseUntil,
      schemaVersion: SCHEMA_VERSION
    };

    try {
      var acks = nk.storageWrite([{
        collection: LOCK_COLLECTION,
        key: userId,
        userId: userId,
        value: renewedValue,
        version: current[0].version,
        permissionRead: 0,
        permissionWrite: 0
      }]);

      if (!acks || acks.length !== 1) {
        throw new Error("Wallet lock renewal was not acknowledged");
      }

      return {
        value: renewedValue,
        version: acks[0].version,
        acquiredAt: lock.acquiredAt,
        hardDeadline: lock.hardDeadline
      };
    } catch (writeError) {
      var verified: nkruntime.StorageObject[];

      try {
        verified = nk.storageRead([{
          collection: LOCK_COLLECTION,
          key: userId,
          userId: userId
        }]);
      } catch (readError) {
        throw new Error(
          "Wallet lock renewal outcome is unknown. "
          + "Do not continue the financial operation. "
          + "Write error: " + String(writeError)
          + ". Verification error: " + String(readError)
        );
      }

      if (
        verified &&
        verified.length === 1 &&
        verified[0].value.userId === userId &&
        verified[0].value.token === lock.value.token &&
        verified[0].value.schemaVersion === SCHEMA_VERSION &&
        verified[0].value.leaseUntil === nextLeaseUntil &&
        verified[0].value.leaseUntil > Date.now()
      ) {
        return {
          value: renewedValue,
          version: verified[0].version,
          acquiredAt: lock.acquiredAt,
          hardDeadline: lock.hardDeadline
        };
      }

      throw new Error(
        "Wallet lock renewal outcome could not be verified: "
        + String(writeError)
      );
    }
  }

  function releaseLock(
    nk: nkruntime.Nakama,
    userId: string,
    lock: AcquiredLock
  ): void {
    var current = nk.storageRead([{
      collection: LOCK_COLLECTION,
      key: userId,
      userId: userId
    }]);

    if (
      !current ||
      current.length !== 1 ||
      !current[0].value ||
      current[0].value.userId !== userId ||
      current[0].value.token !== lock.value.token ||
      current[0].value.schemaVersion !== SCHEMA_VERSION ||
      typeof current[0].value.leaseUntil !== "number" ||
      !isFinite(current[0].value.leaseUntil) ||
      current[0].value.leaseUntil <= Date.now() ||
      typeof current[0].version !== "string" ||
      current[0].version.length === 0
    ) {
      return;
    }

    nk.storageWrite([{
      collection: LOCK_COLLECTION,
      key: userId,
      userId: userId,
      value: {
        userId: userId,
        token: "",
        leaseUntil: 0,
        schemaVersion: SCHEMA_VERSION
      },
      version: current[0].version,
      permissionRead: 0,
      permissionWrite: 0
    }]);
  }

  function safeReleaseLock(
    nk: nkruntime.Nakama,
    userId: string,
    lock: AcquiredLock
  ): void {
    try {
      releaseLock(nk, userId, lock);
    } catch (ignored) {
      // The lease expires automatically; never mask the original error.
    }
  }

  function commitNewOperation(
    nk: nkruntime.Nakama,
    userId: string,
    operationId: string,
    kind: string,
    amount: number,
    status: OperationStatus
  ): FinancialOperation {
    validateIdentity(userId, operationId);

    if (!validAmount(amount) || amount <= 0) {
      throw new Error("Invalid financial amount");
    }

    var existing = IdempotencyManager.find(
      nk, userId, operationId, kind, amount
    );

    if (existing !== null) {
      return existing.value;
    }

    var lock = acquireLock(nk, userId);

    try {
      existing = IdempotencyManager.find(
        nk, userId, operationId, kind, amount
      );

      if (existing !== null) {
        safeReleaseLock(nk, userId, lock);
        return existing.value;
      }

      var storedWallet = readWallet(nk, userId);
      var updatedWallet: WalletData;
      var giftDebited = 0;
      var personalDebited = 0;

      if (kind === "spend_coins") {
        var debit = WalletCore.debitCoins(storedWallet.value, amount);
        updatedWallet = debit.wallet;
        giftDebited = debit.giftDebited;
        personalDebited = debit.personalDebited;
      } else {
        updatedWallet = WalletCore.credit(
          storedWallet.value,
          kind,
          amount
        );
      }

      var operation = OperationManager.create(
        userId,
        operationId,
        kind,
        amount,
        status,
        giftDebited,
        personalDebited
      );

      try {
        AtomicStorageWriter.commit(
          nk,
          userId,
          storedWallet,
          null,
          lock,
          updatedWallet,
          operation,
          true
        );
        return operation;
      } catch (writeError) {
        return resolveAmbiguousOperationWrite(
          nk, userId, operationId, operation, writeError
        );
      }
    } catch (error) {
      safeReleaseLock(nk, userId, lock);
      throw error;
    }
  }

  function resolveAmbiguousOperationWrite(
    nk: nkruntime.Nakama,
    userId: string,
    operationId: string,
    expected: FinancialOperation,
    writeError: any
  ): FinancialOperation {
    var stored: Stored<FinancialOperation> | null;

    try {
      stored = readOperation(nk, userId, operationId);
    } catch (readError) {
      throw new Error(
        "Financial operation outcome is unknown. Retry only with the same "
        + "operation ID after recovery. Write error: " + String(writeError)
        + ". Verification error: " + String(readError)
      );
    }

    if (stored === null) {
      throw writeError;
    }

    var actual = stored.value;

    if (
      actual.userId === expected.userId &&
      actual.operationId === expected.operationId &&
      actual.kind === expected.kind &&
      actual.amount === expected.amount &&
      actual.status === expected.status &&
      actual.giftDebited === expected.giftDebited &&
      actual.personalDebited === expected.personalDebited &&
      actual.refundId === expected.refundId &&
      actual.schemaVersion === expected.schemaVersion
    ) {
      return actual;
    }

    if (
      actual.userId === expected.userId &&
      actual.operationId === expected.operationId &&
      actual.kind === expected.kind &&
      actual.amount === expected.amount
    ) {
      throw new Error(
        "Financial operation exists in a different state. "
        + "Recover its current state before another action."
      );
    }

    throw new Error(
      "Financial operation ID conflict detected during write verification."
    );
  }

  export namespace FinancialEngine {
    export function creditPersonalCoins(
      nk: nkruntime.Nakama,
      userId: string,
      amount: number,
      operationId: string
    ): FinancialOperation {
      return commitNewOperation(
        nk, userId, operationId, "personal_coins", amount, "fulfilled"
      );
    }

    export function creditGiftCoins(
      nk: nkruntime.Nakama,
      userId: string,
      amount: number,
      operationId: string
    ): FinancialOperation {
      return commitNewOperation(
        nk, userId, operationId, "gift_coins", amount, "fulfilled"
      );
    }

    export function creditGems(
      nk: nkruntime.Nakama,
      userId: string,
      amount: number,
      operationId: string
    ): FinancialOperation {
      return commitNewOperation(
        nk, userId, operationId, "gems", amount, "fulfilled"
      );
    }

    export function spendCoins(
      nk: nkruntime.Nakama,
      userId: string,
      amount: number,
      operationId: string
    ): FinancialOperation {
      return commitNewOperation(
        nk, userId, operationId, "spend_coins", amount, "pending"
      );
    }

  }

  namespace OperationTransitions {
    export function markFulfilled(
      nk: nkruntime.Nakama,
      userId: string,
      operationId: string,
      expectedVersion: string
    ): FinancialOperation {
      validateIdentity(userId, operationId);
      var lock = acquireLock(nk, userId);

      try {
        var stored = readOperation(nk, userId, operationId);

        if (stored === null) {
          throw new Error("Financial operation not found");
        }

        if (stored.version !== expectedVersion) {
          throw new Error(
            "Financial operation changed during recovery; verify it again"
          );
        }

        if (stored.value.status === "fulfilled") {
          safeReleaseLock(nk, userId, lock);
          return stored.value;
        }

        if (
          stored.value.status !== "pending" &&
          stored.value.status !== "unknown"
        ) {
          throw new Error("Operation cannot be marked fulfilled");
        }

        var updated = OperationManager.updateStatus(
          stored.value, "fulfilled", null
        );

        try {
          AtomicStorageWriter.commit(
            nk, userId, null, stored, lock, null, updated, false
          );
          return updated;
        } catch (writeError) {
          return resolveAmbiguousOperationWrite(
            nk, userId, operationId, updated, writeError
          );
        }
      } catch (error) {
        safeReleaseLock(nk, userId, lock);
        throw error;
      }
    }

    export function markUnknown(
      nk: nkruntime.Nakama,
      userId: string,
      operationId: string,
      expectedVersion: string
    ): FinancialOperation {
      validateIdentity(userId, operationId);
      var lock = acquireLock(nk, userId);

      try {
        var stored = readOperation(nk, userId, operationId);

        if (stored === null) {
          throw new Error("Financial operation not found");
        }

        if (stored.version !== expectedVersion) {
          throw new Error(
            "Financial operation changed during recovery; verify it again"
          );
        }

        if (stored.value.status === "unknown") {
          safeReleaseLock(nk, userId, lock);
          return stored.value;
        }

        if (stored.value.status !== "pending") {
          throw new Error("Operation cannot be marked unknown");
        }

        var updated = OperationManager.updateStatus(
          stored.value, "unknown", null
        );

        try {
          AtomicStorageWriter.commit(
            nk, userId, null, stored, lock, null, updated, false
          );
          return updated;
        } catch (writeError) {
          return resolveAmbiguousOperationWrite(
            nk, userId, operationId, updated, writeError
          );
        }
      } catch (error) {
        safeReleaseLock(nk, userId, lock);
        throw error;
      }
    }
  }

  namespace RefundManager {
    export function refundVerifiedFailure(
      nk: nkruntime.Nakama,
      userId: string,
      operationId: string,
      expectedVersion: string
    ): FinancialOperation {
      validateIdentity(userId, operationId);
      var lock = acquireLock(nk, userId);

      try {
        var storedOperation = readOperation(nk, userId, operationId);

        if (storedOperation === null) {
          throw new Error("Financial operation not found");
        }

        if (storedOperation.version !== expectedVersion) {
          throw new Error(
            "Financial operation changed during recovery; verify it again"
          );
        }

        if (storedOperation.value.status === "refunded") {
          safeReleaseLock(nk, userId, lock);
          return storedOperation.value;
        }

        if (
          storedOperation.value.status !== "pending" &&
          storedOperation.value.status !== "unknown"
        ) {
          throw new Error("Operation is not eligible for refund");
        }

        if (storedOperation.value.kind !== "spend_coins") {
          throw new Error("Only coin spending operations can be refunded");
        }

        var storedWallet = readWallet(nk, userId);
        var updatedWallet = WalletCore.refundCoins(
          storedWallet.value,
          storedOperation.value
        );

        var refundId = nk.uuidv4();
        var updatedOperation = OperationManager.updateStatus(
          storedOperation.value,
          "refunded",
          refundId
        );

        try {
          AtomicStorageWriter.commit(
            nk,
            userId,
            storedWallet,
            storedOperation,
            lock,
            updatedWallet,
            updatedOperation,
            false
          );
          return updatedOperation;
        } catch (writeError) {
          return resolveAmbiguousOperationWrite(
            nk, userId, operationId, updatedOperation, writeError
          );
        }
      } catch (error) {
        safeReleaseLock(nk, userId, lock);
        throw error;
      }
    }
  }

  namespace RecoveryManager {
    export function resolve(
      nk: nkruntime.Nakama,
      userId: string,
      operationId: string,
      verifyOutcome: (
        operation: FinancialOperation
      ) => RecoveryOutcome
    ): FinancialOperation {
      validateIdentity(userId, operationId);

      if (typeof verifyOutcome !== "function") {
        throw new Error("Recovery outcome verifier is required");
      }

      var stored = readOperation(nk, userId, operationId);

      if (stored === null) {
        throw new Error("Financial operation not found");
      }

      if (
        stored.value.status === "fulfilled" ||
        stored.value.status === "refunded"
      ) {
        return stored.value;
      }

      var outcome = verifyOutcome(stored.value);

      if (outcome === "fulfilled") {
        return OperationTransitions.markFulfilled(
          nk, userId, operationId, stored.version
        );
      }

      if (outcome === "failed") {
        return RefundManager.refundVerifiedFailure(
          nk, userId, operationId, stored.version
        );
      }

      if (outcome === "unknown") {
        return OperationTransitions.markUnknown(
          nk, userId, operationId, stored.version
        );
      }

      throw new Error("Invalid recovery outcome");
    }

    export interface UnresolvedOperationsPage {
      operations: FinancialOperation[];
      nextCursor: string | null;
      hasMore: boolean;
    }

    export function listUnresolved(
      nk: nkruntime.Nakama,
      userId: string,
      cursor?: string
    ): UnresolvedOperationsPage {
      if (typeof userId !== "string" || userId.length === 0) {
        throw new Error("Invalid userId");
      }

      if (
        cursor !== undefined &&
        (typeof cursor !== "string" || cursor.length === 0)
      ) {
        throw new Error("Invalid recovery cursor");
      }

      var result = nk.storageList(
        userId,
        OPERATION_COLLECTION,
        100,
        cursor || undefined
      );

      var operations: FinancialOperation[] = [];
      var objects = result && result.objects ? result.objects : [];

      for (var i = 0; i < objects.length; i++) {
        var object = objects[i];
        var value = object && object.value as FinancialOperation;

        if (
          !object ||
          typeof object.version !== "string" ||
          object.version.length === 0 ||
          !validateFinancialOperation(value, userId)
        ) {
          throw new Error(
            "Invalid financial operation record in recovery list"
          );
        }

        if (value.status === "pending" || value.status === "unknown") {
          operations.push(value);
        }
      }

      var nextCursor =
        result && result.cursor ? result.cursor : null;

      return {
        operations: operations,
        nextCursor: nextCursor,
        hasMore: nextCursor !== null
      };
    }
  }

  export namespace Recovery {
    export function resolve(
      nk: nkruntime.Nakama,
      userId: string,
      operationId: string,
      verifyOutcome: (
        operation: FinancialOperation
      ) => RecoveryOutcome
    ): FinancialOperation {
      return RecoveryManager.resolve(
        nk, userId, operationId, verifyOutcome
      );
    }

    export function listUnresolved(
      nk: nkruntime.Nakama,
      userId: string,
      cursor?: string
    ): RecoveryManager.UnresolvedOperationsPage {
      return RecoveryManager.listUnresolved(nk, userId, cursor);
    }
  }
}
