function rpcFinancialEngineProbe(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  return JSON.stringify({ ok: true, probe: true });
}

var financialTestEnabled = false;

function rpcFinancialEngineGuard(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.env || ctx.env["MAFIA_FINANCIAL_TEST_ENABLED"] !== "true") {
    throw new Error("Financial integration test is disabled");
  }

  return MafiaRoyale.FinanceTest.rpcFinancialEngineTest(ctx, logger, nk, payload);
}

function rpcGroupsPing(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  return JSON.stringify({
    ok: true,
    module: "mafia_royale_groups",
    userId: ctx.userId || null
  });
}

function rpcGroupsCreate(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var data: { name?: unknown };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  var name = typeof data.name === "string" ? data.name.trim() : "";

  if (name.length < 3 || name.length > 30) {
    throw new Error("Group name must be between 3 and 30 characters");
  }

  var group = nk.groupCreate(
    ctx.userId,
    name,
    ctx.userId,
    "fa",
    null,
    null,
    false,
    {},
    1000
  );

  try {
    MafiaRoyale.Groups.createGroupManagementData(
      nk,
      group.id,
      ctx.userId
    );
  } catch (error) {
    try {
      nk.groupDelete(group.id);
    } catch (cleanupError) {
      logger.error("Failed to clean up group after storage initialization failure");
    }

    throw new Error("Group management initialization failed");
  }

  return JSON.stringify({
    ok: true,
    groupId: group.id,
    name: group.name,
    leaderId: ctx.userId
  });
}


function rpcGroupsSetDeputy(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (ctx.userId == null || ctx.userId.length === 0) {
    throw new Error("Authentication required");
  }

  var data: { groupId?: unknown; deputyId?: unknown };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  if (typeof data.groupId !== "string" || data.groupId.length === 0) {
    throw new Error("Invalid group ID");
  }

  if (data.deputyId !== null &&
      (typeof data.deputyId !== "string" || data.deputyId.length === 0)) {
    throw new Error("Invalid deputy ID");
  }

  MafiaRoyale.Groups.setGroupDeputy(
    nk,
    data.groupId,
    ctx.userId,
    data.deputyId as string | null
  );

  return JSON.stringify({
    ok: true,
    groupId: data.groupId,
    deputyId: data.deputyId
  });
}

function rpcGroupsSetRoomCreator(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var data: {
    groupId?: unknown;
    targetId?: unknown;
    enabled?: unknown;
  };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  if (typeof data.groupId !== "string" || data.groupId.length === 0 ||
      typeof data.targetId !== "string" || data.targetId.length === 0 ||
      typeof data.enabled !== "boolean") {
    throw new Error("Invalid room creator request");
  }

  MafiaRoyale.Groups.setGroupRoomCreator(
    nk,
    data.groupId,
    ctx.userId,
    data.targetId,
    data.enabled
  );

  return JSON.stringify({
    ok: true,
    groupId: data.groupId,
    targetId: data.targetId,
    enabled: data.enabled
  });
}

function rpcGroupsLeave(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var data: { groupId?: unknown };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  if (typeof data.groupId !== "string" || data.groupId.length === 0) {
    throw new Error("Invalid group ID");
  }

  var result = MafiaRoyale.Groups.leaveGroup(
    nk,
    data.groupId,
    ctx.userId
  );

  return JSON.stringify({
    ok: true,
    groupId: result.groupId,
    removedDeputy: result.removedDeputy,
    removedRoomCreator: result.removedRoomCreator
  });
}


