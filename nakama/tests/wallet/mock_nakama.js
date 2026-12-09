
"use strict";

var assert = require("assert");

function clone(value) {
  if (value === undefined) {
    return undefined;
  }

  return JSON.parse(JSON.stringify(value));
}

function storageKey(collection, key, userId) {
  return collection + "\u0000" + key + "\u0000" + (userId || "");
}

function createMockNakama(options) {
  options = options || {};

  var records = new Map();
  var versionCounter = 0;
  var uuidCounter = 0;

  var faults = {
    writeBeforeCommit: 0,
    writeAfterCommit: 0,
    partialAck: 0,
    read: 0,
    list: 0
  };

  function nextVersion() {
    versionCounter += 1;
    return "mock-version-" + versionCounter;
  }

  function nextUuid() {
    uuidCounter += 1;
    return (
      "00000000-0000-4000-8000-" +
      String(uuidCounter).padStart(12, "0")
    );
  }

  function consumeFault(name) {
    if (faults[name] > 0) {
      faults[name] -= 1;
      return true;
    }

    return false;
  }

  function validateReadRequest(request) {
    if (
      !request ||
      typeof request.collection !== "string" ||
      request.collection.length === 0 ||
      typeof request.key !== "string" ||
      request.key.length === 0
    ) {
      throw new Error("Invalid storage read request");
    }
  }

  function validateWriteRequest(request) {
    if (
      !request ||
      typeof request.collection !== "string" ||
      request.collection.length === 0 ||
      typeof request.key !== "string" ||
      request.key.length === 0 ||
      typeof request.userId !== "string" ||
      request.userId.length === 0 ||
      !request.value ||
      typeof request.value !== "object" ||
      Array.isArray(request.value) ||
      typeof request.version !== "string"
    ) {
      throw new Error("Invalid storage write request");
    }

    if (
      request.permissionRead !== 0 &&
      request.permissionRead !== 1 &&
      request.permissionRead !== 2
    ) {
      throw new Error("Invalid storage permissionRead");
    }

    if (
      request.permissionWrite !== 0 &&
      request.permissionWrite !== 1 &&
      request.permissionWrite !== 2
    ) {
      throw new Error("Invalid storage permissionWrite");
    }
  }

  function storageRead(requests) {
    if (consumeFault("read")) {
      throw new Error("Injected storageRead failure");
    }

    if (!Array.isArray(requests)) {
      throw new Error("storageRead expects an array");
    }

    var result = [];

    for (var i = 0; i < requests.length; i += 1) {
      var request = requests[i];
      validateReadRequest(request);

      var id = storageKey(
        request.collection,
        request.key,
        request.userId
      );

      var record = records.get(id);

      if (!record) {
        continue;
      }

      if (
        request.userId &&
        record.userId !== request.userId
      ) {
        continue;
      }

      result.push({
        collection: record.collection,
        key: record.key,
        userId: record.userId,
        value: clone(record.value),
        version: record.version,
        permissionRead: record.permissionRead,
        permissionWrite: record.permissionWrite,
        createTime: record.createTime,
        updateTime: record.updateTime
      });
    }

    return result;
  }

  function storageWrite(requests) {
    if (!Array.isArray(requests) || requests.length === 0) {
      throw new Error("storageWrite expects a non-empty array");
    }

    if (consumeFault("writeBeforeCommit")) {
      throw new Error("Injected failure before storage commit");
    }

    var seen = new Set();
    var prepared = [];

    // Validate the complete batch before changing storage.
    for (var i = 0; i < requests.length; i += 1) {
      var request = requests[i];
      validateWriteRequest(request);

      var id = storageKey(
        request.collection,
        request.key,
        request.userId
      );

      if (seen.has(id)) {
        throw new Error("Duplicate key in atomic storage batch");
      }

      seen.add(id);

      var current = records.get(id);

      if (request.version === "*") {
        if (current) {
          throw new Error("Storage CAS create conflict");
        }
      } else {
        if (!current || current.version !== request.version) {
          throw new Error("Storage CAS version conflict");
        }
      }

      prepared.push({
        id: id,
        request: request,
        current: current || null
      });
    }

    // Commit all records only after every request passes validation.
    var now = new Date().toISOString();
    var acknowledgements = [];

    for (var j = 0; j < prepared.length; j += 1) {
      var item = prepared[j];
      var req = item.request;
      var version = nextVersion();

      var record = {
        collection: req.collection,
        key: req.key,
        userId: req.userId,
        value: clone(req.value),
        version: version,
        permissionRead: req.permissionRead,
        permissionWrite: req.permissionWrite,
        createTime: item.current
          ? item.current.createTime
          : now,
        updateTime: now
      };

      records.set(item.id, record);

      acknowledgements.push({
        collection: req.collection,
        key: req.key,
        userId: req.userId,
        version: version
      });
    }

    // Simulate a committed write whose response was lost.
    if (consumeFault("writeAfterCommit")) {
      throw new Error("Injected ambiguous failure after storage commit");
    }

    // Simulate an incomplete acknowledgement after the atomic commit.
    if (consumeFault("partialAck")) {
      return acknowledgements.slice(
        0,
        Math.max(0, acknowledgements.length - 1)
      );
    }

    return acknowledgements;
  }

  function storageList(userId, collection, limit, cursor) {
    if (consumeFault("list")) {
      throw new Error("Injected storageList failure");
    }

    if (
      typeof userId !== "string" ||
      userId.length === 0 ||
      typeof collection !== "string" ||
      collection.length === 0
    ) {
      throw new Error("Invalid storageList arguments");
    }

    limit = typeof limit === "number" && limit > 0
      ? Math.floor(limit)
      : 100;

    var offset = 0;

    if (cursor !== undefined && cursor !== null && cursor !== "") {
      offset = Number(cursor);

      if (
        !Number.isSafeInteger(offset) ||
        offset < 0
      ) {
        throw new Error("Invalid storageList cursor");
      }
    }

    var matching = [];

    records.forEach(function (record) {
      if (
        record.collection === collection &&
        record.userId === userId
      ) {
        matching.push(record);
      }
    });

    matching.sort(function (a, b) {
      if (a.key < b.key) {
        return -1;
      }

      if (a.key > b.key) {
        return 1;
      }

      return 0;
    });

    var page = matching.slice(offset, offset + limit);
    var nextOffset = offset + page.length;

    return {
      objects: page.map(function (record) {
        return {
          collection: record.collection,
          key: record.key,
          userId: record.userId,
          value: clone(record.value),
          version: record.version,
          permissionRead: record.permissionRead,
          permissionWrite: record.permissionWrite,
          createTime: record.createTime,
          updateTime: record.updateTime
        };
      }),
      cursor: nextOffset < matching.length
        ? String(nextOffset)
        : null
    };
  }

  function injectFault(name, count) {
    if (!Object.prototype.hasOwnProperty.call(faults, name)) {
      throw new Error("Unknown mock fault: " + name);
    }

    count = count === undefined ? 1 : count;

    assert(
      Number.isSafeInteger(count) && count >= 0,
      "Fault count must be a non-negative safe integer"
    );

    faults[name] += count;
  }

  function seed(request) {
    validateWriteRequest({
      collection: request.collection,
      key: request.key,
      userId: request.userId,
      value: request.value,
      version: "*",
      permissionRead: request.permissionRead === undefined
        ? 0
        : request.permissionRead,
      permissionWrite: request.permissionWrite === undefined
        ? 0
        : request.permissionWrite
    });

    var id = storageKey(
      request.collection,
      request.key,
      request.userId
    );

    if (records.has(id)) {
      throw new Error("Seed record already exists");
    }

    var now = new Date().toISOString();

    records.set(id, {
      collection: request.collection,
      key: request.key,
      userId: request.userId,
      value: clone(request.value),
      version: nextVersion(),
      permissionRead: request.permissionRead === undefined
        ? 0
        : request.permissionRead,
      permissionWrite: request.permissionWrite === undefined
        ? 0
        : request.permissionWrite,
      createTime: now,
      updateTime: now
    });
  }

  function dump(collection, userId) {
    var result = [];

    records.forEach(function (record) {
      if (
        (!collection || record.collection === collection) &&
        (!userId || record.userId === userId)
      ) {
        result.push(clone(record));
      }
    });

    return result;
  }

  function clear() {
    records.clear();
    versionCounter = 0;
    uuidCounter = 0;

    Object.keys(faults).forEach(function (name) {
      faults[name] = 0;
    });
  }

  return {
    storageRead: storageRead,
    storageWrite: storageWrite,
    storageList: storageList,
    uuidv4: nextUuid,

    injectFault: injectFault,
    seed: seed,
    dump: dump,
    clear: clear,

    getRecordCount: function () {
      return records.size;
    }
  };
}

module.exports = {
  createMockNakama: createMockNakama
};
