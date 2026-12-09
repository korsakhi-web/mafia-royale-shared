namespace MafiaRoyale {
  export namespace Rooms {
    export const GameStatuses = {
      WAITING: "waiting",
      IN_PROGRESS: "in_progress",
      FINISHED: "finished"
    };

    export const RoomLockModes = {
      OPEN: "open",
      CLOSED: "closed",
      PASSWORD: "password"
    };

    function hashArrayBufferToHex(buffer: ArrayBuffer): string {
      var bytes = new Uint8Array(buffer);
      var result = "";

      for (var i = 0; i < bytes.length; i++) {
        var hex = bytes[i].toString(16);
        result += hex.length === 1 ? "0" + hex : hex;
      }

      return result;
    }

    export function createRoomPasswordCredentials(
      nk: nkruntime.Nakama,
      env: {[key: string]: string},
      password: string
    ): { passwordHash: string; passwordSalt: string } {
      var secret = env["MAFIA_ROOM_SECRET"];

      if (typeof secret !== "string" || secret.length < 32) {
        throw new Error("Room password secret is not configured");
      }

      var salt = nk.uuidv4();
      var hash = nk.hmacSha256Hash(salt + ":" + password, secret);

      return {
        passwordHash: hashArrayBufferToHex(hash),
        passwordSalt: salt
      };
    }

    export function verifyRoomPassword(
      nk: nkruntime.Nakama,
      env: {[key: string]: string},
      password: string,
      salt: string,
      expectedHash: string
    ): boolean {
      var secret = env["MAFIA_ROOM_SECRET"];

      if (
        typeof secret !== "string" ||
        secret.length < 32 ||
        typeof password !== "string" ||
        typeof salt !== "string" ||
        typeof expectedHash !== "string"
      ) {
        return false;
      }

      var actualHash = hashArrayBufferToHex(
        nk.hmacSha256Hash(salt + ":" + password, secret)
      );

      var difference = actualHash.length ^ expectedHash.length;
      var maxLength = Math.max(actualHash.length, expectedHash.length);

      for (var i = 0; i < maxLength; i++) {
        var actualCode = i < actualHash.length ? actualHash.charCodeAt(i) : 0;
        var expectedCode = i < expectedHash.length ? expectedHash.charCodeAt(i) : 0;
        difference |= actualCode ^ expectedCode;
      }

      return difference === 0;
    }

    export interface RoomJoinAuthorization {
      userId: string;
      expiresAt: number;
    }

    export interface RoomPlayer {
      userId: string;
      sessionId: string;
      node: string;
      username: string;
      seatNumber: number;
      isAlive: boolean;
      deathReason: string | null;
      disconnectState: DisconnectState;
      waitingDisconnectedAt: number | null;
    }

    export interface RoomSpecialSeat {
      userId: string;
      sessionId: string;
      username: string;
      globalRole: string;
      disconnectedAt: number | null;
    }

    export interface RoomGhostObserver {
      userId: string;
      sessionId: string;
      disconnectedAt: number | null;
    }

    export const RecoveryStatuses = {
      NORMAL: "normal",
      SERVER_OUTAGE: "server_outage",
      RECONNECTING: "reconnecting",
      ABORTED: "aborted"
    };

    export interface PlayerReconnectState {
      userId: string;
      startedAt: number;
      deadlineAt: number;
      reconnected: boolean;
      processed: boolean;
    }

    export interface RoomRecoveryState {
      status: string;
      outageStartedAt: number | null;
      outageDeadlineAt: number | null;
      restoredAt: number | null;
      pendingReconnectUserIds: string[];
      playerReconnects: PlayerReconnectState[];
    }

    export interface RoomState {
      roomId: string;
      roomName: string;
      capacity: number;
      snapshotVersion: string;
      lastSnapshotAt: number;
      snapshotMatchIdPending: boolean;
      recoveryLockToken: string | null;
      recoveryLockVersion: string | null;
      groupId: string;
      roomOwnerId: string;
      deleteRequested: boolean;
      lockMode: string;
      passwordHash: string | null;
      passwordSalt: string | null;
      joinAuthorizations: RoomJoinAuthorization[];
      bannedPlayerIds: string[];
      kickedPlayerIds: string[];
      newJoinsBlocked: boolean;
      gameStatus: string;
      currentPhase: string | null;
      selectedScenario: ScenarioDefinition | null;
      scenarioRuntime: ScenarioRuntime | null;
      roomLighting: string;
      timeSettings: RoomTimeSettings;
      players: RoomPlayer[];
      godOneUserId: string | null;
      godTwoUserId: string | null;
      godOnePlayer: RoomPlayer | null;
      godTwoPlayer: RoomPlayer | null;
      godOneDisconnectedAt: number | null;
      godTwoDisconnectedAt: number | null;
      godSelectionOrder: string[];
      specialSeats: RoomSpecialSeat[];
      ghostObservers: RoomGhostObserver[];
      recovery: RoomRecoveryState;
    }
  }
}


namespace MafiaRoyale {
  export namespace Rooms {
    export function createRoomRecoveryState(): RoomRecoveryState {
      return {
        status: RecoveryStatuses.NORMAL,
        outageStartedAt: null,
        outageDeadlineAt: null,
        restoredAt: null,
        pendingReconnectUserIds: [],
        playerReconnects: []
      };
    }
  }
}
