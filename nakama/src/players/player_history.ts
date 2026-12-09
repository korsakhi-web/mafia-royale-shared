namespace MafiaRoyale {
  export namespace Players {
    export const PlayerHistoryStorage = {
      COLLECTION: "mafia_royale_player_profiles",
      SCHEMA_VERSION: 1
    };

    export interface PlayerHistory {
      userId: string;
      disconnectCount: number;
      kickCount: number;
      schemaVersion: number;
    }

    export interface StoredPlayerHistory {
      data: PlayerHistory;
      version: string;
    }

    export function createPlayerHistory(userId: string): PlayerHistory {
      if (!userId) {
        throw new Error("Invalid player ID");
      }

      return {
        userId: userId,
        disconnectCount: 0,
        kickCount: 0,
        schemaVersion: PlayerHistoryStorage.SCHEMA_VERSION
      };
    }

    export function savePlayerHistory(
      nk: nkruntime.Nakama,
      data: PlayerHistory,
      version: string
    ): string {
      if (!data.userId ||
          typeof version !== "string" ||
          (version !== "*" && version.length === 0) ||
          !(typeof data.disconnectCount === "number" && isFinite(data.disconnectCount) && Math.floor(data.disconnectCount) === data.disconnectCount) ||
          data.disconnectCount < 0 ||
          !(typeof data.kickCount === "number" && isFinite(data.kickCount) && Math.floor(data.kickCount) === data.kickCount) ||
          data.kickCount < 0 ||
          data.schemaVersion !== PlayerHistoryStorage.SCHEMA_VERSION) {
        throw new Error("Invalid player history data");
      }

      var acknowledgements = nk.storageWrite([{
        collection: PlayerHistoryStorage.COLLECTION,
        key: data.userId,
        userId: "",
        value: data,
        version: version,
        permissionRead: 0,
        permissionWrite: 0
      }]);

      if (!acknowledgements ||
          acknowledgements.length !== 1 ||
          typeof acknowledgements[0].version !== "string" ||
          acknowledgements[0].version.length === 0) {
        throw new Error("Player history storage write failed");
      }

      return acknowledgements[0].version;
    }

    export function loadPlayerHistory(
      nk: nkruntime.Nakama,
      userId: string
    ): StoredPlayerHistory | null {
      if (!userId) {
        throw new Error("Invalid player ID");
      }

      var objects = nk.storageRead([{
        collection: PlayerHistoryStorage.COLLECTION,
        key: userId,
        userId: ""
      }]);

      if (!objects || objects.length === 0) {
        return null;
      }

      var stored = objects[0];
      var value = stored.value as any;

      if (value.userId !== userId ||
          !(typeof value.disconnectCount === "number" && isFinite(value.disconnectCount) && Math.floor(value.disconnectCount) === value.disconnectCount) ||
          value.disconnectCount < 0 ||
          !(typeof value.kickCount === "number" && isFinite(value.kickCount) && Math.floor(value.kickCount) === value.kickCount) ||
          value.kickCount < 0 ||
          value.schemaVersion !== PlayerHistoryStorage.SCHEMA_VERSION ||
          typeof stored.version !== "string" ||
          stored.version.length === 0) {
        throw new Error("Invalid stored player history");
      }

      return {
        data: {
          userId: userId,
          disconnectCount: value.disconnectCount,
          kickCount: value.kickCount,
          schemaVersion: PlayerHistoryStorage.SCHEMA_VERSION
        },
        version: stored.version
      };
    }

    export function addPlayerDisconnect(
      nk: nkruntime.Nakama,
      userId: string
    ): void {
      updatePlayerHistoryCount(nk, userId, "disconnectCount");
    }

    export function addPlayerKick(
      nk: nkruntime.Nakama,
      userId: string
    ): void {
      updatePlayerHistoryCount(nk, userId, "kickCount");
    }

    function updatePlayerHistoryCount(
      nk: nkruntime.Nakama,
      userId: string,
      field: "disconnectCount" | "kickCount"
    ): void {
      for (var attempt = 0; attempt < 5; attempt++) {
        var stored = loadPlayerHistory(nk, userId);
        var data = stored === null
          ? createPlayerHistory(userId)
          : stored.data;

        data[field] += 1;

        try {
          savePlayerHistory(
            nk,
            data,
            stored === null ? "*" : stored.version
          );
          return;
        } catch (error) {
          if (attempt === 4) {
            throw error;
          }
        }
      }
    }
  }
}
