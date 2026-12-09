namespace MafiaRoyale {
  export namespace Admin {
    export function canEnterRoom(): boolean {
      return true;
    }

    export function canUseRoomEntryMode(
      globalRole: string,
      isGlobalCreator: boolean,
      mode: string
    ): boolean {
      if (!isValidRoomEntryMode(mode)) {
        return false;
      }

      if (mode === EntryModes.NORMAL) {
        return true;
      }

      if (mode === EntryModes.SPECIAL) {
        return isGlobalAdminRole(globalRole) &&
          (globalRole !== GlobalAdmin.Roles.CREATOR || isGlobalCreator === true);
      }

      if (mode === EntryModes.GHOST) {
        return canUseGhostMode(globalRole, isGlobalCreator);
      }

      return false;
    }

    export function occupiesPlayerSeat(mode: string): boolean {
      return mode === EntryModes.NORMAL;
    }

    export function occupiesGodSlot(): boolean {
      return false;
    }

    export function isAdministrativeObserver(mode: string): boolean {
      return mode === EntryModes.SPECIAL || mode === EntryModes.GHOST;
    }
  }
}
