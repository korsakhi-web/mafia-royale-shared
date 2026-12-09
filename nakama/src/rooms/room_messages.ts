namespace MafiaRoyale {
  export namespace Rooms {
    export const MessageOpcodes = {
      ROOM_STATE: 100,
      PLAYER_JOINED: 101,
      PLAYER_LEFT: 102,
      PLAYER_KICKED: 103,
      PLAYER_SEAT_CHANGED: 104,

      GOD_ASSIGN: 110,
      GOD_REMOVE: 111,
      GOD_PROMOTE: 112,

      GAME_START: 120,
      GAME_END: 121,
      PLAYER_KILL: 122,
      PLAYER_REVIVE: 123,

      ROOM_SETTINGS_UPDATE: 130,
      ROOM_LIGHTING_CHANGED: 131,
      ERROR: 199
    };
  }
}