function rpcRoomsCreate(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var data: { groupId?: unknown; roomName?: unknown; capacity?: unknown };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  if (typeof data.groupId !== "string" || data.groupId.length === 0) {
    throw new Error("Invalid group ID");
  }

  if (
    typeof data.roomName !== "string" ||
    data.roomName.trim().length === 0 ||
    data.roomName.trim().length > 40
  ) {
    throw new Error("Invalid room name");
  }

  if (
    typeof data.capacity !== "number" ||
    Math.floor(data.capacity) !== data.capacity ||
    data.capacity < 6 ||
    data.capacity > MafiaRoyale.Rooms.Limits.MAX_PLAYERS
  ) {
    throw new Error("Invalid room capacity");
  }

  var roomName = data.roomName.trim();
  var capacity = data.capacity;

  var stored = MafiaRoyale.Groups.loadGroupManagementData(
    nk,
    data.groupId
  );

  if (stored === null) {
    throw new Error("Group management data not found");
  }

  if (!MafiaRoyale.Groups.isGroupMember(nk, data.groupId, ctx.userId)) {
    throw new Error("Only group members can create rooms");
  }

  var isLeaderOrDeputy =
    ctx.userId === stored.data.leaderId ||
    ctx.userId === stored.data.deputyId;

  var hasRoomCreatorPermission =
    stored.data.roomCreatorIds.indexOf(ctx.userId) !== -1;

  if (!isLeaderOrDeputy && !hasRoomCreatorPermission) {
    throw new Error("Room creation permission required");
  }

  var roomId = nk.uuidv4();

  var matchId = nk.matchCreate("mafia_royale_room", {
    roomId: roomId,
    roomName: roomName,
    capacity: capacity,
    groupId: data.groupId,
    roomOwnerId: ctx.userId
  });

  MafiaRoyale.Rooms.addRoomToRegistry(nk, roomId, Date.now());

  return JSON.stringify({
    ok: true,
    roomId: roomId,
    roomName: roomName,
    capacity: capacity,
    groupId: data.groupId,
    roomOwnerId: ctx.userId,
    matchId: matchId
  });
}

function rpcRoomsListPublic(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var storedRegistry = MafiaRoyale.Rooms.loadActiveRoomRegistry(nk);
  var publicRooms: any[] = [];

  if (storedRegistry !== null) {
    var roomIds = storedRegistry.registry.roomIds;

    for (var i = 0; i < roomIds.length; i++) {
      try {
        var storedRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, roomIds[i]);

        if (!storedRoom) {
          try {
            var liveMatches = nk.matchList(
              10,
              true,
              JSON.stringify({ roomId: roomIds[i] })
            );

            if (liveMatches && liveMatches.length === 0) {
              MafiaRoyale.Rooms.removeRoomFromRegistry(
                nk,
                roomIds[i],
                Date.now()
              );
              logger.info(
                "Removed stale room registry entry: " + roomIds[i]
              );
            }
          } catch (cleanupError) {
            logger.error(
              "Stale room registry check failed for " +
              roomIds[i] + ": " + cleanupError
            );
          }

          continue;
        }

        var state = storedRoom.snapshot.state;

        if (
          state.deleteRequested ||
          state.gameStatus !== MafiaRoyale.Rooms.GameStatuses.WAITING ||
          state.lockMode === MafiaRoyale.Rooms.RoomLockModes.CLOSED
        ) {
          continue;
        }

        if (
          state.lockMode !== MafiaRoyale.Rooms.RoomLockModes.OPEN &&
          state.lockMode !== MafiaRoyale.Rooms.RoomLockModes.PASSWORD
        ) {
          continue;
        }

        publicRooms.push({
          roomId: state.roomId,
          roomName: state.roomName,
          capacity: state.capacity,
          playerCount: state.players.length,
          lockMode: state.lockMode,
          gameStatus: state.gameStatus
        });
      } catch (error) {
        logger.error("Failed to load public room snapshot: " + roomIds[i]);
      }
    }
  }

  return JSON.stringify({
    ok: true,
    rooms: publicRooms
  });
}


function rpcRoomsListScenarios(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  return JSON.stringify({
    ok: true,
    scenarios: MafiaRoyale.Rooms.listAvailableScenarios()
  });
}

function rpcRoomsSetScenario(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var data: {
    roomId?: unknown;
    scenarioId?: unknown;
  };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  if (
    typeof data.roomId !== "string" ||
    data.roomId.length === 0 ||
    typeof data.scenarioId !== "string" ||
    data.scenarioId.length === 0
  ) {
    throw new Error("Invalid scenario selection request");
  }

  if (!MafiaRoyale.Rooms.getScenarioById(data.scenarioId)) {
    throw new Error("Scenario not found");
  }

  var registry = MafiaRoyale.Rooms.loadActiveRoomRegistry(nk);
  if (!registry || registry.registry.roomIds.indexOf(data.roomId) === -1) {
    throw new Error("Room is not active");
  }

  var storedRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, data.roomId);
  if (!storedRoom) {
    throw new Error("Room snapshot not found");
  }

  var room = storedRoom.snapshot;

  if (room.state.gameStatus !== MafiaRoyale.Rooms.GameStatuses.WAITING) {
    throw new Error("Scenario can only be changed before game start");
  }

  var group = MafiaRoyale.Groups.loadGroupManagementData(
    nk,
    room.state.groupId
  );

  if (!MafiaRoyale.Rooms.canManageRoomWithGroupMembership(
    nk,
    ctx.userId,
    room.state,
    group ? group.data.leaderId : null,
    group ? group.data.deputyId : null
  )) {
    throw new Error("Room management permission required");
  }

  return nk.matchSignal(
    room.matchId,
    JSON.stringify({
      action: "set_scenario",
      actorId: ctx.userId,
      roomId: room.roomId,
      groupId: room.state.groupId,
      scenarioId: data.scenarioId
    })
  );
}

