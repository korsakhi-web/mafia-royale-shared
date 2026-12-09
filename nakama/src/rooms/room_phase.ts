namespace MafiaRoyale {
  export namespace Rooms {
    export const GamePhases = {
      DAY: "day",
      INTRO_NIGHT: "intro_night",
      NIGHT: "night"
    };

    export function isValidGamePhase(phase: string): boolean {
      return phase === GamePhases.DAY ||
        phase === GamePhases.INTRO_NIGHT ||
        phase === GamePhases.NIGHT;
    }

    export function isDayPhase(phase: string): boolean {
      return phase === GamePhases.DAY;
    }

    export function isIntroNightPhase(phase: string): boolean {
      return phase === GamePhases.INTRO_NIGHT;
    }

    export function isRegularNightPhase(phase: string): boolean {
      return phase === GamePhases.NIGHT;
    }
  }
}
