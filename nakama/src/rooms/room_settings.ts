namespace MafiaRoyale {
  export namespace Rooms {

    export const RoomLightingModes = {
      DAY: "day",
      DUSK: "dusk"
    };

    export function isValidRoomLightingMode(mode: string): boolean {
      return mode === RoomLightingModes.DAY ||
        mode === RoomLightingModes.DUSK;
    }

    export function updateRoomLighting(
      currentMode: string,
      newMode: string
    ): string | null {
      if (!isValidRoomLightingMode(newMode)) {
        return null;
      }

      return newMode;
    }

    export const RoomTimeLimits = {
      INTRO_DAY: { min: 30, max: 200 },
      DAY: { min: 30, max: 200 },
      CITIZEN_NIGHT: { min: 30, max: 200 },
      MAFIA_NIGHT: { min: 30, max: 200 },
      CHAOS_DAY: { min: 90, max: 200 },
      DEFENSE: { min: 30, max: 200 },
      LAST_WILL: { min: 30, max: 200 }
    };

    export interface RoomTimeSettings {
      introDaySeconds: number;
      daySeconds: number;
      citizenNightSeconds: number;
      mafiaNightSeconds: number;
      chaosDaySeconds: number;
      defenseSeconds: number;
      lastWillSeconds: number;
    }

    export function createDefaultRoomTimeSettings(): RoomTimeSettings {
      return {
        introDaySeconds: 30,
        daySeconds: 30,
        citizenNightSeconds: 30,
        mafiaNightSeconds: 30,
        chaosDaySeconds: 90,
        defenseSeconds: 30,
        lastWillSeconds: 30
      };
    }

    export function isValidRoomTimeSettings(
      settings: RoomTimeSettings
    ): boolean {
      if (!settings) {
        return false;
      }

      return (
        isWithinTimeLimit(settings.introDaySeconds, RoomTimeLimits.INTRO_DAY) &&
        isWithinTimeLimit(settings.daySeconds, RoomTimeLimits.DAY) &&
        isWithinTimeLimit(settings.citizenNightSeconds, RoomTimeLimits.CITIZEN_NIGHT) &&
        isWithinTimeLimit(settings.mafiaNightSeconds, RoomTimeLimits.MAFIA_NIGHT) &&
        isWithinTimeLimit(settings.chaosDaySeconds, RoomTimeLimits.CHAOS_DAY) &&
        isWithinTimeLimit(settings.defenseSeconds, RoomTimeLimits.DEFENSE) &&
        isWithinTimeLimit(settings.lastWillSeconds, RoomTimeLimits.LAST_WILL)
      );
    }

    export function updateRoomTimeSetting(
      current: RoomTimeSettings,
      setting: string,
      value: number
    ): RoomTimeSettings | null {
      if (!current || !isValidRoomTimeSetting(setting, value)) {
        return null;
      }

      var updated: RoomTimeSettings = {
        introDaySeconds: current.introDaySeconds,
        daySeconds: current.daySeconds,
        citizenNightSeconds: current.citizenNightSeconds,
        mafiaNightSeconds: current.mafiaNightSeconds,
        chaosDaySeconds: current.chaosDaySeconds,
        defenseSeconds: current.defenseSeconds,
        lastWillSeconds: current.lastWillSeconds
      };

      switch (setting) {
        case "introDaySeconds":
          updated.introDaySeconds = value;
          break;
        case "daySeconds":
          updated.daySeconds = value;
          break;
        case "citizenNightSeconds":
          updated.citizenNightSeconds = value;
          break;
        case "mafiaNightSeconds":
          updated.mafiaNightSeconds = value;
          break;
        case "chaosDaySeconds":
          updated.chaosDaySeconds = value;
          break;
        case "defenseSeconds":
          updated.defenseSeconds = value;
          break;
        case "lastWillSeconds":
          updated.lastWillSeconds = value;
          break;
        default:
          return null;
      }

      return updated;
    }

    export function isValidRoomTimeSetting(
      setting: string,
      value: number
    ): boolean {
      switch (setting) {
        case "introDaySeconds":
          return isWithinTimeLimit(value, RoomTimeLimits.INTRO_DAY);
        case "daySeconds":
          return isWithinTimeLimit(value, RoomTimeLimits.DAY);
        case "citizenNightSeconds":
          return isWithinTimeLimit(value, RoomTimeLimits.CITIZEN_NIGHT);
        case "mafiaNightSeconds":
          return isWithinTimeLimit(value, RoomTimeLimits.MAFIA_NIGHT);
        case "chaosDaySeconds":
          return isWithinTimeLimit(value, RoomTimeLimits.CHAOS_DAY);
        case "defenseSeconds":
          return isWithinTimeLimit(value, RoomTimeLimits.DEFENSE);
        case "lastWillSeconds":
          return isWithinTimeLimit(value, RoomTimeLimits.LAST_WILL);
        default:
          return false;
      }
    }

    function isWithinTimeLimit(
      value: number,
      limits: { min: number; max: number }
    ): boolean {
      return typeof value === "number" &&
        value % 1 === 0 &&
        value >= limits.min &&
        value <= limits.max;
    }

  }
}