function rpcRoomsGodAction(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var data: {
    action?: unknown;
    roomId?: unknown;
    targetId?: unknown;
    slot?: unknown;
  };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  if (
    typeof data.roomId !== "string" ||
    data.roomId.length === 0 ||
    (data.action !== "assign" &&
     data.action !== "remove" &&
     data.action !== "promote")
  ) {
    throw new Error("Invalid god action request");
  }

  if (
    (data.action === "assign" &&
     (typeof data.targetId !== "string" ||
      data.targetId.length === 0 ||
      (data.slot !== MafiaRoyale.Rooms.GodSlots.GOD_ONE &&
       data.slot !== MafiaRoyale.Rooms.GodSlots.GOD_TWO))) ||
    (data.action === "remove" &&
     data.slot !== MafiaRoyale.Rooms.GodSlots.GOD_ONE &&
     data.slot !== MafiaRoyale.Rooms.GodSlots.GOD_TWO)
  ) {
    throw new Error("Invalid god action parameters");
  }

  var registry = MafiaRoyale.Rooms.loadActiveRoomRegistry(nk);
  if (!registry || registry.registry.roomIds.indexOf(data.roomId) === -1) {
    throw new Error("Room is not active");
  }

  var storedRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, data.roomId);
  if (!storedRoom) {
    throw new Error("Room snapshot not found");
  }

  var room = storedRoom.snapshot;
  var role = "";

  var group = MafiaRoyale.Groups.loadGroupManagementData(
    nk,
    room.state.groupId
  );

  if (
    !group ||
    !MafiaRoyale.Groups.isGroupMember(
      nk,
      room.state.groupId,
      ctx.userId
    )
  ) {
    throw new Error("Room management permission required");
  }

  if (ctx.userId === room.roomOwnerId) {
    role = "owner";
  } else if (ctx.userId === group.data.leaderId) {
    role = "leader";
  } else if (ctx.userId === group.data.deputyId) {
    role = "deputy";
  } else if (group.data.roomCreatorIds.indexOf(ctx.userId) !== -1) {
    role = "room_creator";
  } else {
    throw new Error("Room management permission required");
  }

  if (
    (data.action === "assign" &&
     !MafiaRoyale.Rooms.canChangeGodAssignments(role, false)) ||
    (data.action === "remove" &&
     !MafiaRoyale.Rooms.canKickGod(role, false)) ||
    (data.action === "promote" &&
     !MafiaRoyale.Rooms.canPromoteGodTwo(role, false))
  ) {
    throw new Error("God management permission denied");
  }

  return nk.matchSignal(
    room.matchId,
    JSON.stringify({
      action: data.action,
      actorId: ctx.userId,
      roomId: room.roomId,
      groupId: room.state.groupId,
      targetId: data.targetId,
      slot: data.slot
    })
  );
}

