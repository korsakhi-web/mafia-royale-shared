namespace MafiaRoyale {
  export namespace Rooms {
    export function canChangeGodAssignments(role: string, gameStarted: boolean): boolean {
      return gameStarted === false && canManageGods(role);
    }

    export function canChangeRoomTimeSettings(
      nk: nkruntime.Nakama,
      userId: string,
      state: RoomState,
      groupLeaderId: string | null,
      groupDeputyId: string | null
    ): boolean {
      return MafiaRoyale.Rooms.canManageRoomWithGroupMembership(
        nk,
        userId,
        state,
        groupLeaderId,
        groupDeputyId
      );
    }

    export function canStartGame(godSlot: string): boolean {
      return godSlot === GodSlots.GOD_ONE;
    }

    export function canStartGameWithSpecialSeats(godSlot: string, specialSeatCount: number): boolean {
      return godSlot === GodSlots.GOD_ONE &&
        specialSeatCount === 0;
    }

    export function canUseGodPowers(godSlot: string): boolean {
      return godSlot === GodSlots.GOD_ONE || godSlot === GodSlots.GOD_TWO;
    }
    export function canKickGod(role: string, gameStarted: boolean): boolean {
      return gameStarted === false && canManageGods(role);
    }

    export function canPromoteGodTwo(role: string, gameStarted: boolean): boolean {
      return gameStarted === false && canManageGods(role);
    }


  }
}
namespace MafiaRoyale {
  export namespace Rooms {
    export function canStartRoomGame(state: RoomState): boolean {
      return state.gameStatus === GameStatuses.WAITING &&
        state.godOneUserId !== null &&
        state.specialSeats.length === 0 &&
        state.players.length <= state.capacity;
    }
  }
}
