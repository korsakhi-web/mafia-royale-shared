namespace MafiaRoyale {
  export namespace Groups {
    export function countGroupDeputies(
      nk: nkruntime.Nakama,
      groupId: string
    ): number {
      var count = 0;
      var cursor: string | undefined;

      do {
        var result = nk.groupUsersList(groupId, 100, 1, cursor);

        count += result.groupUsers ? result.groupUsers.length : 0;

        if (result.cursor && result.cursor === cursor) {
          throw new Error("Group member pagination cursor repeated");
        }

        cursor = result.cursor;
      } while (cursor);

      return count;
    }
  }
}
