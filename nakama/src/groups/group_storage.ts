namespace MafiaRoyale {
  export namespace Groups {
    export const GroupStorage = {
      COLLECTION: "mafia_royale_groups",
      SCHEMA_VERSION: 2
    };

    export interface GroupManagementData {
      groupId: string;
      leaderId: string;
      deputyId: string | null;
      roomCreatorIds: string[];
      schemaVersion: number;
    }

    export function saveGroupManagementData(
      nk: nkruntime.Nakama,
      data: GroupManagementData,
      version: string
    ): string {
      if (typeof version !== "string" || (version !== "*" && version.length === 0)) {
        throw new Error("Invalid storage version");
      }
      if (data.deputyId !== null && (!data.deputyId || data.deputyId === data.leaderId)) {
        throw new Error("Invalid group deputy");
      }
      if (!data.groupId || !data.leaderId || data.schemaVersion !== GroupStorage.SCHEMA_VERSION) {
        throw new Error("Invalid group management data");
      }
      if (!Array.isArray(data.roomCreatorIds)) {
        throw new Error("Invalid room creator list");
      }

      var seenRoomCreators: { [userId: string]: boolean } = {};
      for (var i = 0; i < data.roomCreatorIds.length; i++) {
        var creatorId = data.roomCreatorIds[i];
        if (typeof creatorId !== "string" ||
            creatorId.length === 0 ||
            creatorId === data.leaderId ||
            creatorId === data.deputyId ||
            seenRoomCreators[creatorId]) {
          throw new Error("Invalid room creator entry");
        }
        seenRoomCreators[creatorId] = true;
      }

      var acknowledgements = nk.storageWrite([{
        collection: GroupStorage.COLLECTION,
        key: data.groupId,
        userId: "",
        value: {
          groupId: data.groupId,
          leaderId: data.leaderId,
          deputyId: data.deputyId,
          roomCreatorIds: data.roomCreatorIds,
          schemaVersion: data.schemaVersion
        },
        version: version,
        permissionRead: 0,
        permissionWrite: 0
      }]);

      if (!acknowledgements || acknowledgements.length !== 1) {
        throw new Error("Group management storage write failed");
      }

      if (typeof acknowledgements[0].version !== "string" || acknowledgements[0].version.length === 0) {
        throw new Error("Invalid storage write acknowledgement");
      }
      return acknowledgements[0].version;
    }
  }
}

namespace MafiaRoyale {
  export namespace Groups {
    export interface StoredGroupManagementData {
      data: GroupManagementData;
      version: string;
    }

    export function loadGroupManagementData(
      nk: nkruntime.Nakama,
      groupId: string
    ): StoredGroupManagementData | null {
      if (!groupId) {
        throw new Error("Invalid group ID");
      }

      var objects = nk.storageRead([{
        collection: GroupStorage.COLLECTION,
        key: groupId,
        userId: ""
      }]);

      if (!objects || objects.length === 0) {
        return null;
      }

      var stored = objects[0];
      var value = stored.value as any;

      if (value.groupId !== groupId ||
          typeof value.leaderId !== "string" ||
          value.leaderId.length === 0 ||
          (value.deputyId !== null &&
           (typeof value.deputyId !== "string" ||
            value.deputyId.length === 0 ||
            value.deputyId === value.leaderId)) ||
          typeof stored.version !== "string" ||
          stored.version.length === 0 ||
          (value.schemaVersion !== 1 &&
           value.schemaVersion !== GroupStorage.SCHEMA_VERSION)) {
        throw new Error("Invalid stored group management data");
      }

      var roomCreatorIds: string[] = [];
      var version = stored.version;

      if (value.schemaVersion === 1) {
        version = saveGroupManagementData(nk, {
          groupId: groupId,
          leaderId: value.leaderId,
          deputyId: value.deputyId,
          roomCreatorIds: [],
          schemaVersion: GroupStorage.SCHEMA_VERSION
        }, stored.version);
      } else {
        if (!Array.isArray(value.roomCreatorIds)) {
          throw new Error("Invalid stored room creator list");
        }

        roomCreatorIds = value.roomCreatorIds;
        var seen: { [userId: string]: boolean } = {};

        for (var i = 0; i < roomCreatorIds.length; i++) {
          var creatorId = roomCreatorIds[i];
          if (typeof creatorId !== "string" ||
              creatorId.length === 0 ||
              creatorId === value.leaderId ||
              creatorId === value.deputyId ||
              seen[creatorId]) {
            throw new Error("Invalid stored room creator entry");
          }
          seen[creatorId] = true;
        }
      }

      return {
        data: {
          groupId: groupId,
          leaderId: value.leaderId,
          deputyId: value.deputyId,
          roomCreatorIds: roomCreatorIds,
          schemaVersion: GroupStorage.SCHEMA_VERSION
        },
        version: version
      };
    }
  }
}

namespace MafiaRoyale {
  export namespace Groups {
    export function createGroupManagementData(
      nk: nkruntime.Nakama,
      groupId: string,
      leaderId: string
    ): string {
      if (groupId.length === 0 || leaderId.length === 0) {
        throw new Error('Invalid group initialization data');
      }

      return saveGroupManagementData(
        nk,
        {
          groupId: groupId,
          leaderId: leaderId,
          roomCreatorIds: [],
          deputyId: null,
          schemaVersion: GroupStorage.SCHEMA_VERSION
        },
        '*'
      );
    }
  }
}

