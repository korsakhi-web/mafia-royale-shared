namespace MafiaRoyale {
  export namespace Admin {
    export const GlobalAdminStorage = {
      COLLECTION: "mafia_royale_admins",
      SCHEMA_VERSION: 1
    };

    export interface GlobalAdminRecord {
      userId: string;
      globalRole: string;
      schemaVersion: number;
    }

    export interface StoredGlobalAdminRecord {
      data: GlobalAdminRecord;
      version: string;
    }

    export function isValidGlobalAdminRole(globalRole: string): boolean {
      return globalRole === GlobalAdmin.Roles.DEPUTY ||
        globalRole === GlobalAdmin.Roles.SENIOR_MODERATOR ||
        globalRole === GlobalAdmin.Roles.MODERATOR;
    }

    export function saveGlobalAdminRecord(
      nk: nkruntime.Nakama,
      data: GlobalAdminRecord,
      version: string
    ): string {
      if (!data ||
          typeof data.userId !== "string" ||
          data.userId.length === 0 ||
          !isValidGlobalAdminRole(data.globalRole) ||
          data.schemaVersion !== GlobalAdminStorage.SCHEMA_VERSION) {
        throw new Error("Invalid global admin record");
      }

      if (typeof version !== "string" ||
          (version !== "*" && version.length === 0)) {
        throw new Error("Invalid storage version");
      }

      var acknowledgements = nk.storageWrite([{
        collection: GlobalAdminStorage.COLLECTION,
        key: data.userId,
        userId: "",
        value: {
          userId: data.userId,
          globalRole: data.globalRole,
          schemaVersion: data.schemaVersion
        },
        version: version,
        permissionRead: 0,
        permissionWrite: 0
      }]);

      if (!acknowledgements ||
          acknowledgements.length !== 1 ||
          typeof acknowledgements[0].version !== "string" ||
          acknowledgements[0].version.length === 0) {
        throw new Error("Global admin storage write failed");
      }

      return acknowledgements[0].version;
    }

    export function loadGlobalAdminRecord(
      nk: nkruntime.Nakama,
      userId: string
    ): StoredGlobalAdminRecord | null {
      if (typeof userId !== "string" || userId.length === 0) {
        throw new Error("Invalid global admin user ID");
      }

      var objects = nk.storageRead([{
        collection: GlobalAdminStorage.COLLECTION,
        key: userId,
        userId: ""
      }]);

      if (!objects || objects.length === 0) {
        return null;
      }

      var stored = objects[0];
      var value = stored.value as any;

      if (!value ||
          value.userId !== userId ||
          !isValidGlobalAdminRole(value.globalRole) ||
          value.schemaVersion !== GlobalAdminStorage.SCHEMA_VERSION ||
          typeof stored.version !== "string" ||
          stored.version.length === 0) {
        throw new Error("Invalid stored global admin record");
      }

      return {
        data: {
          userId: userId,
          globalRole: value.globalRole,
          schemaVersion: GlobalAdminStorage.SCHEMA_VERSION
        },
        version: stored.version
      };
    }

    var configuredGlobalCreatorId: string | null = null;

    export function configureGlobalCreator(env: string[]): void {
      if (!Array.isArray(env)) {
        throw new Error("Invalid Nakama runtime environment");
      }

      var found: string | null = null;
      for (var i = 0; i < env.length; i++) {
        var entry = env[i];
        if (typeof entry !== "string") {
          continue;
        }

        var separator = entry.indexOf("=");
        if (separator <= 0 ||
            entry.substring(0, separator) !== "MAFIA_GLOBAL_CREATOR_ID") {
          continue;
        }

        var value = entry.substring(separator + 1).trim();
        if (value.length === 0) {
          continue;
        }
        if (found !== null) {
          throw new Error("Invalid or duplicate MAFIA_GLOBAL_CREATOR_ID");
        }
        found = value;
      }

      configuredGlobalCreatorId = found;
    }

    export function isGlobalCreator(userId: string): boolean {
      return typeof userId === "string" &&
        userId.length > 0 &&
        configuredGlobalCreatorId !== null &&
        userId === configuredGlobalCreatorId;
    }
  }
}
