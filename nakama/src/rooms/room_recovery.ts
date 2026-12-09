namespace MafiaRoyale {
  export namespace Rooms {
    export const SERVER_OUTAGE_LIMIT_MS = 3 * 60 * 1000;
    export const PLAYER_RECONNECT_LIMIT_MS = 5 * 60 * 1000;
    export const RECOVERY_TIMEOUT_DEATH_REASON = "server_recovery_timeout";
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function startRoomServerOutage(
      recovery: RoomRecoveryState,
      nowMs: number
    ): RoomRecoveryState {
      if (recovery.status !== RecoveryStatuses.NORMAL) {
        return recovery;
      }

      recovery.status = RecoveryStatuses.SERVER_OUTAGE;
      recovery.outageStartedAt = nowMs;
      recovery.outageDeadlineAt = nowMs + SERVER_OUTAGE_LIMIT_MS;
      return recovery;
    }

    export function restoreRoomServer(
      recovery: RoomRecoveryState,
      nowMs: number,
      participantUserIds: string[]
    ): RoomRecoveryState {
      if (recovery.status !== RecoveryStatuses.SERVER_OUTAGE) {
        return recovery;
      }

      if (
        recovery.outageDeadlineAt === null ||
        nowMs > recovery.outageDeadlineAt
      ) {
        recovery.status = RecoveryStatuses.ABORTED;
        recovery.pendingReconnectUserIds = [];
        recovery.playerReconnects = [];
        return recovery;
      }

      if (!isFinite(nowMs) || !Array.isArray(participantUserIds)) {
        return recovery;
      }

      var uniqueUserIds: string[] = [];

      for (var i = 0; i < participantUserIds.length; i++) {
        var userId = participantUserIds[i];

        if (
          typeof userId !== "string" ||
          userId.length === 0 ||
          uniqueUserIds.indexOf(userId) !== -1
        ) {
          continue;
        }

        uniqueUserIds.push(userId);
      }

      recovery.status = RecoveryStatuses.RECONNECTING;
      recovery.restoredAt = nowMs;
      recovery.pendingReconnectUserIds = uniqueUserIds.slice();
      recovery.playerReconnects = uniqueUserIds.map(
        function (userId: string): PlayerReconnectState {
          return {
            userId: userId,
            startedAt: nowMs,
            deadlineAt: nowMs + PLAYER_RECONNECT_LIMIT_MS,
            reconnected: false,
            processed: false
          };
        }
      );

      return recovery;
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function markRoomPlayerReconnected(
      recovery: RoomRecoveryState,
      userId: string,
      nowMs: number
    ): RoomRecoveryState {
      if (
        recovery.status !== RecoveryStatuses.RECONNECTING ||
        !isFinite(nowMs)
      ) {
        return recovery;
      }

      var player = recovery.playerReconnects.filter(
        function (item: PlayerReconnectState): boolean {
          return item.userId === userId;
        }
      )[0];

      if (
        !player ||
        player.reconnected ||
        nowMs >= player.deadlineAt
      ) {
        return recovery;
      }

      player.reconnected = true;

      recovery.pendingReconnectUserIds =
        recovery.pendingReconnectUserIds.filter(
          (pendingUserId) => pendingUserId !== userId
        );

      return recovery;
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function getRoomPlayersMissingAfterRecovery(
      recovery: RoomRecoveryState,
      nowMs: number
    ): string[] {
      if (recovery.status !== RecoveryStatuses.RECONNECTING) {
        return [];
      }

      return recovery.playerReconnects
        .filter(function (player: PlayerReconnectState): boolean {
          return (
            !player.reconnected &&
            !player.processed &&
            nowMs >= player.deadlineAt
          );
        })
        .map(function (player: PlayerReconnectState): string {
          return player.userId;
        });
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function completeRoomRecovery(
      recovery: RoomRecoveryState
    ): RoomRecoveryState {
      if (
        recovery.status !== RecoveryStatuses.RECONNECTING ||
        recovery.pendingReconnectUserIds.length > 0 ||
        recovery.playerReconnects.some(
          function (player: PlayerReconnectState): boolean {
            return !player.reconnected && !player.processed;
          }
        )
      ) {
        return recovery;
      }

      recovery.status = RecoveryStatuses.NORMAL;
      recovery.outageStartedAt = null;
      recovery.outageDeadlineAt = null;
      recovery.restoredAt = null;
      recovery.pendingReconnectUserIds = [];
      recovery.playerReconnects = [];

      return recovery;
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function markRoomPlayersProcessedAfterRecovery(
      recovery: RoomRecoveryState,
      processedUserIds: string[],
      nowMs: number
    ): RoomRecoveryState {
      if (recovery.status !== RecoveryStatuses.RECONNECTING) {
        return recovery;
      }

      recovery.playerReconnects = recovery.playerReconnects.map(
        function (player: PlayerReconnectState): PlayerReconnectState {
          if (
            processedUserIds.indexOf(player.userId) === -1 ||
            player.reconnected ||
            player.processed ||
            !isFinite(nowMs) ||
            nowMs < player.deadlineAt
          ) {
            return player;
          }

          return {
            userId: player.userId,
            startedAt: player.startedAt,
            deadlineAt: player.deadlineAt,
            reconnected: false,
            processed: true
          };
        }
      );

      recovery.pendingReconnectUserIds =
        recovery.pendingReconnectUserIds.filter(
          function (userId: string): boolean {
            var player = recovery.playerReconnects.filter(
              function (item: PlayerReconnectState): boolean {
                return item.userId === userId;
              }
            )[0];

            return !!player && !player.reconnected && !player.processed;
          }
        );

      return recovery;
    }
  }
}