namespace MafiaRoyale {
  export namespace Groups {
    export function setGroupDeputy(
      nk: nkruntime.Nakama,
      groupId: string,
      callerId: string,
      deputyId: string | null
    ): string {
      var stored = loadGroupManagementData(nk, groupId);

      if (stored === null) {
        throw new Error("Group management data not found");
      }

      if (callerId.length === 0 ||
          callerId !== stored.data.leaderId ||
          isGroupMember(nk, groupId, callerId) === false) {
        throw new Error("Only the group leader can change the deputy");
      }

      if (deputyId !== null &&
          (deputyId.length === 0 ||
           deputyId === stored.data.leaderId ||
           isGroupMember(nk, groupId, deputyId) === false)) {
        throw new Error("Invalid group deputy");
      }

      var updated: GroupManagementData = {
        groupId: stored.data.groupId,
        leaderId: stored.data.leaderId,
        deputyId: deputyId,
        roomCreatorIds: stored.data.roomCreatorIds,
        schemaVersion: GroupStorage.SCHEMA_VERSION
      };

      return saveGroupManagementData(nk, updated, stored.version);
    }

    export function setGroupRoomCreator(
    nk: nkruntime.Nakama,
    groupId: string,
    callerId: string,
    targetId: string,
    enabled: boolean
  ): string {
    var stored = loadGroupManagementData(nk, groupId);

    if (stored === null) {
      throw new Error("Group management data not found");
    }

    if (!callerId ||
        (callerId !== stored.data.leaderId &&
         callerId !== stored.data.deputyId) ||
        !isGroupMember(nk, groupId, callerId)) {
      throw new Error("Only group leader or deputy can manage room creator access");
    }

    if (!targetId ||
        !isGroupMember(nk, groupId, targetId) ||
        targetId === stored.data.leaderId ||
        targetId === stored.data.deputyId) {
      throw new Error("Invalid room creator target");
    }

    var updatedIds = stored.data.roomCreatorIds.slice();
    var index = updatedIds.indexOf(targetId);

    if (enabled && index === -1) {
      updatedIds.push(targetId);
    } else if (!enabled && index !== -1) {
      updatedIds.splice(index, 1);
    }

    var updated: GroupManagementData = {
      groupId: stored.data.groupId,
      leaderId: stored.data.leaderId,
      deputyId: stored.data.deputyId,
      roomCreatorIds: updatedIds,
      schemaVersion: GroupStorage.SCHEMA_VERSION
    };

    return saveGroupManagementData(nk, updated, stored.version);
  }
  }
}

namespace MafiaRoyale {
  export namespace Groups {
    export function isGroupMember(
      nk: nkruntime.Nakama,
      groupId: string,
      userId: string
    ): boolean {
      if (
        !nk ||
        typeof groupId !== "string" ||
        groupId.length === 0 ||
        typeof userId !== "string" ||
        userId.length === 0
      ) {
        return false;
      }

      try {
        var cursor: string | undefined;
        var seenCursors: string[] = [];

        do {
          var result = nk.groupUsersList(groupId, 100, undefined, cursor);

          if (
            !result ||
            typeof result !== "object" ||
            !Array.isArray(result.groupUsers)
          ) {
            return false;
          }

          var members = result.groupUsers;

          for (var i = 0; i < members.length; i++) {
            var member = members[i];

            if (
              !member ||
              typeof member !== "object" ||
              !member.user ||
              typeof member.user.userId !== "string" ||
              typeof member.state !== "number"
            ) {
              return false;
            }

            if (
              (member.state === 0 ||
               member.state === 1 ||
               member.state === 2) &&
              member.user.userId === userId
            ) {
              return true;
            }
          }

          var nextCursor = result.cursor;

          if (nextCursor !== undefined && nextCursor !== null) {
            if (
              typeof nextCursor !== "string" ||
              nextCursor.length === 0 ||
              seenCursors.indexOf(nextCursor) !== -1
            ) {
              return false;
            }

            seenCursors.push(nextCursor);
            cursor = nextCursor;
          } else {
            cursor = undefined;
          }
        } while (cursor);

        return false;
      } catch (error) {
        return false;
      }
    }
  }
}

namespace MafiaRoyale {
  export namespace Groups {
    export function leaveGroup(
      nk: nkruntime.Nakama,
      groupId: string,
      userId: string
    ): { groupId: string; removedDeputy: boolean; removedRoomCreator: boolean } {
      if (!nk || !groupId || !userId) {
        throw new Error("Invalid group leave request");
      }

      if (!isGroupMember(nk, groupId, userId)) {
        throw new Error("Active group membership required");
      }

      var stored = loadGroupManagementData(nk, groupId);

      if (stored === null) {
        throw new Error("Group management data not found");
      }

      if (stored.data.leaderId === userId) {
        throw new Error("Group leader must transfer leadership before leaving");
      }

      var removedDeputy = stored.data.deputyId === userId;
      var updatedCreators = stored.data.roomCreatorIds.filter(
        function (id: string): boolean {
          return id !== userId;
        }
      );
      var removedRoomCreator =
        updatedCreators.length !== stored.data.roomCreatorIds.length;

      var updated: GroupManagementData = {
        groupId: stored.data.groupId,
        leaderId: stored.data.leaderId,
        deputyId: removedDeputy ? null : stored.data.deputyId,
        roomCreatorIds: updatedCreators,
        schemaVersion: GroupStorage.SCHEMA_VERSION
      };

      saveGroupManagementData(nk, updated, stored.version);

      try {
        nk.groupUsersKick(groupId, [userId]);
      } catch (error) {
        throw new Error("Group leave failed; permissions were cleared. Please retry");
      }

      return {
        groupId: groupId,
        removedDeputy: removedDeputy,
        removedRoomCreator: removedRoomCreator
      };
    }
  }
}
