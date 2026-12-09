namespace MafiaRoyale {
  export namespace Rooms {
    export const WAITING_ROOM_DISCONNECT_LIMIT_MS = 30 * 1000;

    export function hasWaitingDisconnectExpired(
      disconnectedAt: number | null,
      nowMs: number
    ): boolean {
      return disconnectedAt !== null &&
        nowMs - disconnectedAt >= WAITING_ROOM_DISCONNECT_LIMIT_MS;
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export interface DisconnectState {
      dayDisconnectedSince: number | null;
      disconnectPhase: string | null;
      dayDisconnectedTotalMs: number;
      nightDisconnectedSince: number | null;
      disconnected: boolean;
      disconnectKilled: boolean;
      disconnectHistoryRecorded: boolean;
    }

    export function createDisconnectState(): DisconnectState {
      return {
        dayDisconnectedSince: null,
        disconnectPhase: null,
        dayDisconnectedTotalMs: 0,
        nightDisconnectedSince: null,
        disconnected: false,
        disconnectKilled: false,
        disconnectHistoryRecorded: false
      };
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function startDisconnect(
      state: DisconnectState,
      phase: string,
      nowMs: number
    ): DisconnectState {
      if (state.disconnected || state.disconnectKilled) {
        return state;
      }

      state.disconnected = true;
      state.disconnectPhase = phase;

      if (isDayPhase(phase)) {
        state.dayDisconnectedSince = nowMs;
      } else if (isRegularNightPhase(phase)) {
        state.nightDisconnectedSince = nowMs;
      }

      return state;
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function endDisconnect(
      state: DisconnectState,
      nowMs: number
    ): DisconnectState {
      if (!state.disconnected) {
        return state;
      }

      if (
        state.disconnectPhase === GamePhases.DAY &&
        state.dayDisconnectedSince !== null
      ) {
        state.dayDisconnectedTotalMs += Math.max(
          0,
          nowMs - state.dayDisconnectedSince
        );
        state.dayDisconnectedSince = null;
      }

      if (state.disconnectPhase === GamePhases.NIGHT) {
        state.nightDisconnectedSince = null;
      }

      state.disconnected = false;
      state.disconnectPhase = null;
      return state;
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export const DAY_DISCONNECT_LIMIT_MS = 5 * 60 * 1000;

    export function hasReachedDayDisconnectLimit(
      state: DisconnectState,
      nowMs: number
    ): boolean {
      if (state.disconnectKilled) {
        return true;
      }

      var totalMs = state.dayDisconnectedTotalMs;

      if (
        state.disconnected &&
        state.disconnectPhase === GamePhases.DAY &&
        state.dayDisconnectedSince !== null
      ) {
        totalMs += Math.max(0, nowMs - state.dayDisconnectedSince);
      }

      return totalMs >= DAY_DISCONNECT_LIMIT_MS;
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export const NIGHT_DISCONNECT_LIMIT_MS = 10 * 1000;

    export function hasReachedNightDisconnectLimit(
      state: DisconnectState,
      nowMs: number
    ): boolean {
      if (state.disconnectKilled) {
        return true;
      }

      return (
        state.disconnected &&
        state.disconnectPhase === GamePhases.NIGHT &&
        state.nightDisconnectedSince !== null &&
        nowMs - state.nightDisconnectedSince >= NIGHT_DISCONNECT_LIMIT_MS
      );
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export const DisconnectDeathReasons = {
      DAY_LIMIT: "disconnect_day_limit",
      NIGHT_LIMIT: "disconnect_night_limit"
    };

    export function isDisconnectDeath(deathReason: string | null): boolean {
      return (
        deathReason === DisconnectDeathReasons.DAY_LIMIT ||
        deathReason === DisconnectDeathReasons.NIGHT_LIMIT
      );
    }
  }
}

namespace MafiaRoyale {
  export namespace Rooms {
    export function changeDisconnectPhase(
      state: DisconnectState,
      newPhase: string,
      nowMs: number
    ): DisconnectState {
      if (!state.disconnected || state.disconnectKilled) {
        return state;
      }

      if (state.disconnectPhase === newPhase) {
        return state;
      }

      if (
        state.disconnectPhase === GamePhases.DAY &&
        state.dayDisconnectedSince !== null
      ) {
        state.dayDisconnectedTotalMs += Math.max(
          0,
          nowMs - state.dayDisconnectedSince
        );
        state.dayDisconnectedSince = null;
      }

      if (state.disconnectPhase === GamePhases.NIGHT) {
        state.nightDisconnectedSince = null;
      }

      state.disconnectPhase = newPhase;

      if (isDayPhase(newPhase)) {
        state.dayDisconnectedSince = nowMs;
      } else if (isRegularNightPhase(newPhase)) {
        state.nightDisconnectedSince = nowMs;
      }

      return state;
    }
  }
}
