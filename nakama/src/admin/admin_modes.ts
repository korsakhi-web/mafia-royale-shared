namespace MafiaRoyale {
  export namespace Admin {
    export const EntryModes = {
      NORMAL: "normal",
      SPECIAL: "special",
      GHOST: "ghost"
    };

    export function isGhostEntry(mode: string): boolean {
      return mode === EntryModes.GHOST;
    }

    export function isNormalEntry(mode: string): boolean {
      return mode === EntryModes.NORMAL;
    }

    export function isSpecialEntry(mode: string): boolean {
      return mode === EntryModes.SPECIAL;
    }

    export function isGlobalAdminRole(globalRole: string): boolean {
      return globalRole === GlobalAdmin.Roles.CREATOR ||
        globalRole === GlobalAdmin.Roles.DEPUTY ||
        globalRole === GlobalAdmin.Roles.SENIOR_MODERATOR ||
        globalRole === GlobalAdmin.Roles.MODERATOR;
    }

    export function canSelectEntryMode(globalRole: string, isGlobalCreator: boolean): boolean {
      return isGlobalAdminRole(globalRole) &&
        (globalRole !== GlobalAdmin.Roles.CREATOR || isGlobalCreator === true);
    }

    export function isValidRoomEntryMode(mode: string): boolean {
      return mode === EntryModes.NORMAL ||
        mode === EntryModes.SPECIAL ||
        mode === EntryModes.GHOST;
    }
  }
}
