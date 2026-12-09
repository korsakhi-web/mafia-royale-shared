namespace MafiaRoyale {
  export namespace Rooms {
    export const RoomStorage = {
      COLLECTION: "mafia_royale_rooms",
      REGISTRY_KEY: "active_rooms",
      SCHEMA_VERSION: 1,
      SNAPSHOT_INTERVAL_MS: 30 * 1000
    };

    export interface StoredRoomSnapshot {
      roomId: string;
      matchId: string;
      roomOwnerId: string;
      savedAt: number;
      schemaVersion: number;
      state: RoomState;
    }

    export interface StoredRoomSnapshotResult {
      snapshot: StoredRoomSnapshot;
      version: string;
    }

    export interface ActiveRoomRegistry {
      roomIds: string[];
      schemaVersion: number;
      updatedAt: number;
    }

    export interface StoredRoomRegistryResult {
      registry: ActiveRoomRegistry;
      version: string;
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function saveRoomSnapshot(
      nk: nkruntime.Nakama,
      snapshot: StoredRoomSnapshot,
      version: string
    ): string {
      if (
        !snapshot.roomId ||
        !snapshot.matchId ||
        !snapshot.roomOwnerId ||
        !snapshot.state ||
        snapshot.state.roomId !== snapshot.roomId ||
        !snapshot.state.groupId ||
        snapshot.schemaVersion !== RoomStorage.SCHEMA_VERSION ||
        typeof snapshot.savedAt !== "number" ||
        !isFinite(snapshot.savedAt)
      ) {
        throw new Error("Invalid room snapshot");
      }

      if (version !== "*" && (!version || version.length === 0)) {
        throw new Error("Invalid room storage version");
      }

      var acknowledgements = nk.storageWrite([{
        collection: RoomStorage.COLLECTION,
        key: snapshot.roomId,
        userId: "",
        value: {
          roomId: snapshot.roomId,
          matchId: snapshot.matchId,
          roomOwnerId: snapshot.roomOwnerId,
          savedAt: snapshot.savedAt,
          schemaVersion: snapshot.schemaVersion,
          state: snapshot.state
        },
        version: version,
        permissionRead: 0,
        permissionWrite: 0
      }]);

      if (
        !acknowledgements ||
        acknowledgements.length !== 1 ||
        typeof acknowledgements[0].version !== "string" ||
        acknowledgements[0].version.length === 0
      ) {
        throw new Error("Room snapshot storage write failed");
      }

      return acknowledgements[0].version;
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function loadRoomSnapshot(
      nk: nkruntime.Nakama,
      roomId: string
    ): StoredRoomSnapshotResult | null {
      if (!roomId) {
        throw new Error("Invalid room ID");
      }

      var objects = nk.storageRead([{
        collection: RoomStorage.COLLECTION,
        key: roomId,
        userId: ""
      }]);

      if (!objects || objects.length === 0) {
        return null;
      }

      var stored = objects[0];
      var value = stored.value as any;

      if (value && value.state && typeof value.state === "object") {
        if (
          typeof value.state.roomName !== "string" ||
          value.state.roomName.length === 0
        ) {
          value.state.roomName = "اتاق قدیمی";
        }

        if (
          typeof value.state.capacity !== "number" ||
          Math.floor(value.state.capacity) !== value.state.capacity ||
          value.state.capacity < 6 ||
          value.state.capacity > Limits.MAX_PLAYERS
        ) {
          value.state.capacity = Limits.MAX_PLAYERS;
        }

        if (typeof value.state.selectedScenario === "undefined") {
          value.state.selectedScenario = null;
        }

        if (typeof value.state.scenarioRuntime === "undefined") {
          value.state.scenarioRuntime = null;
        }

        if (typeof value.state.recovery === "undefined" || value.state.recovery === null) {
          value.state.recovery = createRoomRecoveryState();
        }
        if (typeof value.state.godOneDisconnectedAt === "undefined") {
          value.state.godOneDisconnectedAt = null;
        }

        if (typeof value.state.godTwoDisconnectedAt === "undefined") {
          value.state.godTwoDisconnectedAt = null;
        }

        if (typeof value.state.godOnePlayer === "undefined") {
          value.state.godOnePlayer = null;
        }

        if (typeof value.state.godTwoPlayer === "undefined") {
          value.state.godTwoPlayer = null;
        }

        if (typeof value.state.deleteRequested === "undefined") {
          value.state.deleteRequested = false;
        }

        if (typeof value.state.snapshotMatchIdPending === "undefined") {
          value.state.snapshotMatchIdPending = false;
        }

        if (typeof value.state.lockMode === "undefined") {
          value.state.lockMode = RoomLockModes.OPEN;
        }

        if (typeof value.state.passwordHash === "undefined") {
          value.state.passwordHash = null;
        }

        if (typeof value.state.passwordSalt === "undefined") {
          value.state.passwordSalt = null;
        }

        if (!Array.isArray(value.state.joinAuthorizations)) {
          value.state.joinAuthorizations = [];
        }

        if (!Array.isArray(value.state.bannedPlayerIds)) {
          value.state.bannedPlayerIds = [];
        }
        if (!Array.isArray(value.state.kickedPlayerIds)) {
          value.state.kickedPlayerIds = [];
        }
        if (typeof value.state.newJoinsBlocked !== "boolean") {
          value.state.newJoinsBlocked = false;
        }

        if (Array.isArray(value.state.players)) {
          for (var i = 0; i < value.state.players.length; i++) {
            if (typeof value.state.players[i].waitingDisconnectedAt === "undefined") {
              value.state.players[i].waitingDisconnectedAt = null;
            }

            if (
              !value.state.players[i].disconnectState ||
              typeof value.state.players[i].disconnectState !== "object"
            ) {
              value.state.players[i].disconnectState = createDisconnectState();
            } else {
              var disconnectState = value.state.players[i].disconnectState;

              if (typeof disconnectState.dayDisconnectedSince === "undefined") disconnectState.dayDisconnectedSince = null;
              if (typeof disconnectState.disconnectPhase === "undefined") disconnectState.disconnectPhase = null;
              if (typeof disconnectState.dayDisconnectedTotalMs === "undefined") disconnectState.dayDisconnectedTotalMs = 0;
              if (typeof disconnectState.nightDisconnectedSince === "undefined") disconnectState.nightDisconnectedSince = null;
              if (typeof disconnectState.disconnected === "undefined") disconnectState.disconnected = false;
              if (typeof disconnectState.disconnectKilled === "undefined") disconnectState.disconnectKilled = false;
              if (typeof disconnectState.disconnectHistoryRecorded === "undefined") disconnectState.disconnectHistoryRecorded = false;
            }
          }
        }

        if (Array.isArray(value.state.specialSeats)) {
          for (var j = 0; j < value.state.specialSeats.length; j++) {
            if (typeof value.state.specialSeats[j].disconnectedAt === "undefined") {
              value.state.specialSeats[j].disconnectedAt = null;
            }
          }
        }

        if (Array.isArray(value.state.ghostObservers)) {
          for (var k = 0; k < value.state.ghostObservers.length; k++) {
            if (typeof value.state.ghostObservers[k].disconnectedAt === "undefined") {
              value.state.ghostObservers[k].disconnectedAt = null;
            }
          }
        }
      }

      if (
        value.roomId !== roomId ||
        typeof value.matchId !== "string" ||
        value.matchId.length === 0 ||
        typeof value.roomOwnerId !== "string" ||
        value.roomOwnerId.length === 0 ||
        typeof value.savedAt !== "number" ||
        !isFinite(value.savedAt) ||
        value.schemaVersion !== RoomStorage.SCHEMA_VERSION ||
        !value.state ||
        value.state.roomId !== roomId ||
        typeof value.state.roomName !== "string" ||
        value.state.roomName.length === 0 ||
        typeof value.state.capacity !== "number" ||
        Math.floor(value.state.capacity) !== value.state.capacity ||
        value.state.capacity < 6 ||
        value.state.capacity > Limits.MAX_PLAYERS ||
        typeof value.state.groupId !== "string" ||
        value.state.groupId.length === 0 ||
        value.state.roomOwnerId !== value.roomOwnerId ||
        typeof stored.version !== "string" ||
        stored.version.length === 0
      ) {
        throw new Error("Invalid stored room snapshot");
      }

      value.state.snapshotVersion = stored.version;
      value.state.lastSnapshotAt = value.savedAt;

      return {
        snapshot: {
          roomId: value.roomId,
          matchId: value.matchId,
          roomOwnerId: value.roomOwnerId,
          savedAt: value.savedAt,
          schemaVersion: value.schemaVersion,
          state: value.state as RoomState
        },
        version: stored.version
      };
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function loadActiveRoomRegistry(
      nk: nkruntime.Nakama
    ): StoredRoomRegistryResult | null {
      var objects = nk.storageRead([{
        collection: RoomStorage.COLLECTION,
        key: RoomStorage.REGISTRY_KEY,
        userId: ""
      }]);

      if (!objects || objects.length === 0) {
        return null;
      }

      var stored = objects[0];
      var value = stored.value as any;

      if (
        !Array.isArray(value.roomIds) ||
        value.roomIds.some(function (id: any) {
          return typeof id !== "string" || id.length === 0;
        }) ||
        value.schemaVersion !== RoomStorage.SCHEMA_VERSION ||
        typeof value.updatedAt !== "number" ||
        !isFinite(value.updatedAt) ||
        typeof stored.version !== "string" ||
        stored.version.length === 0
      ) {
        throw new Error("Invalid active room registry");
      }

      return {
        registry: {
          roomIds: value.roomIds.slice(),
          schemaVersion: value.schemaVersion,
          updatedAt: value.updatedAt
        },
        version: stored.version
      };
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function addRoomToRegistry(
      nk: nkruntime.Nakama,
      roomId: string,
      nowMs: number
    ): string {
      if (!roomId || !isFinite(nowMs)) {
        throw new Error("Invalid room registry update");
      }

      for (var attempt = 0; attempt < 5; attempt++) {
        var stored = loadActiveRoomRegistry(nk);
        var roomIds = stored ? stored.registry.roomIds.slice() : [];

        if (roomIds.indexOf(roomId) !== -1) {
          return stored ? stored.version : "";
        }

        roomIds.push(roomId);

        try {
          var acknowledgements = nk.storageWrite([{
            collection: RoomStorage.COLLECTION,
            key: RoomStorage.REGISTRY_KEY,
            userId: "",
            value: {
              roomIds: roomIds,
              schemaVersion: RoomStorage.SCHEMA_VERSION,
              updatedAt: nowMs
            },
            version: stored ? stored.version : "*",
            permissionRead: 0,
            permissionWrite: 0
          }]);

          if (
            acknowledgements &&
            acknowledgements.length === 1 &&
            acknowledgements[0].version
          ) {
            return acknowledgements[0].version;
          }
        } catch (error) {
          if (attempt === 4) {
            throw new Error("Active room registry update failed after retries");
          }
        }
      }

      throw new Error("Active room registry update failed after retries");
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function removeRoomFromRegistry(
      nk: nkruntime.Nakama,
      roomId: string,
      nowMs: number
    ): string {
      if (!roomId || !isFinite(nowMs)) {
        throw new Error("Invalid room registry update");
      }

      for (var attempt = 0; attempt < 5; attempt++) {
        var stored = loadActiveRoomRegistry(nk);

        if (stored === null) {
          return "";
        }

        var roomIds = stored.registry.roomIds.filter(
          function (id: string) {
            return id !== roomId;
          }
        );

        if (roomIds.length === stored.registry.roomIds.length) {
          return stored.version;
        }

        try {
          var acknowledgements = nk.storageWrite([{
            collection: RoomStorage.COLLECTION,
            key: RoomStorage.REGISTRY_KEY,
            userId: "",
            value: {
              roomIds: roomIds,
              schemaVersion: RoomStorage.SCHEMA_VERSION,
              updatedAt: nowMs
            },
            version: stored.version,
            permissionRead: 0,
            permissionWrite: 0
          }]);

          if (
            acknowledgements &&
            acknowledgements.length === 1 &&
            acknowledgements[0].version
          ) {
            return acknowledgements[0].version;
          }
        } catch (error) {
          if (attempt === 4) {
            throw new Error("Active room registry removal failed after retries");
          }
        }
      }

      throw new Error("Active room registry removal failed after retries");
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function deleteRoomSnapshot(
      nk: nkruntime.Nakama,
      roomId: string,
      version: string
    ): void {
      if (!roomId || !version || version.length === 0) {
        throw new Error("Room ID and storage version are required");
      }

      var existingSnapshot = nk.storageRead([{
        collection: RoomStorage.COLLECTION,
        key: roomId,
        userId: ""
      }]);

      if (!existingSnapshot || existingSnapshot.length === 0) {
        return;
      }

      if (existingSnapshot[0].version !== version) {
        throw new Error("Room snapshot version changed before deletion");
      }

      nk.storageDelete([{
        collection: RoomStorage.COLLECTION,
        key: roomId,
        userId: "",
        version: version
      }]);
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function listStoredRoomSnapshots(
      nk: nkruntime.Nakama,
      limit: number,
      cursor?: string
    ): nkruntime.StorageObjectList {
      if (
        !isFinite(limit) ||
        Math.floor(limit) !== limit ||
        limit < 1 ||
        limit > 100
      ) {
        throw new Error("Invalid room storage page size");
      }

      var result = nk.storageList(
        "",
        RoomStorage.COLLECTION,
        limit,
        cursor,
        ""
      );

      if (result.objects) {
        result.objects = result.objects.filter(function (object) {
          return object.key !== RoomStorage.REGISTRY_KEY;
        });
      }

      return result;
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function saveRoomSnapshotForMatch(
      nk: nkruntime.Nakama,
      state: RoomState,
      matchId: string,
      nowMs: number
    ): void {
      var previousSnapshotAt = state.lastSnapshotAt;
      state.lastSnapshotAt = nowMs;

      try {
        var newVersion = saveRoomSnapshot(
          nk,
          {
            roomId: state.roomId,
            matchId: matchId,
            roomOwnerId: state.roomOwnerId,
            savedAt: nowMs,
            schemaVersion: RoomStorage.SCHEMA_VERSION,
            state: state
          },
          state.snapshotVersion || "*"
        );

        state.snapshotVersion = newVersion;
      } catch (error) {
        state.lastSnapshotAt = previousSnapshotAt;
        throw error;
      }
    }
  }
}


namespace MafiaRoyale {
  export namespace Rooms {
    export const ROOM_RECOVERY_LOCK_COLLECTION =
      "mafia_royale_room_recovery_locks";

    export const ROOM_RECOVERY_LOCK_TTL_MS = 30 * 1000;

    export interface RoomRecoveryLock {
      roomId: string;
      token: string;
      version: string;
    }

    export function acquireRoomRecoveryLock(
      nk: nkruntime.Nakama,
      roomId: string,
      nowMs: number
    ): RoomRecoveryLock | null {
      if (
        !roomId ||
        typeof roomId !== "string" ||
        !isFinite(nowMs)
      ) {
        throw new Error("Invalid room recovery lock request");
      }

      var token = nk.uuidv4();

      for (var attempt = 0; attempt < 3; attempt++) {
        var objects = nk.storageRead([{
          collection: ROOM_RECOVERY_LOCK_COLLECTION,
          key: roomId,
          userId: ""
        }]);

        var stored = objects && objects.length > 0
          ? objects[0]
          : null;

        var expectedVersion = "*";

        if (stored) {
          var value = stored.value as any;

          if (
            !value ||
            value.roomId !== roomId ||
            typeof value.token !== "string" ||
            value.token.length === 0 ||
            typeof value.expiresAt !== "number" ||
            !isFinite(value.expiresAt) ||
            typeof stored.version !== "string" ||
            stored.version.length === 0
          ) {
            return null;
          }

          if (value.expiresAt > nowMs) {
            return null;
          }

          expectedVersion = stored.version;
        }

        try {
          var acknowledgements = nk.storageWrite([{
            collection: ROOM_RECOVERY_LOCK_COLLECTION,
            key: roomId,
            userId: "",
            value: {
              roomId: roomId,
              token: token,
              expiresAt: nowMs + ROOM_RECOVERY_LOCK_TTL_MS
            },
            version: expectedVersion,
            permissionRead: 0,
            permissionWrite: 0
          }]);

          if (
            acknowledgements &&
            acknowledgements.length === 1 &&
            typeof acknowledgements[0].version === "string" &&
            acknowledgements[0].version.length > 0
          ) {
            return {
              roomId: roomId,
              token: token,
              version: acknowledgements[0].version
            };
          }
        } catch (error) {
          // Retry after a storage version conflict.
        }
      }

      return null;
    }

    export function releaseRoomRecoveryLock(
      nk: nkruntime.Nakama,
      lock: RoomRecoveryLock
    ): void {
      if (!lock || !lock.roomId || !lock.token || !lock.version) {
        return;
      }

      var objects = nk.storageRead([{
        collection: ROOM_RECOVERY_LOCK_COLLECTION,
        key: lock.roomId,
        userId: ""
      }]);

      if (!objects || objects.length === 0) {
        return;
      }

      var stored = objects[0];
      var value = stored.value as any;

      if (
        !value ||
        value.token !== lock.token ||
        stored.version !== lock.version
      ) {
        return;
      }

      nk.storageDelete([{
        collection: ROOM_RECOVERY_LOCK_COLLECTION,
        key: lock.roomId,
        userId: "",
        version: lock.version
      }]);
    }
  }
}
