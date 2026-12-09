namespace MafiaRoyale {
  export namespace Rooms {

    export interface RoomManagementRequest {
      action: string;
      actorId: string;
      targetId?: string;
      setting?: string;
      value?: number;
      lockMode?: string;
      passwordHash?: string;
      passwordSalt?: string;
      roomLighting?: string;
      seatNumber?: number;
      scenarioId?: string;
      enabled?: boolean;
    }

    export interface RoomManagementResult {
      ok: boolean;
      action: string;
      message?: string;
      data?: any;
    }

    export function createRoomManagementResult(
      ok: boolean,
      action: string,
      message?: string,
      data?: any
    ): RoomManagementResult {
      var result: RoomManagementResult = {
        ok: ok,
        action: action
      };

      if (typeof message === "string") {
        result.message = message;
      }

      if (typeof data !== "undefined") {
        result.data = data;
      }

      return result;
    }

    export interface RoomManagementContext {
      nk: nkruntime.Nakama;
      state: RoomState;
      matchId: string;
      groupLeaderId: string | null;
      groupDeputyId: string | null;
      nowMs: number;
    }

    export function authorizeRoomManagement(
      request: RoomManagementRequest,
      context: RoomManagementContext
    ): boolean {
      if (!request || !context || !request.actorId) {
        return false;
      }

      return canManageRoomWithGroupMembership(
        context.nk,
        request.actorId,
        context.state,
        context.groupLeaderId,
        context.groupDeputyId
      );
    }

    export function saveRoomManagementChanges(
      context: RoomManagementContext
    ): void {
      if (!context || !context.nk || !context.state ||
          !context.matchId) {
        throw new Error("Invalid room management save context");
      }

      saveRoomSnapshotForMatch(
        context.nk,
        context.state,
        context.matchId,
        context.nowMs
      );
    }

    export type RoomManagementActionHandler = (
      request: RoomManagementRequest,
      context: RoomManagementContext
    ) => RoomManagementResult;

    export function executeRoomManagement(
      request: RoomManagementRequest,
      context: RoomManagementContext,
      handler: RoomManagementActionHandler
    ): RoomManagementResult {
      if (!authorizeRoomManagement(request, context)) {
        throw new Error("Room management permission denied");
      }

      if (context.state.gameStatus !== GameStatuses.WAITING) {
        throw new Error("Waiting room management is only available before game start");
      }

      if (!handler) {
        throw new Error("Room management handler is required");
      }

      var result = handler(request, context);

      if (!result || result.ok !== true) {
        return result;
      }

      saveRoomManagementChanges(context);
      return result;
    }

  }
}