function rpcRoomsPlayerAction(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var data: {
    action?: unknown;
    roomId?: unknown;
    targetId?: unknown;
    seatNumber?: unknown;
    enabled?: unknown;
  };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid player action request");
  }

  var actionNeedsTarget = data.action !== "set_new_joins_blocked";

  if (
    typeof data.roomId !== "string" ||
    data.roomId.length === 0 ||
    (data.action !== "kick" &&
     data.action !== "ban" &&
     data.action !== "unban" &&
     data.action !== "move_seat" &&
     data.action !== "set_new_joins_blocked" &&
     data.action !== "allow_kicked_rejoin") ||
    (actionNeedsTarget &&
     (typeof data.targetId !== "string" || data.targetId.length === 0)) ||
    (data.action === "set_new_joins_blocked" &&
     typeof data.enabled !== "boolean") ||
    (data.action === "move_seat" &&
     (typeof data.seatNumber !== "number" ||
      Math.floor(data.seatNumber) !== data.seatNumber ||
      data.seatNumber < 1 ||
      data.seatNumber > 16))
  ) {
    throw new Error("Invalid player action parameters");
  }

  var registry = MafiaRoyale.Rooms.loadActiveRoomRegistry(nk);
  if (!registry || registry.registry.roomIds.indexOf(data.roomId) === -1) {
    throw new Error("Room is not active");
  }

  var storedRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, data.roomId);
  if (!storedRoom) {
    throw new Error("Room snapshot not found");
  }

  return nk.matchSignal(
    storedRoom.snapshot.matchId,
    JSON.stringify({
      action: data.action,
      actorId: ctx.userId,
      roomId: storedRoom.snapshot.roomId,
      groupId: storedRoom.snapshot.state.groupId,
      targetId: data.targetId,
      seatNumber: data.seatNumber,
      enabled: data.enabled
    })
  );
}

function rpcRoomsSetLock(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var data: {
    roomId?: unknown;
    mode?: unknown;
    password?: unknown;
  };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  if (
    typeof data.roomId !== "string" ||
    data.roomId.length === 0 ||
    (data.mode !== MafiaRoyale.Rooms.RoomLockModes.OPEN &&
     data.mode !== MafiaRoyale.Rooms.RoomLockModes.CLOSED &&
     data.mode !== MafiaRoyale.Rooms.RoomLockModes.PASSWORD)
  ) {
    throw new Error("Invalid room lock request");
  }

  var passwordHash: string | null = null;
  var passwordSalt: string | null = null;

  if (data.mode === MafiaRoyale.Rooms.RoomLockModes.PASSWORD) {
    if (
      typeof data.password !== "string" ||
      data.password.length < 6 ||
      data.password.length > 64
    ) {
      throw new Error("Password must be between 6 and 64 characters");
    }

    var credentials = MafiaRoyale.Rooms.createRoomPasswordCredentials(
      nk,
      ctx.env,
      data.password
    );

    passwordHash = credentials.passwordHash;
    passwordSalt = credentials.passwordSalt;
  }

  var registry = MafiaRoyale.Rooms.loadActiveRoomRegistry(nk);
  if (!registry || registry.registry.roomIds.indexOf(data.roomId) === -1) {
    throw new Error("Room is not active");
  }

  var storedRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, data.roomId);
  if (!storedRoom) {
    throw new Error("Room snapshot not found");
  }

  var room = storedRoom.snapshot;

  var group = MafiaRoyale.Groups.loadGroupManagementData(
    nk,
    room.state.groupId
  );

  if (!MafiaRoyale.Rooms.canManageRoomSettings(
    nk,
    ctx.userId,
    room.state,
    group ? group.data.leaderId : null,
    group ? group.data.deputyId : null
  )) {
    throw new Error("Room management permission required");
  }

  return nk.matchSignal(
    room.matchId,
    JSON.stringify({
      action: "set_lock",
      actorId: ctx.userId,
      roomId: room.roomId,
      groupId: room.state.groupId,
      lockMode: data.mode,
      passwordHash: passwordHash,
      passwordSalt: passwordSalt
    })
  );
}



function rpcRoomsSetLighting(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var data: {
    roomId?: unknown;
    mode?: unknown;
  };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  if (
    typeof data.roomId !== "string" ||
    data.roomId.length === 0 ||
    typeof data.mode !== "string" ||
    !MafiaRoyale.Rooms.isValidRoomLightingMode(data.mode)
  ) {
    throw new Error("Invalid room lighting request");
  }

  var registry = MafiaRoyale.Rooms.loadActiveRoomRegistry(nk);
  if (!registry || registry.registry.roomIds.indexOf(data.roomId) === -1) {
    throw new Error("Room is not active");
  }

  var storedRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, data.roomId);
  if (!storedRoom) {
    throw new Error("Room snapshot not found");
  }

  var room = storedRoom.snapshot;
  var group = MafiaRoyale.Groups.loadGroupManagementData(
    nk,
    room.state.groupId
  );

  if (!MafiaRoyale.Rooms.canManageRoomSettings(
    nk,
    ctx.userId,
    room.state,
    group ? group.data.leaderId : null,
    group ? group.data.deputyId : null
  )) {
    throw new Error("Room management permission required");
  }

  return nk.matchSignal(
    room.matchId,
    JSON.stringify({
      action: "set_lighting",
      actorId: ctx.userId,
      roomId: room.roomId,
      groupId: room.state.groupId,
      roomLighting: data.mode
    })
  );
}

