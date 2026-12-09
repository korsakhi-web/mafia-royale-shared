namespace MafiaRoyale {
  export namespace Rooms {
    export function assignPlayerToGodSlot(
      state: RoomState,
      targetId: string,
      slot: string
    ): void {
      if (state.gameStatus !== GameStatuses.WAITING) {
        throw new Error("God assignments are closed");
      }

      if (slot !== GodSlots.GOD_ONE && slot !== GodSlots.GOD_TWO) {
        throw new Error("Invalid god slot");
      }

      if (slot === GodSlots.GOD_ONE && state.godOneUserId !== null) {
        throw new Error("God one slot is occupied");
      }

      if (slot === GodSlots.GOD_TWO && state.godTwoUserId !== null) {
        throw new Error("God two slot is occupied");
      }

      if (state.godOneUserId === targetId || state.godTwoUserId === targetId) {
        throw new Error("Player is already a god");
      }

      var playerIndex = -1;

      for (var i = 0; i < state.players.length; i++) {
        if (state.players[i].userId === targetId) {
          playerIndex = i;
          break;
        }
      }

      if (playerIndex === -1) {
        throw new Error("Target player is not in the room");
      }

      var player = state.players.splice(playerIndex, 1)[0];
      reindexPlayerSeats(state.players);

      if (slot === GodSlots.GOD_ONE) {
        state.godOneUserId = targetId;
        state.godOnePlayer = player;
        state.godOneDisconnectedAt = player.waitingDisconnectedAt;
      } else {
        state.godTwoUserId = targetId;
        state.godTwoPlayer = player;
        state.godTwoDisconnectedAt = player.waitingDisconnectedAt;
      }

      state.godSelectionOrder.push(slot);
      getGodSeatNumbers(state.players.length, state.godSelectionOrder);
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function removeGodFromSlot(
      state: RoomState,
      slot: string
    ): void {
      if (state.gameStatus !== GameStatuses.WAITING) {
        throw new Error("God removal is closed");
      }

      var player: RoomPlayer | null = null;

      if (slot === GodSlots.GOD_ONE) {
        if (state.godOneUserId === null || state.godOnePlayer === null) {
          throw new Error("God one slot is empty");
        }

        player = state.godOnePlayer;
        state.godOneUserId = null;
        state.godOnePlayer = null;
        state.godOneDisconnectedAt = null;
      } else if (slot === GodSlots.GOD_TWO) {
        if (state.godTwoUserId === null || state.godTwoPlayer === null) {
          throw new Error("God two slot is empty");
        }

        player = state.godTwoPlayer;
        state.godTwoUserId = null;
        state.godTwoPlayer = null;
        state.godTwoDisconnectedAt = null;
      } else {
        throw new Error("Invalid god slot");
      }

      player.waitingDisconnectedAt = null;
      state.players.push(player);
      reindexPlayerSeats(state.players);

      state.godSelectionOrder = state.godSelectionOrder.filter(
        function (selectedSlot) {
          return selectedSlot !== slot;
        }
      );
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function promoteGodTwoToGodOne(state: RoomState): void {
      if (state.gameStatus !== GameStatuses.WAITING) {
        throw new Error("God promotion is closed");
      }

      if (state.godOneUserId === null || state.godTwoUserId === null ||
          state.godOnePlayer === null || state.godTwoPlayer === null) {
        throw new Error("Both god slots must be occupied");
      }

      var userId = state.godOneUserId;
      state.godOneUserId = state.godTwoUserId;
      state.godTwoUserId = userId;

      var player = state.godOnePlayer;
      state.godOnePlayer = state.godTwoPlayer;
      state.godTwoPlayer = player;

      var disconnectedAt = state.godOneDisconnectedAt;
      state.godOneDisconnectedAt = state.godTwoDisconnectedAt;
      state.godTwoDisconnectedAt = disconnectedAt;

      state.godSelectionOrder = state.godSelectionOrder.map(
        function (slot) {
          if (slot === GodSlots.GOD_ONE) return GodSlots.GOD_TWO;
          if (slot === GodSlots.GOD_TWO) return GodSlots.GOD_ONE;
          return slot;
        }
      );
    }
  }
}
