namespace MafiaRoyale.Wallet {
  const COLLECTION = "mafia_royale_coin_wallets";
  const SCHEMA_VERSION = 1;
  const MAX_SAFE_INTEGER = 9007199254740991;

  export interface CoinWallet {
    userId: string;
    personalCoins: number;
    giftCoins: number;
    totalGems: number;
    schemaVersion: number;
  }

  export interface StoredWallet {
    wallet: CoinWallet;
    version: string;
  }

  function isValidAmount(value: unknown): boolean {
    return (
      typeof value === "number" &&
      isFinite(value) &&
      Math.floor(value) === value &&
      value >= 0 &&
      value <= MAX_SAFE_INTEGER
    );
  }

  function validateWallet(wallet: any, userId: string): CoinWallet {
    if (
      wallet === null ||
      typeof wallet !== "object" ||
      wallet.userId !== userId ||
      wallet.schemaVersion !== SCHEMA_VERSION ||
      !isValidAmount(wallet.personalCoins) ||
      !isValidAmount(wallet.giftCoins) ||
      !isValidAmount(wallet.totalGems) ||
      wallet.personalCoins > MAX_SAFE_INTEGER - wallet.giftCoins
    ) {
      throw new Error("Invalid wallet data");
    }

    return {
      userId: wallet.userId,
      personalCoins: wallet.personalCoins,
      giftCoins: wallet.giftCoins,
      totalGems: wallet.totalGems,
      schemaVersion: wallet.schemaVersion
    };
  }

  function readStoredWallet(
    nk: nkruntime.Nakama,
    userId: string
  ): StoredWallet | null {
    var objects = nk.storageRead([
      {
        collection: COLLECTION,
        key: userId,
        userId: userId
      }
    ]);

    if (!objects || objects.length === 0) {
      return null;
    }

    if (objects.length !== 1) {
      throw new Error("Invalid wallet storage response");
    }

    var object = objects[0];

    return {
      wallet: validateWallet(object.value, userId),
      version: object.version
    };
  }

  export function createWallet(
    nk: nkruntime.Nakama,
    userId: string
  ): CoinWallet {
    if (!userId) {
      throw new Error("User ID is required");
    }

    var wallet: CoinWallet = {
      userId: userId,
      personalCoins: 0,
      giftCoins: 0,
      totalGems: 0,
      schemaVersion: SCHEMA_VERSION
    };

    try {
      var acknowledgements = nk.storageWrite([
        {
          collection: COLLECTION,
          key: userId,
          userId: userId,
          value: wallet,
          version: "*",
          permissionRead: 0,
          permissionWrite: 0
        }
      ]);

      if (!acknowledgements || acknowledgements.length !== 1) {
        throw new Error("Wallet creation was not acknowledged");
      }

      return wallet;
    } catch (error) {
      var existing = readStoredWallet(nk, userId);

      if (existing !== null) {
        return existing.wallet;
      }

      throw new Error("Wallet creation failed");
    }
  }

  export function getWallet(
    nk: nkruntime.Nakama,
    userId: string
  ): CoinWallet {
    if (!userId) {
      throw new Error("User ID is required");
    }

    var stored = readStoredWallet(nk, userId);

    if (stored !== null) {
      return stored.wallet;
    }

    return createWallet(nk, userId);
  }
}