function rpcRoomsSetTimeSetting(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var data: {
    roomId?: unknown;
    setting?: unknown;
    value?: unknown;
  };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  if (
    typeof data.roomId !== "string" ||
    data.roomId.length === 0 ||
    typeof data.setting !== "string" ||
    typeof data.value !== "number" ||
    !MafiaRoyale.Rooms.isValidRoomTimeSetting(data.setting, data.value)
  ) {
    throw new Error("Invalid room time setting request");
  }

  var registry = MafiaRoyale.Rooms.loadActiveRoomRegistry(nk);
  if (!registry || registry.registry.roomIds.indexOf(data.roomId) === -1) {
    throw new Error("Room is not active");
  }

  var storedRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, data.roomId);
  if (!storedRoom) {
    throw new Error("Room snapshot not found");
  }

  var room = storedRoom.snapshot;
  var group = MafiaRoyale.Groups.loadGroupManagementData(
    nk,
    room.state.groupId
  );

  if (!MafiaRoyale.Rooms.canManageRoomWithGroupMembership(
    nk,
    ctx.userId,
    room.state,
    group ? group.data.leaderId : null,
    group ? group.data.deputyId : null
  )) {
    throw new Error("Room management permission required");
  }

  return nk.matchSignal(
    room.matchId,
    JSON.stringify({
      action: "set_time_setting",
      actorId: ctx.userId,
      roomId: room.roomId,
      groupId: room.state.groupId,
      setting: data.setting,
      value: data.value
    })
  );
}

function rpcRoomsGetState(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (ctx.userId === undefined || ctx.userId === null || ctx.userId.length === 0) {
    throw new Error("Authentication required");
  }

  var data: { roomId?: unknown };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  if (typeof data.roomId !== "string" || data.roomId.length === 0) {
    throw new Error("Invalid room ID");
  }

  var registry = MafiaRoyale.Rooms.loadActiveRoomRegistry(nk);
  if (registry === null || registry.registry.roomIds.indexOf(data.roomId) === -1) {
    throw new Error("Room is not active");
  }

  var storedRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, data.roomId);
  if (storedRoom === null) {
    throw new Error("Room snapshot not found");
  }

  return nk.matchSignal(
    storedRoom.snapshot.matchId,
    JSON.stringify({
      action: "get_room_state",
      actorId: ctx.userId,
      roomId: storedRoom.snapshot.roomId,
      groupId: storedRoom.snapshot.state.groupId
    })
  );
}

function rpcRoomsAuthorizeJoin(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var data: {
    roomId?: unknown;
    password?: unknown;
  };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  if (
    typeof data.roomId !== "string" ||
    data.roomId.length === 0 ||
    typeof data.password !== "string" ||
    data.password.length < 6 ||
    data.password.length > 64
  ) {
    throw new Error("Invalid room password request");
  }

  var registry = MafiaRoyale.Rooms.loadActiveRoomRegistry(nk);
  if (!registry || registry.registry.roomIds.indexOf(data.roomId) === -1) {
    throw new Error("Room is not active");
  }

  var storedRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, data.roomId);
  if (!storedRoom) {
    throw new Error("Room snapshot not found");
  }

  var room = storedRoom.snapshot;

  if (
    room.state.deleteRequested ||
    room.state.gameStatus !== MafiaRoyale.Rooms.GameStatuses.WAITING
  ) {
    throw new Error("Room is not accepting new joins");
  }

  if (
    room.state.lockMode !== MafiaRoyale.Rooms.RoomLockModes.PASSWORD ||
    !room.state.passwordSalt ||
    !room.state.passwordHash ||
    !MafiaRoyale.Rooms.verifyRoomPassword(
      nk,
      ctx.env,
      data.password,
      room.state.passwordSalt,
      room.state.passwordHash
    )
  ) {
    throw new Error("Incorrect room password");
  }

  return nk.matchSignal(
    room.matchId,
    JSON.stringify({
      action: "authorize_join",
      actorId: ctx.userId,
      roomId: room.roomId,
      groupId: room.state.groupId,
      expiresAt: Date.now() + 30000
    })
  );
}


