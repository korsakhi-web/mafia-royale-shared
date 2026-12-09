namespace MafiaRoyale {
  export namespace Rooms {

    export const RoomMatchHandler: nkruntime.MatchHandler<RoomState> = {
      matchInit: function (ctx, logger, nk, params) {
        var roomId =
          typeof params.roomId === 'string'
            ? params.roomId
            : '';

        if (roomId.length === 0) {
          throw new Error('Room ID is required');
        }

        if (params && params.restore === true) {
          var storedSnapshot = loadRoomSnapshot(nk, roomId);

          if (storedSnapshot === null) {
            throw new Error('Room recovery snapshot was not found');
          }

          var restoredState = storedSnapshot.snapshot.state;

          restoredState.recoveryLockToken =
            params && typeof params.recoveryLockToken === 'string'
              ? params.recoveryLockToken
              : null;

          restoredState.recoveryLockVersion =
            params && typeof params.recoveryLockVersion === 'string'
              ? params.recoveryLockVersion
              : null;

          if (
            restoredState.roomId !== roomId ||
            (
              restoredState.gameStatus !== GameStatuses.IN_PROGRESS &&
              restoredState.gameStatus !== GameStatuses.WAITING
            ) ||
            restoredState.recovery.status !== RecoveryStatuses.SERVER_OUTAGE
          ) {
            throw new Error('Room snapshot is not eligible for recovery');
          }

          var reconnectingPlayerIds = restoredState.players.map(
            function (player) {
              return player.userId;
            }
          );

          if (restoredState.deleteRequested === true) {
            restoredState.recovery.status = RecoveryStatuses.ABORTED;
            restoredState.recovery.pendingReconnectUserIds = [];
            restoredState.recovery.playerReconnects = [];
          } else {
            restoreRoomServer(
              restoredState.recovery,
              Date.now(),
              reconnectingPlayerIds
            );
          }

          restoredState.snapshotMatchIdPending =
            restoredState.recovery.status !== RecoveryStatuses.ABORTED;

          logger.info(
            'Room recovery initialized: ' + roomId +
            ', status: ' + restoredState.recovery.status
          );

          return {
            state: restoredState,
            tickRate: 1,
            label: JSON.stringify({ roomId: roomId })
          };
        }

        var roomName =
          typeof params.roomName === 'string'
            ? params.roomName.trim()
            : '';

        var capacity =
          typeof params.capacity === 'number'
            ? params.capacity
            : 0;

        var roomOwnerId =
          typeof params.roomOwnerId === 'string'
            ? params.roomOwnerId
            : '';

        var groupId =
          typeof params.groupId === 'string'
            ? params.groupId
            : '';

        if (roomName.length === 0 || roomName.length > 40) {
          throw new Error('Invalid room name');
        }

        if (
          Math.floor(capacity) !== capacity ||
          capacity < 6 ||
          capacity > Limits.MAX_PLAYERS
        ) {
          throw new Error('Invalid room capacity');
        }

        if (roomOwnerId.length === 0) {
          throw new Error('Room owner is required');
        }

        if (groupId.length === 0) {
          throw new Error('Room group is required');
        }

        var state: RoomState = {
          roomId: roomId,
          roomName: roomName,
          capacity: capacity,
          snapshotVersion: "",
          lastSnapshotAt: 0,
          snapshotMatchIdPending: false,
          recoveryLockToken: null,
          recoveryLockVersion: null,
          groupId: groupId,
          roomOwnerId: roomOwnerId,
          deleteRequested: false,
          lockMode: RoomLockModes.OPEN,
          passwordHash: null,
          passwordSalt: null,
          joinAuthorizations: [],
          bannedPlayerIds: [],
          kickedPlayerIds: [],
          newJoinsBlocked: false,
          gameStatus: GameStatuses.WAITING,
          currentPhase: null,
          selectedScenario: null,
          scenarioRuntime: null,
          roomLighting: RoomLightingModes.DAY,
          timeSettings: createDefaultRoomTimeSettings(),
          players: [],
          godOneUserId: null,
          godTwoUserId: null,
          godOnePlayer: null,
          godTwoPlayer: null,
          godOneDisconnectedAt: null,
          godTwoDisconnectedAt: null,
            godSelectionOrder: [],
          specialSeats: [],
          ghostObservers: [],
          recovery: createRoomRecoveryState()
        };

        return {
          state: state,
          tickRate: 1,
          label: JSON.stringify({ roomId: roomId })
        };
      },

      matchJoinAttempt: function (ctx, logger, nk, dispatcher, tick, state, presence, metadata) {
        if (state.deleteRequested) {
          return { state: state, accept: false };
        }

        if (state.bannedPlayerIds.indexOf(presence.userId) !== -1) {
          return { state: state, accept: false };
        }

        if (state.kickedPlayerIds.indexOf(presence.userId) !== -1) {
          return { state: state, accept: false };
        }

        var alreadyPresent =
          state.players.some(function (player) {
            return player.userId === presence.userId;
          }) ||
          state.godOneUserId === presence.userId ||
          state.godTwoUserId === presence.userId ||
          state.specialSeats.some(function (seat) {
            return seat.userId === presence.userId;
          }) ||
          state.ghostObservers.some(function (observer) {
            return observer.userId === presence.userId;
          });

        if (alreadyPresent) {
          var recoveringPlayer = state.players.filter(
            function (player) {
              return player.userId === presence.userId;
            }
          )[0];

          if (
            recoveringPlayer &&
            state.recovery.status === RecoveryStatuses.RECONNECTING
          ) {
            var recoveryRecord = state.recovery.playerReconnects.filter(
              function (item) {
                return item.userId === presence.userId;
              }
            )[0];

            if (
              !recoveryRecord ||
              recoveryRecord.processed ||
              (
                !recoveryRecord.reconnected &&
                Date.now() >= recoveryRecord.deadlineAt
              )
            ) {
              return { state: state, accept: false };
            }
          }

          return { state: state, accept: true };
        }

        if (state.newJoinsBlocked) {
          return { state: state, accept: false };
        }

        if (state.gameStatus !== GameStatuses.WAITING) {
          return { state: state, accept: false };
        }

        if (state.lockMode === RoomLockModes.CLOSED) {
          return { state: state, accept: false };
        }

        if (state.lockMode === RoomLockModes.PASSWORD) {
          var nowMs = Date.now();
          var hasAuthorization = state.joinAuthorizations.some(function (authorization) {
            return authorization.userId === presence.userId &&
              authorization.expiresAt > nowMs;
          });

          if (!hasAuthorization) {
            return { state: state, accept: false };
          }
        } else if (state.lockMode !== RoomLockModes.OPEN) {
          return { state: state, accept: false };
        }

        return {
          state: state,
          accept: state.players.length < state.capacity
        };
      },

      matchJoin: function (ctx, logger, nk, dispatcher, tick, state, presences) {
        if (state.deleteRequested) {
          dispatcher.matchKick(presences);
          return { state: state };
        }

        for (var i = 0; i < presences.length; i++) {
          var presence = presences[i];

          if (state.godOneUserId === presence.userId) {
            state.godOneDisconnectedAt = null;
            if (state.godOnePlayer) {
              state.godOnePlayer.sessionId = presence.sessionId;
              state.godOnePlayer.node = presence.node;
              state.godOnePlayer.username = presence.username;
              state.godOnePlayer.waitingDisconnectedAt = null;
            }
          }

          if (state.godTwoUserId === presence.userId) {
            state.godTwoDisconnectedAt = null;
            if (state.godTwoPlayer) {
              state.godTwoPlayer.sessionId = presence.sessionId;
              state.godTwoPlayer.node = presence.node;
              state.godTwoPlayer.username = presence.username;
              state.godTwoPlayer.waitingDisconnectedAt = null;
            }
          }

          var existingPlayer: RoomPlayer | null = null;

          for (var j = 0; j < state.players.length; j++) {
            if (state.players[j].userId === presence.userId) {
              existingPlayer = state.players[j];
              break;
            }
          }

          if (existingPlayer) {
            existingPlayer.sessionId = presence.sessionId;
            existingPlayer.node = presence.node;
            existingPlayer.username = presence.username;
            existingPlayer.waitingDisconnectedAt = null;

            if (state.recovery.status === RecoveryStatuses.RECONNECTING) {
              markRoomPlayerReconnected(
                state.recovery,
                presence.userId,
                Date.now()
              );
            }

            continue;
          }

          for (var k = 0; k < state.specialSeats.length; k++) {
            if (state.specialSeats[k].userId === presence.userId) {
              state.specialSeats[k].sessionId = presence.sessionId;
              state.specialSeats[k].username = presence.username;
              state.specialSeats[k].disconnectedAt = null;
              break;
            }
          }

          for (var m = 0; m < state.ghostObservers.length; m++) {
            if (state.ghostObservers[m].userId === presence.userId) {
              state.ghostObservers[m].sessionId = presence.sessionId;
              state.ghostObservers[m].disconnectedAt = null;
              break;
            }
          }

          var alreadyAssigned =
            state.godOneUserId === presence.userId ||
            state.godTwoUserId === presence.userId ||
            state.specialSeats.some(function (seat) {
              return seat.userId === presence.userId;
            }) ||
            state.ghostObservers.some(function (observer) {
              return observer.userId === presence.userId;
            });

          if (alreadyAssigned || state.players.length >= state.capacity) {
            continue;
          }

          state.players.push({
            userId: presence.userId,
            sessionId: presence.sessionId,
            node: presence.node,
            username: presence.username,
            seatNumber: state.players.length + 1,
            isAlive: true,
            deathReason: null,
            disconnectState: createDisconnectState(),
            waitingDisconnectedAt: null
          });

          reindexPlayerSeats(state.players);

          state.joinAuthorizations = state.joinAuthorizations.filter(
            function (authorization) {
              return authorization.userId !== presence.userId;
            }
          );
        }

        if (typeof ctx.matchId === "string" && ctx.matchId.length > 0) {
          try {
            saveRoomSnapshotForMatch(nk, state, ctx.matchId, Date.now());
          } catch (error) {
            logger.error("Room snapshot after join failed: " + error);
          }
        }

        return { state: state };
      },

      matchLeave: function (ctx, logger, nk, dispatcher, tick, state, presences) {
        var nowMs = Date.now();

        for (var i = 0; i < presences.length; i++) {
          var presence = presences[i];

          if (presence.reason === 4) {
            if (state.gameStatus !== GameStatuses.WAITING) {
              continue;
            }

            if (
              state.godOneUserId === presence.userId &&
              state.godOnePlayer &&
              state.godOnePlayer.sessionId === presence.sessionId
            ) {
              state.godOneDisconnectedAt = nowMs;
              continue;
            }

            if (
              state.godTwoUserId === presence.userId &&
              state.godTwoPlayer &&
              state.godTwoPlayer.sessionId === presence.sessionId
            ) {
              state.godTwoDisconnectedAt = nowMs;
              continue;
            }

            for (var j = 0; j < state.players.length; j++) {
              if (
                state.players[j].userId === presence.userId &&
                state.players[j].sessionId === presence.sessionId
              ) {
                state.players[j].waitingDisconnectedAt = nowMs;
                break;
              }
            }

            for (var k = 0; k < state.specialSeats.length; k++) {
              if (
                state.specialSeats[k].userId === presence.userId &&
                state.specialSeats[k].sessionId === presence.sessionId
              ) {
                state.specialSeats[k].disconnectedAt = nowMs;
                break;
              }
            }

            for (var m = 0; m < state.ghostObservers.length; m++) {
              if (
                state.ghostObservers[m].userId === presence.userId &&
                state.ghostObservers[m].sessionId === presence.sessionId
              ) {
                state.ghostObservers[m].disconnectedAt = nowMs;
                break;
              }
            }
          } else if (presence.reason === 3) {
            if (state.gameStatus !== GameStatuses.WAITING) {
              continue;
            }

            if (
              state.godOneUserId === presence.userId &&
              state.godOnePlayer &&
              state.godOnePlayer.sessionId === presence.sessionId
            ) {
              continue;
            }

            if (
              state.godTwoUserId === presence.userId &&
              state.godTwoPlayer &&
              state.godTwoPlayer.sessionId === presence.sessionId
            ) {
              continue;
            }

            state.players = state.players.filter(
              function (player) {
                return !(
                  player.userId === presence.userId &&
                  player.sessionId === presence.sessionId
                );
              }
            );

            state.specialSeats = state.specialSeats.filter(
              function (seat) {
                return !(
                  seat.userId === presence.userId &&
                  seat.sessionId === presence.sessionId
                );
              }
            );

            state.ghostObservers = state.ghostObservers.filter(
              function (observer) {
                return !(
                  observer.userId === presence.userId &&
                  observer.sessionId === presence.sessionId
                );
              }
            );

            state.joinAuthorizations = state.joinAuthorizations.filter(
              function (authorization) {
                return authorization.userId !== presence.userId;
              }
            );

            reindexPlayerSeats(state.players);
          }
        }

        if (typeof ctx.matchId === "string" && ctx.matchId.length > 0) {
          try {
            saveRoomSnapshotForMatch(nk, state, ctx.matchId, Date.now());
          } catch (error) {
            logger.error("Room snapshot after leave failed: " + error);
          }
        }

        return { state: state };
      },

      matchLoop: function (ctx, logger, nk, dispatcher, tick, state, messages) {
        var nowMs = Date.now();
        var waitingRoomChanged = false;

        if (state.recovery.status === RecoveryStatuses.ABORTED) {
          if (!state.snapshotVersion) {
            logger.error("Aborted room cleanup failed: Snapshot version is missing");
            return { state: state };
          }

          try {
            deleteRoomSnapshot(nk, state.roomId, state.snapshotVersion);
            removeRoomFromRegistry(nk, state.roomId, nowMs);
          } catch (error) {
            logger.error("Aborted room cleanup failed, will retry: " + error);
            return { state: state };
          }

          if (
            typeof state.recoveryLockToken === "string" &&
            state.recoveryLockToken.length > 0 &&
            typeof state.recoveryLockVersion === "string" &&
            state.recoveryLockVersion.length > 0
          ) {
            try {
              releaseRoomRecoveryLock(nk, {
                roomId: state.roomId,
                token: state.recoveryLockToken,
                version: state.recoveryLockVersion
              });
              logger.info("Recovery lock released after aborted cleanup: " + state.roomId);
            } catch (releaseError) {
              logger.error("Recovery lock release after aborted cleanup failed: " + releaseError);
            }
          }

          logger.info("Aborted room removed without game result: " + state.roomId);
          return null;
        }

        if (state.snapshotMatchIdPending) {
          if (typeof ctx.matchId !== "string" || ctx.matchId.length === 0) {
            logger.error("Recovery snapshot update failed: Match ID is missing");
            return { state: state };
          }

          var recoveryLockToken = state.recoveryLockToken;
          var recoveryLockVersion = state.recoveryLockVersion;

          state.snapshotMatchIdPending = false;
          state.recoveryLockToken = null;
          state.recoveryLockVersion = null;

          try {
            saveRoomSnapshotForMatch(nk, state, ctx.matchId, nowMs);
            logger.info("Recovery snapshot updated with new Match ID: " + state.roomId);
          } catch (error) {
            state.snapshotMatchIdPending = true;
            state.recoveryLockToken = recoveryLockToken;
            state.recoveryLockVersion = recoveryLockVersion;
            logger.error("Recovery snapshot update failed, will retry: " + error);
            return { state: state };
          }

          if (
            typeof recoveryLockToken === "string" &&
            recoveryLockToken.length > 0 &&
            typeof recoveryLockVersion === "string" &&
            recoveryLockVersion.length > 0
          ) {
            try {
              releaseRoomRecoveryLock(nk, {
                roomId: state.roomId,
                token: recoveryLockToken,
                version: recoveryLockVersion
              });
              logger.info("Room recovery lock released after snapshot: " + state.roomId);
            } catch (releaseError) {
              logger.error("Room recovery lock release failed: " + releaseError);
            }
          }
        }

        if (state.recovery.status === RecoveryStatuses.RECONNECTING) {
          var missingRecoveryPlayerIds =
            getRoomPlayersMissingAfterRecovery(state.recovery, nowMs);

          if (missingRecoveryPlayerIds.length > 0) {
            if (state.gameStatus === GameStatuses.IN_PROGRESS) {
              for (var recoveryIndex = 0;
                   recoveryIndex < state.players.length;
                   recoveryIndex++) {
                var recoveryPlayer = state.players[recoveryIndex];

                if (
                  missingRecoveryPlayerIds.indexOf(recoveryPlayer.userId) !== -1 &&
                  recoveryPlayer.isAlive
                ) {
                  recoveryPlayer.isAlive = false;
                  recoveryPlayer.deathReason =
                    RECOVERY_TIMEOUT_DEATH_REASON;
                }
              }
            } else if (state.gameStatus === GameStatuses.WAITING) {
              state.players = state.players.filter(function (player) {
                return missingRecoveryPlayerIds.indexOf(player.userId) === -1;
              });
              reindexPlayerSeats(state.players);
            }

            markRoomPlayersProcessedAfterRecovery(
              state.recovery,
              missingRecoveryPlayerIds,
              nowMs
            );
          }

          var previousRecoveryStatus = state.recovery.status;
          completeRoomRecovery(state.recovery);

          if (
            missingRecoveryPlayerIds.length > 0 ||
            state.recovery.status !== previousRecoveryStatus
          ) {
            try {
              if (typeof ctx.matchId !== "string" || ctx.matchId.length === 0) {
                throw new Error("Match ID is required for recovery snapshot");
              }

              saveRoomSnapshotForMatch(nk, state, ctx.matchId, nowMs);
              logger.info(
                "Room recovery participants processed: " + state.roomId
              );
            } catch (error) {
              state.lastSnapshotAt = 0;
              logger.error(
                "Room recovery result snapshot failed, will retry: " + error
              );
            }
          }
        }

        if (!state.snapshotVersion) {
          if (typeof ctx.matchId !== "string" || ctx.matchId.length === 0) {
            logger.error("Initial room snapshot failed: Match ID is missing");
            return { state: state };
          }

          try {
            saveRoomSnapshotForMatch(nk, state, ctx.matchId, nowMs);
          } catch (error) {
            logger.error("Initial room snapshot failed, will retry: " + error);
            return { state: state };
          }
        }

        if (state.deleteRequested) {
          if (typeof ctx.matchId !== "string" || ctx.matchId.length === 0) {
            logger.error("Room deletion failed: Match ID is missing");
            return { state: state };
          }

          try {
            var pendingDeleteSnapshot = nk.storageRead([{
              collection: RoomStorage.COLLECTION,
              key: state.roomId,
              userId: ""
            }]);

            if (pendingDeleteSnapshot && pendingDeleteSnapshot.length > 0) {
              saveRoomSnapshotForMatch(nk, state, ctx.matchId, nowMs);
              deleteRoomSnapshot(nk, state.roomId, state.snapshotVersion);
            }

            removeRoomFromRegistry(nk, state.roomId, nowMs);

            logger.info("Room deleted successfully: " + state.roomId);
            return null;
          } catch (error) {
            logger.error("Room deletion failed, will retry: " + error);
            return { state: state };
          }
        }

        var validJoinAuthorizations = state.joinAuthorizations.filter(
          function (authorization) {
            return authorization.expiresAt > nowMs;
          }
        );

        if (validJoinAuthorizations.length !== state.joinAuthorizations.length) {
          state.joinAuthorizations = validJoinAuthorizations;
          waitingRoomChanged = true;
        }

        if (state.gameStatus === GameStatuses.WAITING) {

          if (
            state.godOneUserId !== null &&
            hasWaitingDisconnectExpired(state.godOneDisconnectedAt, nowMs)
          ) {
            state.godOneUserId = null;
            state.godOnePlayer = null;
            state.godOneDisconnectedAt = null;
            waitingRoomChanged = true;
            state.godSelectionOrder = state.godSelectionOrder.filter(
              function (slot) { return slot !== GodSlots.GOD_ONE; }
            );
          }

          if (
            state.godTwoUserId !== null &&
            hasWaitingDisconnectExpired(state.godTwoDisconnectedAt, nowMs)
          ) {
            state.godTwoUserId = null;
            state.godTwoPlayer = null;
            state.godTwoDisconnectedAt = null;
            waitingRoomChanged = true;
            state.godSelectionOrder = state.godSelectionOrder.filter(
              function (slot) { return slot !== GodSlots.GOD_TWO; }
            );
          }

          var remainingPlayers: RoomPlayer[] = [];

          for (var i = 0; i < state.players.length; i++) {
            var player = state.players[i];

            var hasPendingRecovery =
              state.recovery.status === RecoveryStatuses.RECONNECTING &&
              state.recovery.playerReconnects.some(function (record) {
                return (
                  record.userId === player.userId &&
                  !record.reconnected &&
                  !record.processed
                );
              });

            if (hasPendingRecovery) {
              remainingPlayers.push(player);
              continue;
            }

            if (
              hasWaitingDisconnectExpired(
                player.waitingDisconnectedAt,
                nowMs
              )
            ) {
              continue;
            }

            remainingPlayers.push(player);
          }

          if (remainingPlayers.length !== state.players.length) {
            state.players = remainingPlayers;
            reindexPlayerSeats(state.players);
            waitingRoomChanged = true;
          }

          var remainingSpecialSeats = state.specialSeats.filter(
            function (seat) {
              return !hasWaitingDisconnectExpired(seat.disconnectedAt, nowMs);
            }
          );

          if (remainingSpecialSeats.length !== state.specialSeats.length) {
            state.specialSeats = remainingSpecialSeats;
            waitingRoomChanged = true;
          }

          var remainingGhostObservers = state.ghostObservers.filter(
            function (observer) {
              return !hasWaitingDisconnectExpired(observer.disconnectedAt, nowMs);
            }
          );

          if (remainingGhostObservers.length !== state.ghostObservers.length) {
            state.ghostObservers = remainingGhostObservers;
            waitingRoomChanged = true;
          }
        }

        if (
          waitingRoomChanged &&
          typeof ctx.matchId === "string" &&
          ctx.matchId.length > 0
        ) {
          try {
            saveRoomSnapshotForMatch(nk, state, ctx.matchId, nowMs);
          } catch (error) {
            logger.error("Room snapshot after waiting-room cleanup failed: " + error);
          }
        }

        if (nowMs - state.lastSnapshotAt >= RoomStorage.SNAPSHOT_INTERVAL_MS) {
          if (typeof ctx.matchId !== "string" || ctx.matchId.length === 0) {
            throw new Error("Match ID is required for room snapshot");
          }

          try {
            saveRoomSnapshotForMatch(nk, state, ctx.matchId, nowMs);
          } catch (error) {
            logger.error("Room snapshot save failed: " + error);
          }
        }

        return { state: state };
      },

      matchTerminate: function (ctx, logger, nk, dispatcher, tick, state, graceSeconds) {
        var shutdownNow = Date.now();

        try {
          if (!state.recovery) {
            throw new Error("Room recovery state is missing");
          }

          startRoomServerOutage(state.recovery, shutdownNow);

          if (typeof ctx.matchId !== "string" || ctx.matchId.length === 0) {
            throw new Error("Missing match ID during graceful shutdown");
          }

          saveRoomSnapshotForMatch(nk, state, ctx.matchId, shutdownNow);

          logger.info(
            "Room shutdown recovery snapshot saved: " +
            state.roomId +
            " graceSeconds=" +
            graceSeconds
          );
        } catch (error) {
          logger.error(
            "Room shutdown recovery snapshot failed for " +
            state.roomId +
            ": " +
            error
          );
        }

        return { state: state };
      },

      matchSignal: function (ctx, logger, nk, dispatcher, tick, state, data) {
        var request: {
          action?: unknown;
          actorId?: unknown;
          roomId?: unknown;
          groupId?: unknown;
          targetId?: unknown;
          seatNumber?: unknown;
          slot?: unknown;
          lockMode?: unknown;
          roomLighting?: unknown;
          passwordHash?: unknown;
          passwordSalt?: unknown;
          setting?: unknown;
          value?: unknown;
          expiresAt?: unknown;
          scenarioId?: unknown;
          enabled?: unknown;
        };

        try {
          request = JSON.parse(data || "{}");
        } catch (error) {
          throw new Error("Invalid god action signal");
        }

        if (
          typeof request.actorId !== "string" ||
          request.actorId.length === 0 ||
          request.roomId !== state.roomId ||
          request.groupId !== state.groupId ||
          (request.action !== "assign" &&
           request.action !== "remove" &&
           request.action !== "promote" &&
           request.action !== "set_lock" &&
           request.action !== "set_lighting" &&
           request.action !== "set_time_setting" &&
           request.action !== "set_scenario" &&
           request.action !== "authorize_join" &&
           request.action !== "delete_room" &&
           request.action !== "kick" &&
           request.action !== "ban" &&
           request.action !== "unban" &&
           request.action !== "move_seat" &&
           request.action !== "set_new_joins_blocked" &&
           request.action !== "allow_kicked_rejoin" &&
           request.action !== "get_player_status" &&
           request.action !== "get_room_state")
        ) {
          throw new Error("Invalid god action signal data");
        }

        if (request.action === "get_room_state") {
          var stateGroup = MafiaRoyale.Groups.loadGroupManagementData(
            nk,
            state.groupId
          );

          if (MafiaRoyale.Rooms.canManageRoomWithGroupMembership(
            nk,
            request.actorId as string,
            state,
            stateGroup ? stateGroup.data.leaderId : null,
            stateGroup ? stateGroup.data.deputyId : null
          ) === false) {
            throw new Error("Room management permission denied");
          }

          return {
            state: state,
            data: JSON.stringify({
              ok: true,
              roomId: state.roomId,
              groupId: state.groupId,
              roomOwnerId: state.roomOwnerId,
              gameStatus: state.gameStatus,
              currentPhase: state.currentPhase,
              roomLighting: state.roomLighting,
              lockMode: state.lockMode,
              newJoinsBlocked: state.newJoinsBlocked,
              kickedPlayerIds: state.kickedPlayerIds.slice(),
              timeSettings: state.timeSettings,
              selectedScenario: state.selectedScenario,
              scenarioRuntime: state.scenarioRuntime,
              godOneUserId: state.godOneUserId,
              godTwoUserId: state.godTwoUserId,
              players: state.players.map(function (player) {
                return {
                  userId: player.userId,
                  username: player.username,
                  seatNumber: player.seatNumber,
                  isAlive: player.isAlive
                };
              }),
              specialSeats: state.specialSeats.map(function (seat) {
                return {
                  userId: seat.userId,
                  username: seat.username,
                  globalRole: seat.globalRole
                };
              })
            })
          };
        }

        if (request.action === "authorize_join") {
          var now = Date.now();

          if (
            state.deleteRequested ||
            state.gameStatus !== GameStatuses.WAITING ||
            state.lockMode !== RoomLockModes.PASSWORD ||
            typeof request.expiresAt !== "number" ||
            !isFinite(request.expiresAt) ||
            request.expiresAt <= now ||
            request.expiresAt > now + 30000
          ) {
            throw new Error("Invalid room join authorization");
          }

          state.joinAuthorizations = state.joinAuthorizations.filter(
            function (authorization) {
              return authorization.userId !== request.actorId;
            }
          );

          state.joinAuthorizations.push({
            userId: request.actorId as string,
            expiresAt: request.expiresAt
          });

          if (typeof ctx.matchId === "string" && ctx.matchId.length > 0) {
            saveRoomSnapshotForMatch(nk, state, ctx.matchId, now);
          }

          return {
            state: state,
            data: JSON.stringify({ ok: true, action: "authorize_join" })
          };
        }

        if (request.action === "get_player_status") {
          if (
            state.deleteRequested === true ||
            (
              state.gameStatus !== GameStatuses.IN_PROGRESS &&
              state.gameStatus !== GameStatuses.WAITING
            )
          ) {
            return {
              state: state,
              data: JSON.stringify({ ok: true, found: false })
            };
          }

          var requestedPlayer: RoomPlayer | null = null;
          var requestedIsGod = false;

          for (var playerIndex = 0; playerIndex < state.players.length; playerIndex++) {
            if (state.players[playerIndex].userId === request.actorId) {
              requestedPlayer = state.players[playerIndex];
              break;
            }
          }

          if (!requestedPlayer && state.godOnePlayer &&
              state.godOnePlayer.userId === request.actorId) {
            requestedPlayer = state.godOnePlayer;
            requestedIsGod = true;
          }

          if (!requestedPlayer && state.godTwoPlayer &&
              state.godTwoPlayer.userId === request.actorId) {
            requestedPlayer = state.godTwoPlayer;
            requestedIsGod = true;
          }

          if (!requestedPlayer) {
            return {
              state: state,
              data: JSON.stringify({ ok: true, found: false })
            };
          }

          return {
            state: state,
            data: JSON.stringify({
              ok: true,
              found: true,
              roomId: state.roomId,
              groupId: state.groupId,
              gameStatus: state.gameStatus,
              isAlive: requestedPlayer.isAlive,
              deathReason: requestedPlayer.deathReason,
              seatNumber: requestedPlayer.seatNumber,
              isGod: requestedIsGod
            })
          };
        }

        var role = "";
        var group = MafiaRoyale.Groups.loadGroupManagementData(nk, state.groupId);
        var groupLeaderId = group ? group.data.leaderId : null;
        var groupDeputyId = group ? group.data.deputyId : null;

        var managementRequest: MafiaRoyale.Rooms.RoomManagementRequest = {
          action: request.action as string,
          actorId: request.actorId as string,
          targetId: typeof request.targetId === "string"
            ? request.targetId : undefined,
          setting: typeof request.setting === "string"
            ? request.setting : undefined,
          value: typeof request.value === "number"
            ? request.value : undefined,
          lockMode: typeof request.lockMode === "string"
            ? request.lockMode : undefined,
          passwordHash: typeof request.passwordHash === "string"
            ? request.passwordHash : undefined,
          passwordSalt: typeof request.passwordSalt === "string"
            ? request.passwordSalt : undefined,
          roomLighting: typeof request.roomLighting === "string"
            ? request.roomLighting : undefined,
          seatNumber: typeof request.seatNumber === "number"
            ? request.seatNumber : undefined,
          scenarioId: typeof request.scenarioId === "string"
            ? request.scenarioId : undefined,
          enabled: typeof request.enabled === "boolean"
            ? request.enabled : undefined
        };

        var managementContext: MafiaRoyale.Rooms.RoomManagementContext = {
          nk: nk,
          state: state,
          matchId: ctx.matchId as string,
          groupLeaderId: groupLeaderId,
          groupDeputyId: groupDeputyId,
          nowMs: Date.now()
        };

        if (!MafiaRoyale.Rooms.authorizeRoomManagement(
          managementRequest,
          managementContext
        )) {
          throw new Error("Room management permission denied");
        }

        if (request.actorId === state.roomOwnerId) {
          role = "owner";
        } else if (MafiaRoyale.Rooms.isSeatedRoomGod(
          request.actorId as string,
          state
        )) {
          role = request.actorId === state.godOneUserId ? "god_one" : "god_two";
        } else if (group && request.actorId === group.data.leaderId) {
          role = "leader";
        } else if (group && request.actorId === group.data.deputyId) {
          role = "deputy";
        } else if (
          group &&
          group.data.roomCreatorIds.indexOf(request.actorId as string) !== -1
        ) {
          role = "room_creator";
        }

        if (request.action === "move_seat") {
          var moveSeatResult =
            MafiaRoyale.Rooms.executeRoomManagement(
              managementRequest,
              managementContext,
              function (
                actionRequest: MafiaRoyale.Rooms.RoomManagementRequest,
                actionContext: MafiaRoyale.Rooms.RoomManagementContext
              ): MafiaRoyale.Rooms.RoomManagementResult {
                if (
                  typeof actionRequest.targetId !== "string" ||
                  actionRequest.targetId.length === 0 ||
                  actionRequest.targetId === actionRequest.actorId
                ) {
                  throw new Error("Invalid move seat target");
                }

                var destination = actionRequest.seatNumber;

                if (
                  typeof destination !== "number" ||
                  Math.floor(destination) !== destination ||
                  destination < 1 ||
                  destination > 16
                ) {
                  throw new Error("Invalid destination seat");
                }

                var targetPlayer: RoomPlayer | null = null;
                var destinationPlayer: RoomPlayer | null = null;

                for (
                  var i = 0;
                  i < actionContext.state.players.length;
                  i++
                ) {
                  var currentPlayer = actionContext.state.players[i];

                  if (currentPlayer.userId === actionRequest.targetId) {
                    targetPlayer = currentPlayer;
                  }

                  if (currentPlayer.seatNumber === destination) {
                    destinationPlayer = currentPlayer;
                  }
                }

                if (!targetPlayer) {
                  throw new Error("Target player not found in room");
                }

                if (!destinationPlayer) {
                  throw new Error("Destination seat is empty");
                }

                if (destinationPlayer.userId !== targetPlayer.userId) {
                  var oldSeat = targetPlayer.seatNumber;
                  targetPlayer.seatNumber = destinationPlayer.seatNumber;
                  destinationPlayer.seatNumber = oldSeat;
                }

                return MafiaRoyale.Rooms.createRoomManagementResult(
                  true,
                  "move_seat",
                  undefined,
                  {
                    targetId: targetPlayer.userId,
                    seatNumber: targetPlayer.seatNumber,
                    swappedWithId: destinationPlayer.userId
                  }
                );
              }
            );

          dispatcher.broadcastMessage(
            MafiaRoyale.Rooms.MessageOpcodes.PLAYER_SEAT_CHANGED,
            JSON.stringify({
              action: moveSeatResult.action,
              roomId: state.roomId,
              data: moveSeatResult.data
            }),
            null,
            null,
            true
          );

          return {
            state: state,
            data: JSON.stringify({
              ok: moveSeatResult.ok,
              action: moveSeatResult.action,
              data: moveSeatResult.data
            })
          };
        }

        if (request.action === "set_new_joins_blocked") {
          var joinBlockResult =
            MafiaRoyale.Rooms.executeRoomManagement(
              managementRequest,
              managementContext,
              function (
                actionRequest: MafiaRoyale.Rooms.RoomManagementRequest,
                actionContext: MafiaRoyale.Rooms.RoomManagementContext
              ): MafiaRoyale.Rooms.RoomManagementResult {
                if (typeof actionRequest.enabled !== "boolean") {
                  throw new Error("New joins setting must be boolean");
                }

                actionContext.state.newJoinsBlocked = actionRequest.enabled;

                return MafiaRoyale.Rooms.createRoomManagementResult(
                  true,
                  "set_new_joins_blocked",
                  undefined,
                  { newJoinsBlocked: actionContext.state.newJoinsBlocked }
                );
              }
            );

          return {
            state: state,
            data: JSON.stringify({
              ok: joinBlockResult.ok,
              action: joinBlockResult.action,
              data: joinBlockResult.data
            })
          };
        }

        if (request.action === "allow_kicked_rejoin") {
          var allowRejoinResult =
            MafiaRoyale.Rooms.executeRoomManagement(
              managementRequest,
              managementContext,
              function (
                actionRequest: MafiaRoyale.Rooms.RoomManagementRequest,
                actionContext: MafiaRoyale.Rooms.RoomManagementContext
              ): MafiaRoyale.Rooms.RoomManagementResult {
                if (
                  typeof actionRequest.targetId !== "string" ||
                  actionRequest.targetId.length === 0
                ) {
                  throw new Error("Invalid kicked player target");
                }

                var targetId = actionRequest.targetId;
                var kickedIndex =
                  actionContext.state.kickedPlayerIds.indexOf(targetId);

                if (kickedIndex === -1) {
                  throw new Error("Player is not on the kicked list");
                }

                actionContext.state.kickedPlayerIds =
                  actionContext.state.kickedPlayerIds.filter(
                    function (id) { return id !== targetId; }
                  );

                return MafiaRoyale.Rooms.createRoomManagementResult(
                  true,
                  "allow_kicked_rejoin",
                  undefined,
                  { targetId: targetId }
                );
              }
            );

          return {
            state: state,
            data: JSON.stringify({
              ok: allowRejoinResult.ok,
              action: allowRejoinResult.action,
              data: allowRejoinResult.data
            })
          };
        }

        if (
          request.action === "kick" ||
          request.action === "ban" ||
          request.action === "unban"
        ) {
          var playerManagementResult =
            MafiaRoyale.Rooms.executeRoomManagement(
              managementRequest,
              managementContext,
              function (
                actionRequest: MafiaRoyale.Rooms.RoomManagementRequest,
                actionContext: MafiaRoyale.Rooms.RoomManagementContext
              ): MafiaRoyale.Rooms.RoomManagementResult {
                if (
                  typeof actionRequest.targetId !== "string" ||
                  actionRequest.targetId.length === 0 ||
                  actionRequest.targetId === actionRequest.actorId
                ) {
                  throw new Error("Invalid player management target");
                }

                var targetId = actionRequest.targetId;

                if (actionRequest.action === "unban") {
                  if (
                    actionContext.state.bannedPlayerIds.indexOf(targetId) === -1
                  ) {
                    throw new Error("Player is not banned");
                  }

                  actionContext.state.bannedPlayerIds =
                    actionContext.state.bannedPlayerIds.filter(
                      function (id) { return id !== targetId; }
                    );

                  return MafiaRoyale.Rooms.createRoomManagementResult(
                    true,
                    "unban"
                  );
                }

                var targetPlayer: RoomPlayer | null = null;

                for (
                  var playerIndex = 0;
                  playerIndex < actionContext.state.players.length;
                  playerIndex++
                ) {
                  if (
                    actionContext.state.players[playerIndex].userId === targetId
                  ) {
                    targetPlayer = actionContext.state.players[playerIndex];
                    break;
                  }
                }

                if (!targetPlayer) {
                  throw new Error("Target player not found in room");
                }

                if (
                  !targetPlayer.sessionId ||
                  !targetPlayer.node ||
                  !targetPlayer.username
                ) {
                  throw new Error(
                    "Target player presence information is incomplete"
                  );
                }

                if (
                  actionRequest.action === "ban" &&
                  actionContext.state.bannedPlayerIds.indexOf(targetId) === -1
                ) {
                  actionContext.state.bannedPlayerIds.push(targetId);
                }

                if (
                  actionRequest.action === "kick" &&
                  actionContext.state.kickedPlayerIds.indexOf(targetId) === -1
                ) {
                  actionContext.state.kickedPlayerIds.push(targetId);
                }

                actionContext.state.players =
                  actionContext.state.players.filter(
                    function (player) { return player.userId !== targetId; }
                  );
                reindexPlayerSeats(actionContext.state.players);

                dispatcher.matchKick([{
                  userId: targetPlayer.userId,
                  sessionId: targetPlayer.sessionId,
                  username: targetPlayer.username,
                  node: targetPlayer.node
                }]);

                return MafiaRoyale.Rooms.createRoomManagementResult(
                  true,
                  actionRequest.action
                );
              }
            );

          return {
            state: state,
            data: JSON.stringify({
              ok: playerManagementResult.ok,
              action: playerManagementResult.action
            })
          };
        }

        if (request.action === "delete_room") {
          if (state.gameStatus !== GameStatuses.WAITING) {
            throw new Error("Room cannot be deleted after game start");
          }

          if (state.deleteRequested) {
            throw new Error("Room deletion is already requested");
          }

          state.deleteRequested = true;

          if (typeof ctx.matchId === "string" && ctx.matchId.length > 0) {
            MafiaRoyale.Rooms.saveRoomManagementChanges(managementContext);
          }

          return {
            state: state,
            data: JSON.stringify({ ok: true, action: "delete_room" })
          };
        }

        if (request.action === "set_scenario") {
          var scenarioResult =
            MafiaRoyale.Rooms.executeRoomManagement(
              managementRequest,
              managementContext,
              function (
                actionRequest: MafiaRoyale.Rooms.RoomManagementRequest,
                actionContext: MafiaRoyale.Rooms.RoomManagementContext
              ): MafiaRoyale.Rooms.RoomManagementResult {
                if (actionContext.state.gameStatus !== GameStatuses.WAITING) {
                  throw new Error("Scenario can only be changed before game start");
                }

                if (
                  typeof actionRequest.scenarioId !== "string" ||
                  actionRequest.scenarioId.length === 0
                ) {
                  throw new Error("Scenario ID is required");
                }

                var selectedScenario =
                  MafiaRoyale.Rooms.getScenarioById(actionRequest.scenarioId);

                if (!selectedScenario) {
                  throw new Error("Scenario not found");
                }

                actionContext.state.selectedScenario = selectedScenario;
                actionContext.state.scenarioRuntime = null;

                return MafiaRoyale.Rooms.createRoomManagementResult(
                  true,
                  "set_scenario",
                  undefined,
                  {
                    scenarioId: selectedScenario.id,
                    scenarioVersion: selectedScenario.version,
                    scenarioName: selectedScenario.name
                  }
                );
              }
            );

          return {
            state: state,
            data: JSON.stringify({
              ok: scenarioResult.ok,
              action: scenarioResult.action,
              data: scenarioResult.data
            })
          };
        }

        if (request.action === "set_lock") {
          var lockResult = MafiaRoyale.Rooms.executeRoomManagement(
            managementRequest,
            managementContext,
            function (
              actionRequest: MafiaRoyale.Rooms.RoomManagementRequest,
              actionContext: MafiaRoyale.Rooms.RoomManagementContext
            ): MafiaRoyale.Rooms.RoomManagementResult {
              if (
                actionRequest.lockMode !== RoomLockModes.OPEN &&
                actionRequest.lockMode !== RoomLockModes.CLOSED &&
                actionRequest.lockMode !== RoomLockModes.PASSWORD
              ) {
                throw new Error("Invalid room lock mode");
              }

              if (
                actionRequest.lockMode === RoomLockModes.PASSWORD &&
                (typeof actionRequest.passwordHash !== "string" ||
                 !/^[0-9a-f]{64}$/.test(actionRequest.passwordHash) ||
                 typeof actionRequest.passwordSalt !== "string" ||
                 actionRequest.passwordSalt.length === 0)
              ) {
                throw new Error("Invalid room password credentials");
              }

              actionContext.state.lockMode = actionRequest.lockMode;
              actionContext.state.passwordHash =
                actionRequest.lockMode === RoomLockModes.PASSWORD
                  ? actionRequest.passwordHash as string
                  : null;
              actionContext.state.passwordSalt =
                actionRequest.lockMode === RoomLockModes.PASSWORD
                  ? actionRequest.passwordSalt as string
                  : null;
              actionContext.state.joinAuthorizations = [];

              return MafiaRoyale.Rooms.createRoomManagementResult(
                true,
                "set_lock"
              );
            }
          );

          return {
            state: state,
            data: JSON.stringify({
              ok: lockResult.ok,
              action: lockResult.action
            })
          };
        }

        if (request.action === "set_lighting") {
          var lightingResult = MafiaRoyale.Rooms.executeRoomManagement(
            managementRequest,
            managementContext,
            function (
              actionRequest: MafiaRoyale.Rooms.RoomManagementRequest,
              actionContext: MafiaRoyale.Rooms.RoomManagementContext
            ): MafiaRoyale.Rooms.RoomManagementResult {
              if (
                typeof actionRequest.roomLighting !== "string" ||
                !isValidRoomLightingMode(actionRequest.roomLighting)
              ) {
                throw new Error("Invalid room lighting mode");
              }

              actionContext.state.roomLighting = actionRequest.roomLighting;

              return MafiaRoyale.Rooms.createRoomManagementResult(
                true,
                "set_lighting",
                undefined,
                { roomLighting: actionContext.state.roomLighting }
              );
            }
          );

          dispatcher.broadcastMessage(
            MafiaRoyale.Rooms.MessageOpcodes.ROOM_LIGHTING_CHANGED,
            JSON.stringify({
              action: lightingResult.action,
              roomId: state.roomId,
              roomLighting: state.roomLighting
            }),
            null,
            null,
            true
          );

          return {
            state: state,
            data: JSON.stringify({
              ok: lightingResult.ok,
              action: lightingResult.action,
              roomLighting: state.roomLighting
            })
          };
        }

        if (request.action === "set_time_setting") {
          var timeResult = MafiaRoyale.Rooms.executeRoomManagement(
            managementRequest,
            managementContext,
            function (
              actionRequest: MafiaRoyale.Rooms.RoomManagementRequest,
              actionContext: MafiaRoyale.Rooms.RoomManagementContext
            ): MafiaRoyale.Rooms.RoomManagementResult {
              if (
                typeof actionRequest.setting !== "string" ||
                typeof actionRequest.value !== "number"
              ) {
                throw new Error("Invalid room time setting data");
              }

              var updatedTimeSettings = updateRoomTimeSetting(
                actionContext.state.timeSettings,
                actionRequest.setting,
                actionRequest.value
              );

              if (!updatedTimeSettings) {
                throw new Error("Invalid room time setting");
              }

              actionContext.state.timeSettings = updatedTimeSettings;

              return MafiaRoyale.Rooms.createRoomManagementResult(
                true,
                "set_time_setting",
                undefined,
                { timeSettings: actionContext.state.timeSettings }
              );
            }
          );

          return {
            state: state,
            data: JSON.stringify({
              ok: timeResult.ok,
              action: timeResult.action,
              timeSettings: state.timeSettings
            })
          };
        }

        if (state.gameStatus !== GameStatuses.WAITING) {
          throw new Error("God management is only available before game start");
        }

        if (request.action === "assign") {
          if (
            typeof request.targetId !== "string" ||
            request.targetId.length === 0 ||
            (request.slot !== GodSlots.GOD_ONE &&
             request.slot !== GodSlots.GOD_TWO) ||
            !canChangeGodAssignments(role, false)
          ) {
            throw new Error("Invalid god assignment request");
          }

          assignPlayerToGodSlot(state, request.targetId, request.slot);
        } else if (request.action === "remove") {
          if (
            (request.slot !== GodSlots.GOD_ONE &&
             request.slot !== GodSlots.GOD_TWO) ||
            !canKickGod(role, false)
          ) {
            throw new Error("Invalid god removal request");
          }

          removeGodFromSlot(state, request.slot);
        } else {
          if (!canPromoteGodTwo(role, false)) {
            throw new Error("God promotion permission denied");
          }

          promoteGodTwoToGodOne(state);
        }

        if (typeof ctx.matchId === "string" && ctx.matchId.length > 0) {
          MafiaRoyale.Rooms.saveRoomManagementChanges(managementContext);
        }

        return {
          state: state,
          data: JSON.stringify({ ok: true, action: request.action })
        };
      }
    };
  }
}
