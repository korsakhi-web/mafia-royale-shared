"use strict";

var assert = require("assert");

function runFinancialEngineTests(MafiaRoyale, createMockNakama) {
  var Finance = MafiaRoyale.Finance;
  var Engine = Finance && Finance.FinancialEngine;
  var Recovery = Finance && Finance.Recovery;

  var WALLET_COLLECTION = "mafia_royale_coin_wallets";
  var OPERATION_COLLECTION = "mafia_royale_financial_operations";
  var LOCK_COLLECTION = "mafia_royale_wallet_locks";

  var passed = 0;

  assert(
    Engine &&
    typeof Engine.creditPersonalCoins === "function" &&
    typeof Engine.creditGiftCoins === "function" &&
    typeof Engine.creditGems === "function" &&
    typeof Engine.spendCoins === "function" &&
    Recovery &&
    typeof Recovery.resolve === "function" &&
    typeof Recovery.listUnresolved === "function",
    "Financial Engine public API is unavailable"
  );

  function test(name, callback) {
    try {
      callback();
      passed += 1;
      console.log("PASS:", name);
    } catch (error) {
      console.error("FAIL:", name);
      throw error;
    }
  }

  function createMock() {
    return createMockNakama();
  }

  function seedWallet(mock, userId, personalCoins, giftCoins, totalGems) {
    mock.seed({
      collection: WALLET_COLLECTION,
      key: userId,
      userId: userId,
      value: {
        userId: userId,
        personalCoins: personalCoins || 0,
        giftCoins: giftCoins || 0,
        totalGems: totalGems || 0,
        schemaVersion: 1
      }
    });
  }

  function readWallet(mock, userId) {
    var objects = mock.storageRead([{
      collection: WALLET_COLLECTION,
      key: userId,
      userId: userId
    }]);

    return objects.length === 1 ? objects[0].value : null;
  }

  function readOperation(mock, userId, operationId) {
    var objects = mock.storageRead([{
      collection: OPERATION_COLLECTION,
      key: operationId,
      userId: userId
    }]);

    return objects.length === 1 ? objects[0] : null;
  }

  function createFaultMock(faultName, targetWrite) {
    var mock = createMockNakama();
    var originalWrite = mock.storageWrite;
    var writeCount = 0;

    mock.storageWrite = function (requests) {
      writeCount += 1;

      if (writeCount !== targetWrite) {
        return originalWrite(requests);
      }

      if (faultName === "writeBeforeCommit") {
        throw new Error("Injected delayed failure before commit");
      }

      if (faultName === "writeAfterCommit") {
        originalWrite(requests);
        throw new Error("Injected delayed ambiguous failure after commit");
      }

      if (faultName === "partialAck") {
        mock.injectFault("partialAck");
        return originalWrite(requests);
      }

      throw new Error("Unknown delayed fault: " + faultName);
    };

    return mock;
  }

  function createContendedMock(userId, competingOperation) {
    var mock = createMockNakama();
    var originalWrite = mock.storageWrite;
    var triggered = false;

    mock.storageWrite = function (requests) {
      if (
        !triggered &&
        requests.length === 1 &&
        requests[0].collection === LOCK_COLLECTION &&
        requests[0].key === userId &&
        requests[0].version === "*"
      ) {
        triggered = true;
        mock.competitorResult = competingOperation(mock);
      }

      return originalWrite(requests);
    };

    return mock;
  }

  test("creditPersonalCoins increases personal balance", function () {
    var mock = createMock();
    seedWallet(mock, "finance-001", 100, 20, 5);

    var operation = Engine.creditPersonalCoins(
      mock, "finance-001", 40, "credit-personal-001"
    );

    var wallet = readWallet(mock, "finance-001");

    assert.strictEqual(operation.kind, "personal_coins");
    assert.strictEqual(operation.status, "fulfilled");
    assert.strictEqual(operation.amount, 40);
    assert.strictEqual(wallet.personalCoins, 140);
    assert.strictEqual(wallet.giftCoins, 20);
    assert.strictEqual(wallet.totalGems, 5);
  });

  test("creditGiftCoins increases gift balance", function () {
    var mock = createMock();
    seedWallet(mock, "finance-002", 100, 20, 0);

    var operation = Engine.creditGiftCoins(
      mock, "finance-002", 30, "credit-gift-001"
    );

    var wallet = readWallet(mock, "finance-002");

    assert.strictEqual(operation.kind, "gift_coins");
    assert.strictEqual(operation.status, "fulfilled");
    assert.strictEqual(wallet.personalCoins, 100);
    assert.strictEqual(wallet.giftCoins, 50);
  });

  test("creditGems increases gem balance only", function () {
    var mock = createMock();
    seedWallet(mock, "finance-003", 100, 20, 7);

    var operation = Engine.creditGems(
      mock, "finance-003", 12, "credit-gems-001"
    );

    var wallet = readWallet(mock, "finance-003");

    assert.strictEqual(operation.kind, "gems");
    assert.strictEqual(operation.status, "fulfilled");
    assert.strictEqual(wallet.personalCoins, 100);
    assert.strictEqual(wallet.giftCoins, 20);
    assert.strictEqual(wallet.totalGems, 19);
  });

  test("spendCoins consumes gift coins before personal coins", function () {
    var mock = createMock();
    seedWallet(mock, "finance-004", 100, 30, 0);

    var operation = Engine.spendCoins(
      mock, "finance-004", 50, "spend-gift-first-001"
    );

    var wallet = readWallet(mock, "finance-004");

    assert.strictEqual(operation.status, "pending");
    assert.strictEqual(operation.giftDebited, 30);
    assert.strictEqual(operation.personalDebited, 20);
    assert.strictEqual(wallet.giftCoins, 0);
    assert.strictEqual(wallet.personalCoins, 80);
  });

  test("spendCoins rejects insufficient balance without changing wallet", function () {
    var mock = createMock();
    seedWallet(mock, "finance-005", 10, 5, 0);

    assert.throws(function () {
      Engine.spendCoins(
        mock, "finance-005", 16, "spend-insufficient-001"
      );
    }, /Insufficient coin balance/);

    var wallet = readWallet(mock, "finance-005");

    assert.strictEqual(wallet.personalCoins, 10);
    assert.strictEqual(wallet.giftCoins, 5);
    assert.strictEqual(readOperation(
      mock, "finance-005", "spend-insufficient-001"
    ), null);
  });

  test("repeated identical operation ID does not apply credit twice", function () {
    var mock = createMock();
    seedWallet(mock, "finance-006", 10, 0, 0);

    var first = Engine.creditPersonalCoins(
      mock, "finance-006", 25, "credit-idempotent-001"
    );

    var second = Engine.creditPersonalCoins(
      mock, "finance-006", 25, "credit-idempotent-001"
    );

    var wallet = readWallet(mock, "finance-006");

    assert.strictEqual(first.operationId, second.operationId);
    assert.strictEqual(wallet.personalCoins, 35);
    assert.strictEqual(mock.dump(OPERATION_COLLECTION, "finance-006").length, 1);
  });

  test("reusing operation ID for a different request is rejected", function () {
    var mock = createMock();
    seedWallet(mock, "finance-007", 10, 0, 0);

    Engine.creditPersonalCoins(
      mock, "finance-007", 25, "credit-conflict-001"
    );

    assert.throws(function () {
      Engine.creditGiftCoins(
        mock, "finance-007", 25, "credit-conflict-001"
      );
    }, /already used for another request/);

    var wallet = readWallet(mock, "finance-007");

    assert.strictEqual(wallet.personalCoins, 35);
    assert.strictEqual(wallet.giftCoins, 0);
  });

  test("invalid amount and operation identity are rejected", function () {
    var mock = createMock();
    seedWallet(mock, "finance-008", 100, 0, 0);

    assert.throws(function () {
      Engine.creditPersonalCoins(
        mock, "finance-008", 0, "credit-invalid-001"
      );
    }, /Invalid financial amount/);

    assert.throws(function () {
      Engine.creditPersonalCoins(
        mock, "finance-008", 10, "short"
      );
    }, /Invalid operation ID/);

    assert.throws(function () {
      Engine.creditPersonalCoins(
        mock, "", 10, "credit-invalid-002"
      );
    }, /User ID is required/);

    assert.strictEqual(readWallet(mock, "finance-008").personalCoins, 100);
  });

  test("failure before atomic commit leaves wallet and operation unchanged", function () {
    var mock = createFaultMock("writeBeforeCommit", 2);
    seedWallet(mock, "finance-009", 100, 0, 0);

    assert.throws(function () {
      Engine.creditPersonalCoins(
        mock, "finance-009", 50, "credit-before-commit-001"
      );
    }, /Injected delayed failure before commit/);

    assert.strictEqual(readWallet(mock, "finance-009").personalCoins, 100);
    assert.strictEqual(readOperation(
      mock, "finance-009", "credit-before-commit-001"
    ), null);
  });

  test("ambiguous failure after commit is resolved by reading operation", function () {
    var mock = createFaultMock("writeAfterCommit", 2);
    seedWallet(mock, "finance-010", 100, 0, 0);

    var operation = Engine.creditPersonalCoins(
      mock, "finance-010", 50, "credit-after-commit-001"
    );

    var wallet = readWallet(mock, "finance-010");

    assert.strictEqual(operation.status, "fulfilled");
    assert.strictEqual(wallet.personalCoins, 150);
    assert.strictEqual(mock.dump(
      OPERATION_COLLECTION, "finance-010"
    ).length, 1);
  });

  test("partial acknowledgement is resolved without duplicate credit", function () {
    var mock = createFaultMock("partialAck", 2);
    seedWallet(mock, "finance-011", 100, 0, 0);

    var operation = Engine.creditPersonalCoins(
      mock, "finance-011", 50, "credit-partial-ack-001"
    );

    var wallet = readWallet(mock, "finance-011");

    assert.strictEqual(operation.status, "fulfilled");
    assert.strictEqual(wallet.personalCoins, 150);
    assert.strictEqual(mock.dump(
      OPERATION_COLLECTION, "finance-011"
    ).length, 1);
  });

  test("recovery can mark a pending spend as fulfilled", function () {
    var mock = createMock();
    seedWallet(mock, "finance-012", 100, 0, 0);

    Engine.spendCoins(
      mock, "finance-012", 30, "spend-fulfilled-001"
    );

    var stored = readOperation(
      mock, "finance-012", "spend-fulfilled-001"
    );

    var result = Recovery.resolve(
      mock,
      "finance-012",
      "spend-fulfilled-001",
      function () {
        return "fulfilled";
      }
    );

    assert.strictEqual(stored.value.status, "pending");
    assert.strictEqual(result.status, "fulfilled");
    assert.strictEqual(readWallet(mock, "finance-012").personalCoins, 70);
  });

  test("unknown operation is refunded only after verified failure and only once", function () {
    var mock = createMock();
    seedWallet(mock, "finance-013", 100, 20, 0);

    Engine.spendCoins(
      mock, "finance-013", 50, "spend-refund-001"
    );

    var unknown = Recovery.resolve(
      mock,
      "finance-013",
      "spend-refund-001",
      function () {
        return "unknown";
      }
    );

    assert.strictEqual(unknown.status, "unknown");
    assert.strictEqual(readWallet(mock, "finance-013").personalCoins, 70);
    assert.strictEqual(readWallet(mock, "finance-013").giftCoins, 0);

    var refunded = Recovery.resolve(
      mock,
      "finance-013",
      "spend-refund-001",
      function () {
        return "failed";
      }
    );

    assert.strictEqual(refunded.status, "refunded");
    assert.strictEqual(typeof refunded.refundId, "string");
    assert.notStrictEqual(refunded.refundId.length, 0);

    var walletAfterRefund = readWallet(mock, "finance-013");

    assert.strictEqual(walletAfterRefund.personalCoins, 100);
    assert.strictEqual(walletAfterRefund.giftCoins, 20);

    var repeated = Recovery.resolve(
      mock,
      "finance-013",
      "spend-refund-001",
      function () {
        return "failed";
      }
    );

    assert.strictEqual(repeated.status, "refunded");
    assert.strictEqual(repeated.refundId, refunded.refundId);
    assert.strictEqual(readWallet(mock, "finance-013").personalCoins, 100);
    assert.strictEqual(readWallet(mock, "finance-013").giftCoins, 20);
  });

  test("active wallet lock blocks a new financial operation", function () {
    var mock = createMock();
    seedWallet(mock, "finance-014", 100, 0, 0);

    mock.seed({
      collection: LOCK_COLLECTION,
      key: "finance-014",
      userId: "finance-014",
      value: {
        userId: "finance-014",
        token: "another-active-lock",
        leaseUntil: Date.now() + 60000,
        schemaVersion: 1
      }
    });

    assert.throws(function () {
      Engine.creditPersonalCoins(
        mock, "finance-014", 10, "credit-locked-001"
      );
    }, /Wallet is busy/);

    assert.strictEqual(readWallet(mock, "finance-014").personalCoins, 100);
    assert.strictEqual(readOperation(
      mock, "finance-014", "credit-locked-001"
    ), null);
  });

  test("listUnresolved returns pending operations and paginates", function () {
    var mock = createMock();
    seedWallet(mock, "finance-015", 1000, 0, 0);

    for (var i = 0; i < 101; i += 1) {
      var suffix = String(i).padStart(3, "0");

      Engine.spendCoins(
        mock,
        "finance-015",
        1,
        "spend-page-" + suffix
      );
    }

    var firstPage = Recovery.listUnresolved(mock, "finance-015");

    assert.strictEqual(firstPage.operations.length, 100);
    assert.strictEqual(firstPage.hasMore, true);
    assert.strictEqual(typeof firstPage.nextCursor, "string");

    var secondPage = Recovery.listUnresolved(
      mock,
      "finance-015",
      firstPage.nextCursor
    );

    assert.strictEqual(secondPage.operations.length, 1);
    assert.strictEqual(secondPage.hasMore, false);
    assert.strictEqual(secondPage.nextCursor, null);
  });

  test("competing credits preserve both updates after retry", function () {
    var mock = createContendedMock(
      "finance-016",
      function (nk) {
        return Engine.creditPersonalCoins(
          nk, "finance-016", 40, "credit-race-first-001"
        );
      }
    );

    seedWallet(mock, "finance-016", 100, 0, 0);

    assert.throws(function () {
      Engine.creditPersonalCoins(
        mock, "finance-016", 30, "credit-race-second-001"
      );
    }, /Could not verify wallet lock acquisition/);

    assert.strictEqual(
      mock.competitorResult.status,
      "fulfilled"
    );

    var retry = Engine.creditPersonalCoins(
      mock, "finance-016", 30, "credit-race-second-001"
    );

    assert.strictEqual(retry.status, "fulfilled");
    assert.strictEqual(readWallet(mock, "finance-016").personalCoins, 170);
    assert.strictEqual(mock.dump(
      OPERATION_COLLECTION, "finance-016"
    ).length, 2);
  });

  test("competing duplicate requests apply the operation only once", function () {
    var mock = createContendedMock(
      "finance-017",
      function (nk) {
        return Engine.creditPersonalCoins(
          nk, "finance-017", 40, "credit-race-duplicate-001"
        );
      }
    );

    seedWallet(mock, "finance-017", 100, 0, 0);

    assert.throws(function () {
      Engine.creditPersonalCoins(
        mock, "finance-017", 40, "credit-race-duplicate-001"
      );
    }, /Could not verify wallet lock acquisition/);

    var retry = Engine.creditPersonalCoins(
      mock, "finance-017", 40, "credit-race-duplicate-001"
    );

    assert.strictEqual(retry.status, "fulfilled");
    assert.strictEqual(readWallet(mock, "finance-017").personalCoins, 140);
    assert.strictEqual(mock.dump(
      OPERATION_COLLECTION, "finance-017"
    ).length, 1);
  });

  test("competing spends cannot overspend the wallet", function () {
    var mock = createContendedMock(
      "finance-018",
      function (nk) {
        return Engine.spendCoins(
          nk, "finance-018", 80, "spend-race-first-001"
        );
      }
    );

    seedWallet(mock, "finance-018", 100, 0, 0);

    assert.throws(function () {
      Engine.spendCoins(
        mock, "finance-018", 80, "spend-race-second-001"
      );
    }, /Could not verify wallet lock acquisition/);

    assert.throws(function () {
      Engine.spendCoins(
        mock, "finance-018", 80, "spend-race-second-001"
      );
    }, /Insufficient coin balance/);

    assert.strictEqual(readWallet(mock, "finance-018").personalCoins, 20);
    assert.strictEqual(mock.dump(
      OPERATION_COLLECTION, "finance-018"
    ).length, 1);
  });

  console.log("");
  console.log(
    "Financial Engine tests passed: " +
    passed +
    "/18"
  );

  return passed;
}

module.exports = runFinancialEngineTests;
