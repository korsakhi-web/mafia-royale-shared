namespace MafiaRoyale {
  export namespace Admin {
    export function canUseGhostMode(globalRole: string, isGlobalCreator: boolean): boolean {
      return globalRole === GlobalAdmin.Roles.CREATOR && isGlobalCreator === true;
    }

    export function canInteractInGhostMode(): boolean {
      return false;
    }

    export function canSendVoiceInGhostMode(): boolean {
      return false;
    }

    export function canReceiveVoice(isGhostMode: boolean): boolean {
      return isGhostMode === true;
    }

    export function shouldAppearInPlayerList(isGhostMode: boolean): boolean {
      return isGhostMode === false;
    }

    export function shouldShowGhostSeat(isGhostMode: boolean): boolean {
      return isGhostMode === false;
    }

    export function canEnterAnyRoom(isGlobalCreator: boolean): boolean {
      return isGlobalCreator === true;
    }
  }
}
