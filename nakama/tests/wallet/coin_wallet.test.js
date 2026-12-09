
"use strict";

var assert = require("assert");

function runCoinWalletTests(MafiaRoyale, createMockNakama) {
  var Wallet = MafiaRoyale.Wallet;
  var COLLECTION = "mafia_royale_coin_wallets";
  var passed = 0;

  assert(
    Wallet &&
    typeof Wallet.createWallet === "function" &&
    typeof Wallet.getWallet === "function",
    "Wallet public API is unavailable"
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

  function readRecord(mock, userId) {
    var objects = mock.storageRead([{
      collection: COLLECTION,
      key: userId,
      userId: userId
    }]);

    return objects.length === 1 ? objects[0] : null;
  }

  test("createWallet creates an empty wallet", function () {
    var mock = createMock();
    var wallet = Wallet.createWallet(mock, "user-001");

    assert.deepEqual(wallet, {
      userId: "user-001",
      personalCoins: 0,
      giftCoins: 0,
      totalGems: 0,
      schemaVersion: 1
    });

    var stored = readRecord(mock, "user-001");

    assert(stored !== null);
    assert.strictEqual(stored.value.userId, "user-001");
    assert.strictEqual(stored.permissionRead, 0);
    assert.strictEqual(stored.permissionWrite, 0);
  });

  test("createWallet does not overwrite an existing wallet", function () {
    var mock = createMock();

    mock.seed({
      collection: COLLECTION,
      key: "user-002",
      userId: "user-002",
      value: {
        userId: "user-002",
        personalCoins: 120,
        giftCoins: 35,
        totalGems: 8,
        schemaVersion: 1
      }
    });

    var wallet = Wallet.createWallet(mock, "user-002");

    assert.strictEqual(wallet.personalCoins, 120);
    assert.strictEqual(wallet.giftCoins, 35);
    assert.strictEqual(wallet.totalGems, 8);
    assert.strictEqual(mock.getRecordCount(), 1);
  });

  test("getWallet reads an existing wallet", function () {
    var mock = createMock();

    mock.seed({
      collection: COLLECTION,
      key: "user-003",
      userId: "user-003",
      value: {
        userId: "user-003",
        personalCoins: 500,
        giftCoins: 75,
        totalGems: 20,
        schemaVersion: 1
      }
    });

    var wallet = Wallet.getWallet(mock, "user-003");

    assert.strictEqual(wallet.personalCoins, 500);
    assert.strictEqual(wallet.giftCoins, 75);
    assert.strictEqual(wallet.totalGems, 20);
    assert.strictEqual(mock.getRecordCount(), 1);
  });

  test("getWallet creates a wallet when none exists", function () {
    var mock = createMock();

    var wallet = Wallet.getWallet(mock, "user-004");

    assert.strictEqual(wallet.userId, "user-004");
    assert.strictEqual(wallet.personalCoins, 0);
    assert.strictEqual(wallet.giftCoins, 0);
    assert.strictEqual(wallet.totalGems, 0);
    assert.strictEqual(mock.getRecordCount(), 1);
  });

  test("wallets remain isolated between users", function () {
    var mock = createMock();

    Wallet.createWallet(mock, "user-005");
    Wallet.createWallet(mock, "user-006");

    var first = readRecord(mock, "user-005");
    var second = readRecord(mock, "user-006");

    assert(first !== null);
    assert(second !== null);
    assert.notStrictEqual(first.key, second.key);
    assert.strictEqual(first.userId, "user-005");
    assert.strictEqual(second.userId, "user-006");
    assert.strictEqual(mock.getRecordCount(), 2);
  });

  test("createWallet rejects an empty user ID", function () {
    var mock = createMock();

    assert.throws(function () {
      Wallet.createWallet(mock, "");
    }, /User ID is required/);
  });

  test("getWallet rejects an empty user ID", function () {
    var mock = createMock();

    assert.throws(function () {
      Wallet.getWallet(mock, "");
    }, /User ID is required/);
  });

  test("getWallet rejects invalid stored wallet data", function () {
    var mock = createMock();

    mock.seed({
      collection: COLLECTION,
      key: "user-007",
      userId: "user-007",
      value: {
        userId: "user-007",
        personalCoins: -10,
        giftCoins: 0,
        totalGems: 0,
        schemaVersion: 1
      }
    });

    assert.throws(function () {
      Wallet.getWallet(mock, "user-007");
    }, /Invalid wallet data/);
  });

  test("getWallet rejects a wallet belonging to another identity", function () {
    var mock = createMock();

    mock.seed({
      collection: COLLECTION,
      key: "user-008",
      userId: "user-008",
      value: {
        userId: "another-user",
        personalCoins: 100,
        giftCoins: 0,
        totalGems: 0,
        schemaVersion: 1
      }
    });

    assert.throws(function () {
      Wallet.getWallet(mock, "user-008");
    }, /Invalid wallet data/);
  });

  test("getWallet rejects an unsafe total coin balance", function () {
    var mock = createMock();

    mock.seed({
      collection: COLLECTION,
      key: "user-009",
      userId: "user-009",
      value: {
        userId: "user-009",
        personalCoins: 9007199254740991,
        giftCoins: 1,
        totalGems: 0,
        schemaVersion: 1
      }
    });

    assert.throws(function () {
      Wallet.getWallet(mock, "user-009");
    }, /Invalid wallet data/);
  });

  console.log("");
  console.log(
    "Coin Wallet tests passed: " +
    passed +
    "/10"
  );

  return passed;
}

module.exports = runCoinWalletTests;
