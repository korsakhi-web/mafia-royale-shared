namespace MafiaRoyale {
  export namespace Rooms {
    export const Limits = {
      MAX_PLAYERS: 16,
      GOD_COUNT: 2
    };
    export const GodSlots = {
      GOD_ONE: "god_1",
      GOD_TWO: "god_2"
    };
  }
}
namespace MafiaRoyale {
  export namespace Rooms {
    export function getGodSeatNumbers(playerCount: number, selectionOrder: string[]): { godOne: number | null; godTwo: number | null } {
      if (playerCount < 0 || playerCount > Limits.MAX_PLAYERS + Limits.GOD_COUNT || Math.floor(playerCount) !== playerCount) {
        throw new Error("Invalid player count");
      }
      if (selectionOrder.length > Limits.GOD_COUNT || (selectionOrder.length === 2 && selectionOrder[0] === selectionOrder[1]) || selectionOrder.some(function (slot) { return slot !== GodSlots.GOD_ONE && slot !== GodSlots.GOD_TWO; })) {
        throw new Error("Invalid god selection order");
      }
      var seats: { godOne: number | null; godTwo: number | null } = { godOne: null, godTwo: null };
      for (var i = 0; i < selectionOrder.length; i++) {
        if (selectionOrder[i] === GodSlots.GOD_ONE) seats.godOne = playerCount + i + 1;
        if (selectionOrder[i] === GodSlots.GOD_TWO) seats.godTwo = playerCount + i + 1;
      }
      return seats;
    }
}
  }
namespace MafiaRoyale {
  export namespace Rooms {
    export function canManageGods(role: string): boolean {
      return role === "owner" || role === "leader" || role === "deputy" || role === "room_creator";
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function reindexPlayerSeats(players: RoomPlayer[]): RoomPlayer[] {
      for (var i = 0; i < players.length; i++) {
        players[i].seatNumber = i + 1;
      }
      return players;
    }
  }
}