function rpcRoomsDelete(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  var data: { roomId?: unknown };

  try {
    data = JSON.parse(payload || "{}");
  } catch (error) {
    throw new Error("Invalid request data");
  }

  if (typeof data.roomId !== "string" || data.roomId.length === 0) {
    throw new Error("Invalid room ID");
  }

  var registry = MafiaRoyale.Rooms.loadActiveRoomRegistry(nk);
  if (!registry || registry.registry.roomIds.indexOf(data.roomId) === -1) {
    throw new Error("Room is not active");
  }

  var storedRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, data.roomId);
  if (!storedRoom) {
    throw new Error("Room snapshot not found");
  }

  var room = storedRoom.snapshot;

  var group = MafiaRoyale.Groups.loadGroupManagementData(
    nk,
    room.state.groupId
  );

  if (
    !group ||
    !MafiaRoyale.Groups.isGroupMember(
      nk,
      room.state.groupId,
      ctx.userId
    ) ||
    (ctx.userId !== room.roomOwnerId &&
     ctx.userId !== group.data.leaderId &&
     ctx.userId !== group.data.deputyId &&
     group.data.roomCreatorIds.indexOf(ctx.userId) === -1)
  ) {
    throw new Error("Room deletion permission required");
  }

  return nk.matchSignal(
    room.matchId,
    JSON.stringify({
      action: "delete_room",
      actorId: ctx.userId,
      roomId: room.roomId,
      groupId: room.state.groupId
    })
  );
}


function mafiaRoomMatchInit(ctx: any, logger: any, nk: any, params: any): any {
  return MafiaRoyale.Rooms.RoomMatchHandler.matchInit(ctx, logger, nk, params);
}

function mafiaRoomMatchJoinAttempt(ctx: any, logger: any, nk: any, dispatcher: any, tick: any, state: any, presence: any, metadata: any): any {
  return MafiaRoyale.Rooms.RoomMatchHandler.matchJoinAttempt(ctx, logger, nk, dispatcher, tick, state, presence, metadata);
}

function mafiaRoomMatchJoin(ctx: any, logger: any, nk: any, dispatcher: any, tick: any, state: any, presences: any): any {
  return MafiaRoyale.Rooms.RoomMatchHandler.matchJoin(ctx, logger, nk, dispatcher, tick, state, presences);
}

function mafiaRoomMatchLeave(ctx: any, logger: any, nk: any, dispatcher: any, tick: any, state: any, presences: any): any {
  return MafiaRoyale.Rooms.RoomMatchHandler.matchLeave(ctx, logger, nk, dispatcher, tick, state, presences);
}

function mafiaRoomMatchLoop(ctx: any, logger: any, nk: any, dispatcher: any, tick: any, state: any, messages: any): any {
  return MafiaRoyale.Rooms.RoomMatchHandler.matchLoop(ctx, logger, nk, dispatcher, tick, state, messages);
}

function mafiaRoomMatchTerminate(ctx: any, logger: any, nk: any, dispatcher: any, tick: any, state: any, graceSeconds: any): any {
  return MafiaRoyale.Rooms.RoomMatchHandler.matchTerminate(ctx, logger, nk, dispatcher, tick, state, graceSeconds);
}

function mafiaRoomMatchSignal(ctx: any, logger: any, nk: any, dispatcher: any, tick: any, state: any, data: any): any {
  return MafiaRoyale.Rooms.RoomMatchHandler.matchSignal(ctx, logger, nk, dispatcher, tick, state, data);
}

function rpcWalletGet(
    ctx: nkruntime.Context,
    logger: nkruntime.Logger,
    nk: nkruntime.Nakama,
    payload: string
): string {
    if (!ctx.userId) {
        throw new Error("Authentication required.");
    }

    var wallet = MafiaRoyale.Wallet.getWallet(nk, ctx.userId);

    return JSON.stringify({
        ok: true,
        totalCoins: wallet.personalCoins + wallet.giftCoins,
        totalGems: wallet.totalGems
    });
}

