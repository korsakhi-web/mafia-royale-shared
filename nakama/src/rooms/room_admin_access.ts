namespace MafiaRoyale {
  export namespace Rooms {

    export function isSeatedRoomGod(
      userId: string,
      room: RoomState
    ): boolean {
      if (!userId || !room) {
        return false;
      }

      var isGodOne =
        room.godOneUserId === userId &&
        room.godOnePlayer !== null &&
        room.godOnePlayer.userId === userId;

      var isGodTwo =
        room.godTwoUserId === userId &&
        room.godTwoPlayer !== null &&
        room.godTwoPlayer.userId === userId;

      return isGodOne || isGodTwo;
    }

    export function canManageRoomWithGroupMembership(
      nk: nkruntime.Nakama,
      userId: string,
      room: RoomState,
      groupLeaderId: string | null,
      groupDeputyId: string | null
    ): boolean {
      if (!nk || !userId || !room) {
        return false;
      }

      if (room.gameStatus === GameStatuses.IN_PROGRESS) {
        return isSeatedRoomGod(userId, room);
      }

      if (room.gameStatus !== GameStatuses.WAITING) {
        return false;
      }

      if (isSeatedRoomGod(userId, room)) {
        return true;
      }

      if (!MafiaRoyale.Groups.isGroupMember(nk, room.groupId, userId)) {
        return false;
      }

      var storedGroup = MafiaRoyale.Groups.loadGroupManagementData(
        nk,
        room.groupId
      );

      if (storedGroup === null) {
        return false;
      }

      var isOwner = userId === room.roomOwnerId;
      var isLeader = userId === storedGroup.data.leaderId;
      var isDeputy = userId === storedGroup.data.deputyId;
      var isRoomCreator =
        storedGroup.data.roomCreatorIds.indexOf(userId) !== -1;

      return isOwner || isLeader || isDeputy || isRoomCreator;
    }

    export function canManageRoomSettings(
      nk: nkruntime.Nakama,
      userId: string,
      room: RoomState,
      groupLeaderId: string | null,
      groupDeputyId: string | null
    ): boolean {
      return canManageRoomWithGroupMembership(
        nk,
        userId,
        room,
        groupLeaderId,
        groupDeputyId
      );
    }

  }
}