function rpcRoomsFindMyActiveGame(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  if (!ctx.userId) {
    throw new Error("Authentication required");
  }

  function isEligibleStatus(status: string): boolean {
    return (
      status === MafiaRoyale.Rooms.GameStatuses.WAITING ||
      status === MafiaRoyale.Rooms.GameStatuses.IN_PROGRESS
    );
  }

  function isRoomParticipant(state: any, userId: string): boolean {
    if (Array.isArray(state.players)) {
      for (var i = 0; i < state.players.length; i++) {
        if (state.players[i].userId === userId) {
          return true;
        }
      }
    }

    return (
      (state.godOnePlayer !== null &&
       state.godOnePlayer !== undefined &&
       state.godOnePlayer.userId === userId) ||
      (state.godTwoPlayer !== null &&
       state.godTwoPlayer !== undefined &&
       state.godTwoPlayer.userId === userId)
    );
  }

  var registry = MafiaRoyale.Rooms.loadActiveRoomRegistry(nk);

  if (!registry) {
    return JSON.stringify({ ok: true, hasActiveGame: false });
  }

  var recoveryPending = false;

  for (var i = 0; i < registry.registry.roomIds.length; i++) {
    var roomId = registry.registry.roomIds[i];

    try {
      var storedRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, roomId);

      if (!storedRoom) {
        try {
          var liveMatches = nk.matchList(
            10,
            true,
            JSON.stringify({ roomId: roomId })
          );

          if (liveMatches && liveMatches.length === 0) {
            MafiaRoyale.Rooms.removeRoomFromRegistry(
              nk,
              roomId,
              Date.now()
            );
            logger.info(
              "Removed stale room registry entry: " + roomId
            );
          }
        } catch (cleanupError) {
          logger.error(
            "Stale room registry check failed for " +
            roomId + ": " + cleanupError
          );
        }

        continue;
      }

      var state = storedRoom.snapshot.state;

      if (
        !isEligibleStatus(state.gameStatus) ||
        (
          state.deleteRequested !== true &&
          !isRoomParticipant(state, ctx.userId)
        )
      ) {
        continue;
      }

      var matchId = storedRoom.snapshot.matchId;
      var activeMatch = nk.matchGet(matchId);

      if (!activeMatch) {
        if (
          state.recovery.status !==
          MafiaRoyale.Rooms.RecoveryStatuses.SERVER_OUTAGE
        ) {
          continue;
        }

        var lock = MafiaRoyale.Rooms.acquireRoomRecoveryLock(
          nk,
          roomId,
          Date.now()
        );

        if (!lock) {
          var waitingMatches = nk.matchList(
            10,
            true,
            JSON.stringify({ roomId: roomId })
          );

          if (waitingMatches && waitingMatches.length > 0) {
            matchId = waitingMatches[0].matchId;
          } else {
            recoveryPending = true;
            continue;
          }
        } else {
          var lockTransferred = false;

          try {
            var freshRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, roomId);

            if (!freshRoom) {
              throw new Error("Room snapshot disappeared during recovery");
            }

            state = freshRoom.snapshot.state;

            if (
              !isEligibleStatus(state.gameStatus) ||
              state.recovery.status !==
                MafiaRoyale.Rooms.RecoveryStatuses.SERVER_OUTAGE ||
              (
                state.deleteRequested !== true &&
                !isRoomParticipant(state, ctx.userId)
              )
            ) {
              throw new Error("Room is no longer eligible for recovery");
            }

            var existingMatches = nk.matchList(
              10,
              true,
              JSON.stringify({ roomId: roomId })
            );

            if (existingMatches && existingMatches.length > 0) {
              matchId = existingMatches[0].matchId;

              MafiaRoyale.Rooms.releaseRoomRecoveryLock(nk, lock);
              lockTransferred = true;
            } else {
              matchId = nk.matchCreate("mafia_royale_room", {
                roomId: roomId,
                restore: true,
                recoveryLockToken: lock.token,
                recoveryLockVersion: lock.version
              });

              if (typeof matchId !== "string" || matchId.length === 0) {
                throw new Error("Recovery Match creation returned no Match ID");
              }

              lockTransferred = true;

              logger.info(
                "Recovery Match created for room " + roomId +
                ": " + matchId
              );
            }
          } catch (recoveryError) {
            if (!lockTransferred) {
              try {
                MafiaRoyale.Rooms.releaseRoomRecoveryLock(nk, lock);
              } catch (releaseError) {
                logger.error(
                  "Room recovery lock release failed for " +
                  roomId + ": " + releaseError
                );
              }
            }

            throw recoveryError;
          }
        }
      }

      if (typeof matchId !== "string" || matchId.length === 0) {
        recoveryPending = true;
        continue;
      }

      if (state.deleteRequested === true) {
        continue;
      }

      var response = nk.matchSignal(
        matchId,
        JSON.stringify({
          action: "get_player_status",
          actorId: ctx.userId,
          roomId: roomId,
          groupId: state.groupId
        })
      );

      var result = JSON.parse(response || "{}");

      if (result.ok === true && result.found === true) {
        return JSON.stringify({
          ok: true,
          hasActiveGame: true,
          roomId: result.roomId,
          matchId: matchId,
          groupId: result.groupId,
          gameStatus: result.gameStatus,
          isAlive: result.isAlive,
          deathReason: result.deathReason,
          seatNumber: result.seatNumber,
          isGod: result.isGod
        });
      }
    } catch (error) {
      logger.error(
        "Find or recover active game failed for room " +
        roomId + ": " + error
      );
      recoveryPending = true;
    }
  }

  return JSON.stringify({
    ok: true,
    hasActiveGame: false,
    recoveryPending: recoveryPending
  });
}

function InitModule(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  initializer: nkruntime.Initializer
): void {
  initializer.registerRpc("groups_ping", rpcGroupsPing);
  initializer.registerRpc("groups_create", rpcGroupsCreate);
  initializer.registerRpc("groups_set_deputy", rpcGroupsSetDeputy);
  initializer.registerRpc("groups_set_room_creator", rpcGroupsSetRoomCreator);
  initializer.registerRpc("groups_leave", rpcGroupsLeave);
  initializer.registerRpc("rooms_create", rpcRoomsCreate);
  initializer.registerRpc("rooms_list_public", rpcRoomsListPublic);
  initializer.registerRpc("rooms_list_scenarios", rpcRoomsListScenarios);
  initializer.registerRpc("rooms_set_scenario", rpcRoomsSetScenario);
  initializer.registerRpc("rooms_god_action", rpcRoomsGodAction);
  initializer.registerRpc("rooms_set_lock", rpcRoomsSetLock);
  initializer.registerRpc("rooms_set_lighting", rpcRoomsSetLighting);
  initializer.registerRpc("rooms_set_time_setting", rpcRoomsSetTimeSetting);
  initializer.registerRpc("rooms_get_state", rpcRoomsGetState);
  initializer.registerRpc("rooms_player_action", rpcRoomsPlayerAction);
  initializer.registerRpc("rooms_authorize_join", rpcRoomsAuthorizeJoin);
  initializer.registerRpc("rooms_delete", rpcRoomsDelete);
  initializer.registerRpc("rooms_find_my_active_game", rpcRoomsFindMyActiveGame);
    initializer.registerRpc("wallet_get", rpcWalletGet);

  logger.info("PROBE: Financial RPC registration temporarily disabled; safe conditional probe only");


  var runtimeEnv = initializer.getConfig().runtime.env;
  financialTestEnabled = false;

  if (Array.isArray(runtimeEnv)) {
    for (var envIndex = 0; envIndex < runtimeEnv.length; envIndex++) {
      var envEntry = runtimeEnv[envIndex];
      if (typeof envEntry !== "string") continue;
      var envSeparator = envEntry.indexOf("=");
      if (envSeparator > 0 && envEntry.substring(0, envSeparator) === "MAFIA_FINANCIAL_TEST_ENABLED" && envEntry.substring(envSeparator + 1).trim() === "true") {
        financialTestEnabled = true;
        break;
      }
    }
  }

  if (financialTestEnabled) {
    logger.info("PROBE: Financial flag enabled; condition completed");
  } else {
    logger.info("PROBE: Financial flag disabled; condition completed");
  }

  initializer.registerRpc("financial_engine_test", rpcFinancialEngineGuard);
  logger.info("Financial integration test RPC registered; enabled=" + financialTestEnabled);


  initializer.registerMatch("mafia_royale_room", {
    matchInit: mafiaRoomMatchInit,
    matchJoinAttempt: mafiaRoomMatchJoinAttempt,
    matchJoin: mafiaRoomMatchJoin,
    matchLeave: mafiaRoomMatchLeave,
    matchLoop: mafiaRoomMatchLoop,
    matchTerminate: mafiaRoomMatchTerminate,
    matchSignal: mafiaRoomMatchSignal
  });


  MafiaRoyale.Admin.configureGlobalCreator(initializer.getConfig().runtime.env);

  logger.info("Mafia Royale groups module loaded");
}
