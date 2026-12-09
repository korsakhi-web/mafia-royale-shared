"use strict";
function rpcFinancialEngineProbe(ctx, logger, nk, payload) {
    return JSON.stringify({ ok: true, probe: true });
}
var financialTestEnabled = false;
function rpcFinancialEngineGuard(ctx, logger, nk, payload) {
    if (!ctx.env || ctx.env["MAFIA_FINANCIAL_TEST_ENABLED"] !== "true") {
        throw new Error("Financial integration test is disabled");
    }
    return MafiaRoyale.FinanceTest.rpcFinancialEngineTest(ctx, logger, nk, payload);
}
function rpcGroupsPing(ctx, logger, nk, payload) {
    return JSON.stringify({
        ok: true,
        module: "mafia_royale_groups",
        userId: ctx.userId || null
    });
}
function rpcGroupsCreate(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
        throw new Error("Invalid request data");
    }
    var name = typeof data.name === "string" ? data.name.trim() : "";
    if (name.length < 3 || name.length > 30) {
        throw new Error("Group name must be between 3 and 30 characters");
    }
    var group = nk.groupCreate(ctx.userId, name, ctx.userId, "fa", null, null, false, {}, 1000);
    try {
        MafiaRoyale.Groups.createGroupManagementData(nk, group.id, ctx.userId);
    }
    catch (error) {
        try {
            nk.groupDelete(group.id);
        }
        catch (cleanupError) {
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
function rpcGroupsSetDeputy(ctx, logger, nk, payload) {
    if (ctx.userId == null || ctx.userId.length === 0) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
        throw new Error("Invalid request data");
    }
    if (typeof data.groupId !== "string" || data.groupId.length === 0) {
        throw new Error("Invalid group ID");
    }
    if (data.deputyId !== null &&
        (typeof data.deputyId !== "string" || data.deputyId.length === 0)) {
        throw new Error("Invalid deputy ID");
    }
    MafiaRoyale.Groups.setGroupDeputy(nk, data.groupId, ctx.userId, data.deputyId);
    return JSON.stringify({
        ok: true,
        groupId: data.groupId,
        deputyId: data.deputyId
    });
}
function rpcGroupsSetRoomCreator(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
        throw new Error("Invalid request data");
    }
    if (typeof data.groupId !== "string" || data.groupId.length === 0 ||
        typeof data.targetId !== "string" || data.targetId.length === 0 ||
        typeof data.enabled !== "boolean") {
        throw new Error("Invalid room creator request");
    }
    MafiaRoyale.Groups.setGroupRoomCreator(nk, data.groupId, ctx.userId, data.targetId, data.enabled);
    return JSON.stringify({
        ok: true,
        groupId: data.groupId,
        targetId: data.targetId,
        enabled: data.enabled
    });
}
function rpcGroupsLeave(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
        throw new Error("Invalid request data");
    }
    if (typeof data.groupId !== "string" || data.groupId.length === 0) {
        throw new Error("Invalid group ID");
    }
    var result = MafiaRoyale.Groups.leaveGroup(nk, data.groupId, ctx.userId);
    return JSON.stringify({
        ok: true,
        groupId: result.groupId,
        removedDeputy: result.removedDeputy,
        removedRoomCreator: result.removedRoomCreator
    });
}
function rpcRoomsCreate(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
        throw new Error("Invalid request data");
    }
    if (typeof data.groupId !== "string" || data.groupId.length === 0) {
        throw new Error("Invalid group ID");
    }
    if (typeof data.roomName !== "string" ||
        data.roomName.trim().length === 0 ||
        data.roomName.trim().length > 40) {
        throw new Error("Invalid room name");
    }
    if (typeof data.capacity !== "number" ||
        Math.floor(data.capacity) !== data.capacity ||
        data.capacity < 6 ||
        data.capacity > MafiaRoyale.Rooms.Limits.MAX_PLAYERS) {
        throw new Error("Invalid room capacity");
    }
    var roomName = data.roomName.trim();
    var capacity = data.capacity;
    var stored = MafiaRoyale.Groups.loadGroupManagementData(nk, data.groupId);
    if (stored === null) {
        throw new Error("Group management data not found");
    }
    if (!MafiaRoyale.Groups.isGroupMember(nk, data.groupId, ctx.userId)) {
        throw new Error("Only group members can create rooms");
    }
    var isLeaderOrDeputy = ctx.userId === stored.data.leaderId ||
        ctx.userId === stored.data.deputyId;
    var hasRoomCreatorPermission = stored.data.roomCreatorIds.indexOf(ctx.userId) !== -1;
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
function rpcRoomsListPublic(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var storedRegistry = MafiaRoyale.Rooms.loadActiveRoomRegistry(nk);
    var publicRooms = [];
    if (storedRegistry !== null) {
        var roomIds = storedRegistry.registry.roomIds;
        for (var i = 0; i < roomIds.length; i++) {
            try {
                var storedRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, roomIds[i]);
                if (!storedRoom) {
                    try {
                        var liveMatches = nk.matchList(10, true, JSON.stringify({ roomId: roomIds[i] }));
                        if (liveMatches && liveMatches.length === 0) {
                            MafiaRoyale.Rooms.removeRoomFromRegistry(nk, roomIds[i], Date.now());
                            logger.info("Removed stale room registry entry: " + roomIds[i]);
                        }
                    }
                    catch (cleanupError) {
                        logger.error("Stale room registry check failed for " +
                            roomIds[i] + ": " + cleanupError);
                    }
                    continue;
                }
                var state = storedRoom.snapshot.state;
                if (state.deleteRequested ||
                    state.gameStatus !== MafiaRoyale.Rooms.GameStatuses.WAITING ||
                    state.lockMode === MafiaRoyale.Rooms.RoomLockModes.CLOSED) {
                    continue;
                }
                if (state.lockMode !== MafiaRoyale.Rooms.RoomLockModes.OPEN &&
                    state.lockMode !== MafiaRoyale.Rooms.RoomLockModes.PASSWORD) {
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
            }
            catch (error) {
                logger.error("Failed to load public room snapshot: " + roomIds[i]);
            }
        }
    }
    return JSON.stringify({
        ok: true,
        rooms: publicRooms
    });
}
function rpcRoomsListScenarios(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    return JSON.stringify({
        ok: true,
        scenarios: MafiaRoyale.Rooms.listAvailableScenarios()
    });
}
function rpcRoomsSetScenario(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
        throw new Error("Invalid request data");
    }
    if (typeof data.roomId !== "string" ||
        data.roomId.length === 0 ||
        typeof data.scenarioId !== "string" ||
        data.scenarioId.length === 0) {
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
    var group = MafiaRoyale.Groups.loadGroupManagementData(nk, room.state.groupId);
    if (!MafiaRoyale.Rooms.canManageRoomWithGroupMembership(nk, ctx.userId, room.state, group ? group.data.leaderId : null, group ? group.data.deputyId : null)) {
        throw new Error("Room management permission required");
    }
    return nk.matchSignal(room.matchId, JSON.stringify({
        action: "set_scenario",
        actorId: ctx.userId,
        roomId: room.roomId,
        groupId: room.state.groupId,
        scenarioId: data.scenarioId
    }));
}
function rpcRoomsGodAction(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
        throw new Error("Invalid request data");
    }
    if (typeof data.roomId !== "string" ||
        data.roomId.length === 0 ||
        (data.action !== "assign" &&
            data.action !== "remove" &&
            data.action !== "promote")) {
        throw new Error("Invalid god action request");
    }
    if ((data.action === "assign" &&
        (typeof data.targetId !== "string" ||
            data.targetId.length === 0 ||
            (data.slot !== MafiaRoyale.Rooms.GodSlots.GOD_ONE &&
                data.slot !== MafiaRoyale.Rooms.GodSlots.GOD_TWO))) ||
        (data.action === "remove" &&
            data.slot !== MafiaRoyale.Rooms.GodSlots.GOD_ONE &&
            data.slot !== MafiaRoyale.Rooms.GodSlots.GOD_TWO)) {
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
    var group = MafiaRoyale.Groups.loadGroupManagementData(nk, room.state.groupId);
    if (!group ||
        !MafiaRoyale.Groups.isGroupMember(nk, room.state.groupId, ctx.userId)) {
        throw new Error("Room management permission required");
    }
    if (ctx.userId === room.roomOwnerId) {
        role = "owner";
    }
    else if (ctx.userId === group.data.leaderId) {
        role = "leader";
    }
    else if (ctx.userId === group.data.deputyId) {
        role = "deputy";
    }
    else if (group.data.roomCreatorIds.indexOf(ctx.userId) !== -1) {
        role = "room_creator";
    }
    else {
        throw new Error("Room management permission required");
    }
    if ((data.action === "assign" &&
        !MafiaRoyale.Rooms.canChangeGodAssignments(role, false)) ||
        (data.action === "remove" &&
            !MafiaRoyale.Rooms.canKickGod(role, false)) ||
        (data.action === "promote" &&
            !MafiaRoyale.Rooms.canPromoteGodTwo(role, false))) {
        throw new Error("God management permission denied");
    }
    return nk.matchSignal(room.matchId, JSON.stringify({
        action: data.action,
        actorId: ctx.userId,
        roomId: room.roomId,
        groupId: room.state.groupId,
        targetId: data.targetId,
        slot: data.slot
    }));
}
function rpcRoomsPlayerAction(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
        throw new Error("Invalid player action request");
    }
    var actionNeedsTarget = data.action !== "set_new_joins_blocked";
    if (typeof data.roomId !== "string" ||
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
                data.seatNumber > 16))) {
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
    return nk.matchSignal(storedRoom.snapshot.matchId, JSON.stringify({
        action: data.action,
        actorId: ctx.userId,
        roomId: storedRoom.snapshot.roomId,
        groupId: storedRoom.snapshot.state.groupId,
        targetId: data.targetId,
        seatNumber: data.seatNumber,
        enabled: data.enabled
    }));
}
function rpcRoomsSetLock(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
        throw new Error("Invalid request data");
    }
    if (typeof data.roomId !== "string" ||
        data.roomId.length === 0 ||
        (data.mode !== MafiaRoyale.Rooms.RoomLockModes.OPEN &&
            data.mode !== MafiaRoyale.Rooms.RoomLockModes.CLOSED &&
            data.mode !== MafiaRoyale.Rooms.RoomLockModes.PASSWORD)) {
        throw new Error("Invalid room lock request");
    }
    var passwordHash = null;
    var passwordSalt = null;
    if (data.mode === MafiaRoyale.Rooms.RoomLockModes.PASSWORD) {
        if (typeof data.password !== "string" ||
            data.password.length < 6 ||
            data.password.length > 64) {
            throw new Error("Password must be between 6 and 64 characters");
        }
        var credentials = MafiaRoyale.Rooms.createRoomPasswordCredentials(nk, ctx.env, data.password);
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
    var group = MafiaRoyale.Groups.loadGroupManagementData(nk, room.state.groupId);
    if (!MafiaRoyale.Rooms.canManageRoomSettings(nk, ctx.userId, room.state, group ? group.data.leaderId : null, group ? group.data.deputyId : null)) {
        throw new Error("Room management permission required");
    }
    return nk.matchSignal(room.matchId, JSON.stringify({
        action: "set_lock",
        actorId: ctx.userId,
        roomId: room.roomId,
        groupId: room.state.groupId,
        lockMode: data.mode,
        passwordHash: passwordHash,
        passwordSalt: passwordSalt
    }));
}
function rpcRoomsSetLighting(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
        throw new Error("Invalid request data");
    }
    if (typeof data.roomId !== "string" ||
        data.roomId.length === 0 ||
        typeof data.mode !== "string" ||
        !MafiaRoyale.Rooms.isValidRoomLightingMode(data.mode)) {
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
    var group = MafiaRoyale.Groups.loadGroupManagementData(nk, room.state.groupId);
    if (!MafiaRoyale.Rooms.canManageRoomSettings(nk, ctx.userId, room.state, group ? group.data.leaderId : null, group ? group.data.deputyId : null)) {
        throw new Error("Room management permission required");
    }
    return nk.matchSignal(room.matchId, JSON.stringify({
        action: "set_lighting",
        actorId: ctx.userId,
        roomId: room.roomId,
        groupId: room.state.groupId,
        roomLighting: data.mode
    }));
}
function rpcRoomsSetTimeSetting(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
        throw new Error("Invalid request data");
    }
    if (typeof data.roomId !== "string" ||
        data.roomId.length === 0 ||
        typeof data.setting !== "string" ||
        typeof data.value !== "number" ||
        !MafiaRoyale.Rooms.isValidRoomTimeSetting(data.setting, data.value)) {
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
    var group = MafiaRoyale.Groups.loadGroupManagementData(nk, room.state.groupId);
    if (!MafiaRoyale.Rooms.canManageRoomWithGroupMembership(nk, ctx.userId, room.state, group ? group.data.leaderId : null, group ? group.data.deputyId : null)) {
        throw new Error("Room management permission required");
    }
    return nk.matchSignal(room.matchId, JSON.stringify({
        action: "set_time_setting",
        actorId: ctx.userId,
        roomId: room.roomId,
        groupId: room.state.groupId,
        setting: data.setting,
        value: data.value
    }));
}
function rpcRoomsGetState(ctx, logger, nk, payload) {
    if (ctx.userId === undefined || ctx.userId === null || ctx.userId.length === 0) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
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
    return nk.matchSignal(storedRoom.snapshot.matchId, JSON.stringify({
        action: "get_room_state",
        actorId: ctx.userId,
        roomId: storedRoom.snapshot.roomId,
        groupId: storedRoom.snapshot.state.groupId
    }));
}
function rpcRoomsAuthorizeJoin(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
        throw new Error("Invalid request data");
    }
    if (typeof data.roomId !== "string" ||
        data.roomId.length === 0 ||
        typeof data.password !== "string" ||
        data.password.length < 6 ||
        data.password.length > 64) {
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
    if (room.state.deleteRequested ||
        room.state.gameStatus !== MafiaRoyale.Rooms.GameStatuses.WAITING) {
        throw new Error("Room is not accepting new joins");
    }
    if (room.state.lockMode !== MafiaRoyale.Rooms.RoomLockModes.PASSWORD ||
        !room.state.passwordSalt ||
        !room.state.passwordHash ||
        !MafiaRoyale.Rooms.verifyRoomPassword(nk, ctx.env, data.password, room.state.passwordSalt, room.state.passwordHash)) {
        throw new Error("Incorrect room password");
    }
    return nk.matchSignal(room.matchId, JSON.stringify({
        action: "authorize_join",
        actorId: ctx.userId,
        roomId: room.roomId,
        groupId: room.state.groupId,
        expiresAt: Date.now() + 30000
    }));
}
function rpcRoomsDelete(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    var data;
    try {
        data = JSON.parse(payload || "{}");
    }
    catch (error) {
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
    var group = MafiaRoyale.Groups.loadGroupManagementData(nk, room.state.groupId);
    if (!group ||
        !MafiaRoyale.Groups.isGroupMember(nk, room.state.groupId, ctx.userId) ||
        (ctx.userId !== room.roomOwnerId &&
            ctx.userId !== group.data.leaderId &&
            ctx.userId !== group.data.deputyId &&
            group.data.roomCreatorIds.indexOf(ctx.userId) === -1)) {
        throw new Error("Room deletion permission required");
    }
    return nk.matchSignal(room.matchId, JSON.stringify({
        action: "delete_room",
        actorId: ctx.userId,
        roomId: room.roomId,
        groupId: room.state.groupId
    }));
}
function mafiaRoomMatchInit(ctx, logger, nk, params) {
    return MafiaRoyale.Rooms.RoomMatchHandler.matchInit(ctx, logger, nk, params);
}
function mafiaRoomMatchJoinAttempt(ctx, logger, nk, dispatcher, tick, state, presence, metadata) {
    return MafiaRoyale.Rooms.RoomMatchHandler.matchJoinAttempt(ctx, logger, nk, dispatcher, tick, state, presence, metadata);
}
function mafiaRoomMatchJoin(ctx, logger, nk, dispatcher, tick, state, presences) {
    return MafiaRoyale.Rooms.RoomMatchHandler.matchJoin(ctx, logger, nk, dispatcher, tick, state, presences);
}
function mafiaRoomMatchLeave(ctx, logger, nk, dispatcher, tick, state, presences) {
    return MafiaRoyale.Rooms.RoomMatchHandler.matchLeave(ctx, logger, nk, dispatcher, tick, state, presences);
}
function mafiaRoomMatchLoop(ctx, logger, nk, dispatcher, tick, state, messages) {
    return MafiaRoyale.Rooms.RoomMatchHandler.matchLoop(ctx, logger, nk, dispatcher, tick, state, messages);
}
function mafiaRoomMatchTerminate(ctx, logger, nk, dispatcher, tick, state, graceSeconds) {
    return MafiaRoyale.Rooms.RoomMatchHandler.matchTerminate(ctx, logger, nk, dispatcher, tick, state, graceSeconds);
}
function mafiaRoomMatchSignal(ctx, logger, nk, dispatcher, tick, state, data) {
    return MafiaRoyale.Rooms.RoomMatchHandler.matchSignal(ctx, logger, nk, dispatcher, tick, state, data);
}
function rpcWalletGet(ctx, logger, nk, payload) {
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
function rpcRoomsFindMyActiveGame(ctx, logger, nk, payload) {
    if (!ctx.userId) {
        throw new Error("Authentication required");
    }
    function isEligibleStatus(status) {
        return (status === MafiaRoyale.Rooms.GameStatuses.WAITING ||
            status === MafiaRoyale.Rooms.GameStatuses.IN_PROGRESS);
    }
    function isRoomParticipant(state, userId) {
        if (Array.isArray(state.players)) {
            for (var i = 0; i < state.players.length; i++) {
                if (state.players[i].userId === userId) {
                    return true;
                }
            }
        }
        return ((state.godOnePlayer !== null &&
            state.godOnePlayer !== undefined &&
            state.godOnePlayer.userId === userId) ||
            (state.godTwoPlayer !== null &&
                state.godTwoPlayer !== undefined &&
                state.godTwoPlayer.userId === userId));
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
                    var liveMatches = nk.matchList(10, true, JSON.stringify({ roomId: roomId }));
                    if (liveMatches && liveMatches.length === 0) {
                        MafiaRoyale.Rooms.removeRoomFromRegistry(nk, roomId, Date.now());
                        logger.info("Removed stale room registry entry: " + roomId);
                    }
                }
                catch (cleanupError) {
                    logger.error("Stale room registry check failed for " +
                        roomId + ": " + cleanupError);
                }
                continue;
            }
            var state = storedRoom.snapshot.state;
            if (!isEligibleStatus(state.gameStatus) ||
                (state.deleteRequested !== true &&
                    !isRoomParticipant(state, ctx.userId))) {
                continue;
            }
            var matchId = storedRoom.snapshot.matchId;
            var activeMatch = nk.matchGet(matchId);
            if (!activeMatch) {
                if (state.recovery.status !==
                    MafiaRoyale.Rooms.RecoveryStatuses.SERVER_OUTAGE) {
                    continue;
                }
                var lock = MafiaRoyale.Rooms.acquireRoomRecoveryLock(nk, roomId, Date.now());
                if (!lock) {
                    var waitingMatches = nk.matchList(10, true, JSON.stringify({ roomId: roomId }));
                    if (waitingMatches && waitingMatches.length > 0) {
                        matchId = waitingMatches[0].matchId;
                    }
                    else {
                        recoveryPending = true;
                        continue;
                    }
                }
                else {
                    var lockTransferred = false;
                    try {
                        var freshRoom = MafiaRoyale.Rooms.loadRoomSnapshot(nk, roomId);
                        if (!freshRoom) {
                            throw new Error("Room snapshot disappeared during recovery");
                        }
                        state = freshRoom.snapshot.state;
                        if (!isEligibleStatus(state.gameStatus) ||
                            state.recovery.status !==
                                MafiaRoyale.Rooms.RecoveryStatuses.SERVER_OUTAGE ||
                            (state.deleteRequested !== true &&
                                !isRoomParticipant(state, ctx.userId))) {
                            throw new Error("Room is no longer eligible for recovery");
                        }
                        var existingMatches = nk.matchList(10, true, JSON.stringify({ roomId: roomId }));
                        if (existingMatches && existingMatches.length > 0) {
                            matchId = existingMatches[0].matchId;
                            MafiaRoyale.Rooms.releaseRoomRecoveryLock(nk, lock);
                            lockTransferred = true;
                        }
                        else {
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
                            logger.info("Recovery Match created for room " + roomId +
                                ": " + matchId);
                        }
                    }
                    catch (recoveryError) {
                        if (!lockTransferred) {
                            try {
                                MafiaRoyale.Rooms.releaseRoomRecoveryLock(nk, lock);
                            }
                            catch (releaseError) {
                                logger.error("Room recovery lock release failed for " +
                                    roomId + ": " + releaseError);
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
            var response = nk.matchSignal(matchId, JSON.stringify({
                action: "get_player_status",
                actorId: ctx.userId,
                roomId: roomId,
                groupId: state.groupId
            }));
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
        }
        catch (error) {
            logger.error("Find or recover active game failed for room " +
                roomId + ": " + error);
            recoveryPending = true;
        }
    }
    return JSON.stringify({
        ok: true,
        hasActiveGame: false,
        recoveryPending: recoveryPending
    });
}
function InitModule(ctx, logger, nk, initializer) {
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
            if (typeof envEntry !== "string")
                continue;
            var envSeparator = envEntry.indexOf("=");
            if (envSeparator > 0 && envEntry.substring(0, envSeparator) === "MAFIA_FINANCIAL_TEST_ENABLED" && envEntry.substring(envSeparator + 1).trim() === "true") {
                financialTestEnabled = true;
                break;
            }
        }
    }
    if (financialTestEnabled) {
        logger.info("PROBE: Financial flag enabled; condition completed");
    }
    else {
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
var MafiaRoyale;
(function (MafiaRoyale) {
    var Admin;
    (function (Admin) {
        Admin.EntryModes = {
            NORMAL: "normal",
            SPECIAL: "special",
            GHOST: "ghost"
        };
        function isGhostEntry(mode) {
            return mode === Admin.EntryModes.GHOST;
        }
        Admin.isGhostEntry = isGhostEntry;
        function isNormalEntry(mode) {
            return mode === Admin.EntryModes.NORMAL;
        }
        Admin.isNormalEntry = isNormalEntry;
        function isSpecialEntry(mode) {
            return mode === Admin.EntryModes.SPECIAL;
        }
        Admin.isSpecialEntry = isSpecialEntry;
        function isGlobalAdminRole(globalRole) {
            return globalRole === MafiaRoyale.GlobalAdmin.Roles.CREATOR ||
                globalRole === MafiaRoyale.GlobalAdmin.Roles.DEPUTY ||
                globalRole === MafiaRoyale.GlobalAdmin.Roles.SENIOR_MODERATOR ||
                globalRole === MafiaRoyale.GlobalAdmin.Roles.MODERATOR;
        }
        Admin.isGlobalAdminRole = isGlobalAdminRole;
        function canSelectEntryMode(globalRole, isGlobalCreator) {
            return isGlobalAdminRole(globalRole) &&
                (globalRole !== MafiaRoyale.GlobalAdmin.Roles.CREATOR || isGlobalCreator === true);
        }
        Admin.canSelectEntryMode = canSelectEntryMode;
        function isValidRoomEntryMode(mode) {
            return mode === Admin.EntryModes.NORMAL ||
                mode === Admin.EntryModes.SPECIAL ||
                mode === Admin.EntryModes.GHOST;
        }
        Admin.isValidRoomEntryMode = isValidRoomEntryMode;
    })(Admin = MafiaRoyale.Admin || (MafiaRoyale.Admin = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Admin;
    (function (Admin) {
        function canUseGhostMode(globalRole, isGlobalCreator) {
            return globalRole === MafiaRoyale.GlobalAdmin.Roles.CREATOR && isGlobalCreator === true;
        }
        Admin.canUseGhostMode = canUseGhostMode;
        function canInteractInGhostMode() {
            return false;
        }
        Admin.canInteractInGhostMode = canInteractInGhostMode;
        function canSendVoiceInGhostMode() {
            return false;
        }
        Admin.canSendVoiceInGhostMode = canSendVoiceInGhostMode;
        function canReceiveVoice(isGhostMode) {
            return isGhostMode === true;
        }
        Admin.canReceiveVoice = canReceiveVoice;
        function shouldAppearInPlayerList(isGhostMode) {
            return isGhostMode === false;
        }
        Admin.shouldAppearInPlayerList = shouldAppearInPlayerList;
        function shouldShowGhostSeat(isGhostMode) {
            return isGhostMode === false;
        }
        Admin.shouldShowGhostSeat = shouldShowGhostSeat;
        function canEnterAnyRoom(isGlobalCreator) {
            return isGlobalCreator === true;
        }
        Admin.canEnterAnyRoom = canEnterAnyRoom;
    })(Admin = MafiaRoyale.Admin || (MafiaRoyale.Admin = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Admin;
    (function (Admin) {
        function canEnterRoom() {
            return true;
        }
        Admin.canEnterRoom = canEnterRoom;
        function canUseRoomEntryMode(globalRole, isGlobalCreator, mode) {
            if (!Admin.isValidRoomEntryMode(mode)) {
                return false;
            }
            if (mode === Admin.EntryModes.NORMAL) {
                return true;
            }
            if (mode === Admin.EntryModes.SPECIAL) {
                return Admin.isGlobalAdminRole(globalRole) &&
                    (globalRole !== MafiaRoyale.GlobalAdmin.Roles.CREATOR || isGlobalCreator === true);
            }
            if (mode === Admin.EntryModes.GHOST) {
                return Admin.canUseGhostMode(globalRole, isGlobalCreator);
            }
            return false;
        }
        Admin.canUseRoomEntryMode = canUseRoomEntryMode;
        function occupiesPlayerSeat(mode) {
            return mode === Admin.EntryModes.NORMAL;
        }
        Admin.occupiesPlayerSeat = occupiesPlayerSeat;
        function occupiesGodSlot() {
            return false;
        }
        Admin.occupiesGodSlot = occupiesGodSlot;
        function isAdministrativeObserver(mode) {
            return mode === Admin.EntryModes.SPECIAL || mode === Admin.EntryModes.GHOST;
        }
        Admin.isAdministrativeObserver = isAdministrativeObserver;
    })(Admin = MafiaRoyale.Admin || (MafiaRoyale.Admin = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Admin;
    (function (Admin) {
        Admin.GlobalAdminStorage = {
            COLLECTION: "mafia_royale_admins",
            SCHEMA_VERSION: 1
        };
        function isValidGlobalAdminRole(globalRole) {
            return globalRole === MafiaRoyale.GlobalAdmin.Roles.DEPUTY ||
                globalRole === MafiaRoyale.GlobalAdmin.Roles.SENIOR_MODERATOR ||
                globalRole === MafiaRoyale.GlobalAdmin.Roles.MODERATOR;
        }
        Admin.isValidGlobalAdminRole = isValidGlobalAdminRole;
        function saveGlobalAdminRecord(nk, data, version) {
            if (!data ||
                typeof data.userId !== "string" ||
                data.userId.length === 0 ||
                !isValidGlobalAdminRole(data.globalRole) ||
                data.schemaVersion !== Admin.GlobalAdminStorage.SCHEMA_VERSION) {
                throw new Error("Invalid global admin record");
            }
            if (typeof version !== "string" ||
                (version !== "*" && version.length === 0)) {
                throw new Error("Invalid storage version");
            }
            var acknowledgements = nk.storageWrite([{
                    collection: Admin.GlobalAdminStorage.COLLECTION,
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
        Admin.saveGlobalAdminRecord = saveGlobalAdminRecord;
        function loadGlobalAdminRecord(nk, userId) {
            if (typeof userId !== "string" || userId.length === 0) {
                throw new Error("Invalid global admin user ID");
            }
            var objects = nk.storageRead([{
                    collection: Admin.GlobalAdminStorage.COLLECTION,
                    key: userId,
                    userId: ""
                }]);
            if (!objects || objects.length === 0) {
                return null;
            }
            var stored = objects[0];
            var value = stored.value;
            if (!value ||
                value.userId !== userId ||
                !isValidGlobalAdminRole(value.globalRole) ||
                value.schemaVersion !== Admin.GlobalAdminStorage.SCHEMA_VERSION ||
                typeof stored.version !== "string" ||
                stored.version.length === 0) {
                throw new Error("Invalid stored global admin record");
            }
            return {
                data: {
                    userId: userId,
                    globalRole: value.globalRole,
                    schemaVersion: Admin.GlobalAdminStorage.SCHEMA_VERSION
                },
                version: stored.version
            };
        }
        Admin.loadGlobalAdminRecord = loadGlobalAdminRecord;
        var configuredGlobalCreatorId = null;
        function configureGlobalCreator(env) {
            if (!Array.isArray(env)) {
                throw new Error("Invalid Nakama runtime environment");
            }
            var found = null;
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
        Admin.configureGlobalCreator = configureGlobalCreator;
        function isGlobalCreator(userId) {
            return typeof userId === "string" &&
                userId.length > 0 &&
                configuredGlobalCreatorId !== null &&
                userId === configuredGlobalCreatorId;
        }
        Admin.isGlobalCreator = isGlobalCreator;
    })(Admin = MafiaRoyale.Admin || (MafiaRoyale.Admin = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Groups;
    (function (Groups) {
        Groups.Roles = {
            LEADER: "leader",
            DEPUTY: "deputy",
            MEMBER: "member"
        };
    })(Groups = MafiaRoyale.Groups || (MafiaRoyale.Groups = {}));
    var GlobalAdmin;
    (function (GlobalAdmin) {
        GlobalAdmin.Roles = {
            CREATOR: "global_creator",
            DEPUTY: "global_deputy",
            SENIOR_MODERATOR: "senior_moderator",
            MODERATOR: "global_moderator"
        };
    })(GlobalAdmin = MafiaRoyale.GlobalAdmin || (MafiaRoyale.GlobalAdmin = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Groups;
    (function (Groups) {
        function countGroupDeputies(nk, groupId) {
            var count = 0;
            var cursor;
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
        Groups.countGroupDeputies = countGroupDeputies;
    })(Groups = MafiaRoyale.Groups || (MafiaRoyale.Groups = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Groups;
    (function (Groups) {
        Groups.GroupStorage = {
            COLLECTION: "mafia_royale_groups",
            SCHEMA_VERSION: 2
        };
        function saveGroupManagementData(nk, data, version) {
            if (typeof version !== "string" || (version !== "*" && version.length === 0)) {
                throw new Error("Invalid storage version");
            }
            if (data.deputyId !== null && (!data.deputyId || data.deputyId === data.leaderId)) {
                throw new Error("Invalid group deputy");
            }
            if (!data.groupId || !data.leaderId || data.schemaVersion !== Groups.GroupStorage.SCHEMA_VERSION) {
                throw new Error("Invalid group management data");
            }
            if (!Array.isArray(data.roomCreatorIds)) {
                throw new Error("Invalid room creator list");
            }
            var seenRoomCreators = {};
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
                    collection: Groups.GroupStorage.COLLECTION,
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
        Groups.saveGroupManagementData = saveGroupManagementData;
    })(Groups = MafiaRoyale.Groups || (MafiaRoyale.Groups = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Groups;
    (function (Groups) {
        function loadGroupManagementData(nk, groupId) {
            if (!groupId) {
                throw new Error("Invalid group ID");
            }
            var objects = nk.storageRead([{
                    collection: Groups.GroupStorage.COLLECTION,
                    key: groupId,
                    userId: ""
                }]);
            if (!objects || objects.length === 0) {
                return null;
            }
            var stored = objects[0];
            var value = stored.value;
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
                    value.schemaVersion !== Groups.GroupStorage.SCHEMA_VERSION)) {
                throw new Error("Invalid stored group management data");
            }
            var roomCreatorIds = [];
            var version = stored.version;
            if (value.schemaVersion === 1) {
                version = Groups.saveGroupManagementData(nk, {
                    groupId: groupId,
                    leaderId: value.leaderId,
                    deputyId: value.deputyId,
                    roomCreatorIds: [],
                    schemaVersion: Groups.GroupStorage.SCHEMA_VERSION
                }, stored.version);
            }
            else {
                if (!Array.isArray(value.roomCreatorIds)) {
                    throw new Error("Invalid stored room creator list");
                }
                roomCreatorIds = value.roomCreatorIds;
                var seen = {};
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
                    schemaVersion: Groups.GroupStorage.SCHEMA_VERSION
                },
                version: version
            };
        }
        Groups.loadGroupManagementData = loadGroupManagementData;
    })(Groups = MafiaRoyale.Groups || (MafiaRoyale.Groups = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Groups;
    (function (Groups) {
        function createGroupManagementData(nk, groupId, leaderId) {
            if (groupId.length === 0 || leaderId.length === 0) {
                throw new Error('Invalid group initialization data');
            }
            return Groups.saveGroupManagementData(nk, {
                groupId: groupId,
                leaderId: leaderId,
                roomCreatorIds: [],
                deputyId: null,
                schemaVersion: Groups.GroupStorage.SCHEMA_VERSION
            }, '*');
        }
        Groups.createGroupManagementData = createGroupManagementData;
    })(Groups = MafiaRoyale.Groups || (MafiaRoyale.Groups = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Groups;
    (function (Groups) {
        function setGroupDeputy(nk, groupId, callerId, deputyId) {
            var stored = Groups.loadGroupManagementData(nk, groupId);
            if (stored === null) {
                throw new Error("Group management data not found");
            }
            if (callerId.length === 0 ||
                callerId !== stored.data.leaderId ||
                Groups.isGroupMember(nk, groupId, callerId) === false) {
                throw new Error("Only the group leader can change the deputy");
            }
            if (deputyId !== null &&
                (deputyId.length === 0 ||
                    deputyId === stored.data.leaderId ||
                    Groups.isGroupMember(nk, groupId, deputyId) === false)) {
                throw new Error("Invalid group deputy");
            }
            var updated = {
                groupId: stored.data.groupId,
                leaderId: stored.data.leaderId,
                deputyId: deputyId,
                roomCreatorIds: stored.data.roomCreatorIds,
                schemaVersion: Groups.GroupStorage.SCHEMA_VERSION
            };
            return Groups.saveGroupManagementData(nk, updated, stored.version);
        }
        Groups.setGroupDeputy = setGroupDeputy;
        function setGroupRoomCreator(nk, groupId, callerId, targetId, enabled) {
            var stored = Groups.loadGroupManagementData(nk, groupId);
            if (stored === null) {
                throw new Error("Group management data not found");
            }
            if (!callerId ||
                (callerId !== stored.data.leaderId &&
                    callerId !== stored.data.deputyId) ||
                !Groups.isGroupMember(nk, groupId, callerId)) {
                throw new Error("Only group leader or deputy can manage room creator access");
            }
            if (!targetId ||
                !Groups.isGroupMember(nk, groupId, targetId) ||
                targetId === stored.data.leaderId ||
                targetId === stored.data.deputyId) {
                throw new Error("Invalid room creator target");
            }
            var updatedIds = stored.data.roomCreatorIds.slice();
            var index = updatedIds.indexOf(targetId);
            if (enabled && index === -1) {
                updatedIds.push(targetId);
            }
            else if (!enabled && index !== -1) {
                updatedIds.splice(index, 1);
            }
            var updated = {
                groupId: stored.data.groupId,
                leaderId: stored.data.leaderId,
                deputyId: stored.data.deputyId,
                roomCreatorIds: updatedIds,
                schemaVersion: Groups.GroupStorage.SCHEMA_VERSION
            };
            return Groups.saveGroupManagementData(nk, updated, stored.version);
        }
        Groups.setGroupRoomCreator = setGroupRoomCreator;
    })(Groups = MafiaRoyale.Groups || (MafiaRoyale.Groups = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Groups;
    (function (Groups) {
        function isGroupMember(nk, groupId, userId) {
            if (!nk ||
                typeof groupId !== "string" ||
                groupId.length === 0 ||
                typeof userId !== "string" ||
                userId.length === 0) {
                return false;
            }
            try {
                var cursor;
                var seenCursors = [];
                do {
                    var result = nk.groupUsersList(groupId, 100, undefined, cursor);
                    if (!result ||
                        typeof result !== "object" ||
                        !Array.isArray(result.groupUsers)) {
                        return false;
                    }
                    var members = result.groupUsers;
                    for (var i = 0; i < members.length; i++) {
                        var member = members[i];
                        if (!member ||
                            typeof member !== "object" ||
                            !member.user ||
                            typeof member.user.userId !== "string" ||
                            typeof member.state !== "number") {
                            return false;
                        }
                        if ((member.state === 0 ||
                            member.state === 1 ||
                            member.state === 2) &&
                            member.user.userId === userId) {
                            return true;
                        }
                    }
                    var nextCursor = result.cursor;
                    if (nextCursor !== undefined && nextCursor !== null) {
                        if (typeof nextCursor !== "string" ||
                            nextCursor.length === 0 ||
                            seenCursors.indexOf(nextCursor) !== -1) {
                            return false;
                        }
                        seenCursors.push(nextCursor);
                        cursor = nextCursor;
                    }
                    else {
                        cursor = undefined;
                    }
                } while (cursor);
                return false;
            }
            catch (error) {
                return false;
            }
        }
        Groups.isGroupMember = isGroupMember;
    })(Groups = MafiaRoyale.Groups || (MafiaRoyale.Groups = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Groups;
    (function (Groups) {
        function leaveGroup(nk, groupId, userId) {
            if (!nk || !groupId || !userId) {
                throw new Error("Invalid group leave request");
            }
            if (!Groups.isGroupMember(nk, groupId, userId)) {
                throw new Error("Active group membership required");
            }
            var stored = Groups.loadGroupManagementData(nk, groupId);
            if (stored === null) {
                throw new Error("Group management data not found");
            }
            if (stored.data.leaderId === userId) {
                throw new Error("Group leader must transfer leadership before leaving");
            }
            var removedDeputy = stored.data.deputyId === userId;
            var updatedCreators = stored.data.roomCreatorIds.filter(function (id) {
                return id !== userId;
            });
            var removedRoomCreator = updatedCreators.length !== stored.data.roomCreatorIds.length;
            var updated = {
                groupId: stored.data.groupId,
                leaderId: stored.data.leaderId,
                deputyId: removedDeputy ? null : stored.data.deputyId,
                roomCreatorIds: updatedCreators,
                schemaVersion: Groups.GroupStorage.SCHEMA_VERSION
            };
            Groups.saveGroupManagementData(nk, updated, stored.version);
            try {
                nk.groupUsersKick(groupId, [userId]);
            }
            catch (error) {
                throw new Error("Group leave failed; permissions were cleared. Please retry");
            }
            return {
                groupId: groupId,
                removedDeputy: removedDeputy,
                removedRoomCreator: removedRoomCreator
            };
        }
        Groups.leaveGroup = leaveGroup;
    })(Groups = MafiaRoyale.Groups || (MafiaRoyale.Groups = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.Permissions = {
            OWNER: "owner",
            LEADER: "leader",
            DEPUTY: "deputy",
            MEMBER: "member",
            GLOBAL_CREATOR: "global_creator",
            GLOBAL_DEPUTY: "global_deputy",
            SENIOR_MODERATOR: "senior_moderator",
            MODERATOR: "global_moderator"
        };
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Players;
    (function (Players) {
        Players.PlayerHistoryStorage = {
            COLLECTION: "mafia_royale_player_profiles",
            SCHEMA_VERSION: 1
        };
        function createPlayerHistory(userId) {
            if (!userId) {
                throw new Error("Invalid player ID");
            }
            return {
                userId: userId,
                disconnectCount: 0,
                kickCount: 0,
                schemaVersion: Players.PlayerHistoryStorage.SCHEMA_VERSION
            };
        }
        Players.createPlayerHistory = createPlayerHistory;
        function savePlayerHistory(nk, data, version) {
            if (!data.userId ||
                typeof version !== "string" ||
                (version !== "*" && version.length === 0) ||
                !(typeof data.disconnectCount === "number" && isFinite(data.disconnectCount) && Math.floor(data.disconnectCount) === data.disconnectCount) ||
                data.disconnectCount < 0 ||
                !(typeof data.kickCount === "number" && isFinite(data.kickCount) && Math.floor(data.kickCount) === data.kickCount) ||
                data.kickCount < 0 ||
                data.schemaVersion !== Players.PlayerHistoryStorage.SCHEMA_VERSION) {
                throw new Error("Invalid player history data");
            }
            var acknowledgements = nk.storageWrite([{
                    collection: Players.PlayerHistoryStorage.COLLECTION,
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
        Players.savePlayerHistory = savePlayerHistory;
        function loadPlayerHistory(nk, userId) {
            if (!userId) {
                throw new Error("Invalid player ID");
            }
            var objects = nk.storageRead([{
                    collection: Players.PlayerHistoryStorage.COLLECTION,
                    key: userId,
                    userId: ""
                }]);
            if (!objects || objects.length === 0) {
                return null;
            }
            var stored = objects[0];
            var value = stored.value;
            if (value.userId !== userId ||
                !(typeof value.disconnectCount === "number" && isFinite(value.disconnectCount) && Math.floor(value.disconnectCount) === value.disconnectCount) ||
                value.disconnectCount < 0 ||
                !(typeof value.kickCount === "number" && isFinite(value.kickCount) && Math.floor(value.kickCount) === value.kickCount) ||
                value.kickCount < 0 ||
                value.schemaVersion !== Players.PlayerHistoryStorage.SCHEMA_VERSION ||
                typeof stored.version !== "string" ||
                stored.version.length === 0) {
                throw new Error("Invalid stored player history");
            }
            return {
                data: {
                    userId: userId,
                    disconnectCount: value.disconnectCount,
                    kickCount: value.kickCount,
                    schemaVersion: Players.PlayerHistoryStorage.SCHEMA_VERSION
                },
                version: stored.version
            };
        }
        Players.loadPlayerHistory = loadPlayerHistory;
        function addPlayerDisconnect(nk, userId) {
            updatePlayerHistoryCount(nk, userId, "disconnectCount");
        }
        Players.addPlayerDisconnect = addPlayerDisconnect;
        function addPlayerKick(nk, userId) {
            updatePlayerHistoryCount(nk, userId, "kickCount");
        }
        Players.addPlayerKick = addPlayerKick;
        function updatePlayerHistoryCount(nk, userId, field) {
            for (var attempt = 0; attempt < 5; attempt++) {
                var stored = loadPlayerHistory(nk, userId);
                var data = stored === null
                    ? createPlayerHistory(userId)
                    : stored.data;
                data[field] += 1;
                try {
                    savePlayerHistory(nk, data, stored === null ? "*" : stored.version);
                    return;
                }
                catch (error) {
                    if (attempt === 4) {
                        throw error;
                    }
                }
            }
        }
    })(Players = MafiaRoyale.Players || (MafiaRoyale.Players = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function isSeatedRoomGod(userId, room) {
            if (!userId || !room) {
                return false;
            }
            var isGodOne = room.godOneUserId === userId &&
                room.godOnePlayer !== null &&
                room.godOnePlayer.userId === userId;
            var isGodTwo = room.godTwoUserId === userId &&
                room.godTwoPlayer !== null &&
                room.godTwoPlayer.userId === userId;
            return isGodOne || isGodTwo;
        }
        Rooms.isSeatedRoomGod = isSeatedRoomGod;
        function canManageRoomWithGroupMembership(nk, userId, room, groupLeaderId, groupDeputyId) {
            if (!nk || !userId || !room) {
                return false;
            }
            if (room.gameStatus === Rooms.GameStatuses.IN_PROGRESS) {
                return isSeatedRoomGod(userId, room);
            }
            if (room.gameStatus !== Rooms.GameStatuses.WAITING) {
                return false;
            }
            if (isSeatedRoomGod(userId, room)) {
                return true;
            }
            if (!MafiaRoyale.Groups.isGroupMember(nk, room.groupId, userId)) {
                return false;
            }
            var storedGroup = MafiaRoyale.Groups.loadGroupManagementData(nk, room.groupId);
            if (storedGroup === null) {
                return false;
            }
            var isOwner = userId === room.roomOwnerId;
            var isLeader = userId === storedGroup.data.leaderId;
            var isDeputy = userId === storedGroup.data.deputyId;
            var isRoomCreator = storedGroup.data.roomCreatorIds.indexOf(userId) !== -1;
            return isOwner || isLeader || isDeputy || isRoomCreator;
        }
        Rooms.canManageRoomWithGroupMembership = canManageRoomWithGroupMembership;
        function canManageRoomSettings(nk, userId, room, groupLeaderId, groupDeputyId) {
            return canManageRoomWithGroupMembership(nk, userId, room, groupLeaderId, groupDeputyId);
        }
        Rooms.canManageRoomSettings = canManageRoomSettings;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.Limits = {
            MAX_PLAYERS: 16,
            GOD_COUNT: 2
        };
        Rooms.GodSlots = {
            GOD_ONE: "god_1",
            GOD_TWO: "god_2"
        };
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function getGodSeatNumbers(playerCount, selectionOrder) {
            if (playerCount < 0 || playerCount > Rooms.Limits.MAX_PLAYERS + Rooms.Limits.GOD_COUNT || Math.floor(playerCount) !== playerCount) {
                throw new Error("Invalid player count");
            }
            if (selectionOrder.length > Rooms.Limits.GOD_COUNT || (selectionOrder.length === 2 && selectionOrder[0] === selectionOrder[1]) || selectionOrder.some(function (slot) { return slot !== Rooms.GodSlots.GOD_ONE && slot !== Rooms.GodSlots.GOD_TWO; })) {
                throw new Error("Invalid god selection order");
            }
            var seats = { godOne: null, godTwo: null };
            for (var i = 0; i < selectionOrder.length; i++) {
                if (selectionOrder[i] === Rooms.GodSlots.GOD_ONE)
                    seats.godOne = playerCount + i + 1;
                if (selectionOrder[i] === Rooms.GodSlots.GOD_TWO)
                    seats.godTwo = playerCount + i + 1;
            }
            return seats;
        }
        Rooms.getGodSeatNumbers = getGodSeatNumbers;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function canManageGods(role) {
            return role === "owner" || role === "leader" || role === "deputy" || role === "room_creator";
        }
        Rooms.canManageGods = canManageGods;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function reindexPlayerSeats(players) {
            for (var i = 0; i < players.length; i++) {
                players[i].seatNumber = i + 1;
            }
            return players;
        }
        Rooms.reindexPlayerSeats = reindexPlayerSeats;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.WAITING_ROOM_DISCONNECT_LIMIT_MS = 30 * 1000;
        function hasWaitingDisconnectExpired(disconnectedAt, nowMs) {
            return disconnectedAt !== null &&
                nowMs - disconnectedAt >= Rooms.WAITING_ROOM_DISCONNECT_LIMIT_MS;
        }
        Rooms.hasWaitingDisconnectExpired = hasWaitingDisconnectExpired;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function createDisconnectState() {
            return {
                dayDisconnectedSince: null,
                disconnectPhase: null,
                dayDisconnectedTotalMs: 0,
                nightDisconnectedSince: null,
                disconnected: false,
                disconnectKilled: false,
                disconnectHistoryRecorded: false
            };
        }
        Rooms.createDisconnectState = createDisconnectState;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function startDisconnect(state, phase, nowMs) {
            if (state.disconnected || state.disconnectKilled) {
                return state;
            }
            state.disconnected = true;
            state.disconnectPhase = phase;
            if (Rooms.isDayPhase(phase)) {
                state.dayDisconnectedSince = nowMs;
            }
            else if (Rooms.isRegularNightPhase(phase)) {
                state.nightDisconnectedSince = nowMs;
            }
            return state;
        }
        Rooms.startDisconnect = startDisconnect;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function endDisconnect(state, nowMs) {
            if (!state.disconnected) {
                return state;
            }
            if (state.disconnectPhase === Rooms.GamePhases.DAY &&
                state.dayDisconnectedSince !== null) {
                state.dayDisconnectedTotalMs += Math.max(0, nowMs - state.dayDisconnectedSince);
                state.dayDisconnectedSince = null;
            }
            if (state.disconnectPhase === Rooms.GamePhases.NIGHT) {
                state.nightDisconnectedSince = null;
            }
            state.disconnected = false;
            state.disconnectPhase = null;
            return state;
        }
        Rooms.endDisconnect = endDisconnect;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.DAY_DISCONNECT_LIMIT_MS = 5 * 60 * 1000;
        function hasReachedDayDisconnectLimit(state, nowMs) {
            if (state.disconnectKilled) {
                return true;
            }
            var totalMs = state.dayDisconnectedTotalMs;
            if (state.disconnected &&
                state.disconnectPhase === Rooms.GamePhases.DAY &&
                state.dayDisconnectedSince !== null) {
                totalMs += Math.max(0, nowMs - state.dayDisconnectedSince);
            }
            return totalMs >= Rooms.DAY_DISCONNECT_LIMIT_MS;
        }
        Rooms.hasReachedDayDisconnectLimit = hasReachedDayDisconnectLimit;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.NIGHT_DISCONNECT_LIMIT_MS = 10 * 1000;
        function hasReachedNightDisconnectLimit(state, nowMs) {
            if (state.disconnectKilled) {
                return true;
            }
            return (state.disconnected &&
                state.disconnectPhase === Rooms.GamePhases.NIGHT &&
                state.nightDisconnectedSince !== null &&
                nowMs - state.nightDisconnectedSince >= Rooms.NIGHT_DISCONNECT_LIMIT_MS);
        }
        Rooms.hasReachedNightDisconnectLimit = hasReachedNightDisconnectLimit;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.DisconnectDeathReasons = {
            DAY_LIMIT: "disconnect_day_limit",
            NIGHT_LIMIT: "disconnect_night_limit"
        };
        function isDisconnectDeath(deathReason) {
            return (deathReason === Rooms.DisconnectDeathReasons.DAY_LIMIT ||
                deathReason === Rooms.DisconnectDeathReasons.NIGHT_LIMIT);
        }
        Rooms.isDisconnectDeath = isDisconnectDeath;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function changeDisconnectPhase(state, newPhase, nowMs) {
            if (!state.disconnected || state.disconnectKilled) {
                return state;
            }
            if (state.disconnectPhase === newPhase) {
                return state;
            }
            if (state.disconnectPhase === Rooms.GamePhases.DAY &&
                state.dayDisconnectedSince !== null) {
                state.dayDisconnectedTotalMs += Math.max(0, nowMs - state.dayDisconnectedSince);
                state.dayDisconnectedSince = null;
            }
            if (state.disconnectPhase === Rooms.GamePhases.NIGHT) {
                state.nightDisconnectedSince = null;
            }
            state.disconnectPhase = newPhase;
            if (Rooms.isDayPhase(newPhase)) {
                state.dayDisconnectedSince = nowMs;
            }
            else if (Rooms.isRegularNightPhase(newPhase)) {
                state.nightDisconnectedSince = nowMs;
            }
            return state;
        }
        Rooms.changeDisconnectPhase = changeDisconnectPhase;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function assignPlayerToGodSlot(state, targetId, slot) {
            if (state.gameStatus !== Rooms.GameStatuses.WAITING) {
                throw new Error("God assignments are closed");
            }
            if (slot !== Rooms.GodSlots.GOD_ONE && slot !== Rooms.GodSlots.GOD_TWO) {
                throw new Error("Invalid god slot");
            }
            if (slot === Rooms.GodSlots.GOD_ONE && state.godOneUserId !== null) {
                throw new Error("God one slot is occupied");
            }
            if (slot === Rooms.GodSlots.GOD_TWO && state.godTwoUserId !== null) {
                throw new Error("God two slot is occupied");
            }
            if (state.godOneUserId === targetId || state.godTwoUserId === targetId) {
                throw new Error("Player is already a god");
            }
            var playerIndex = -1;
            for (var i = 0; i < state.players.length; i++) {
                if (state.players[i].userId === targetId) {
                    playerIndex = i;
                    break;
                }
            }
            if (playerIndex === -1) {
                throw new Error("Target player is not in the room");
            }
            var player = state.players.splice(playerIndex, 1)[0];
            Rooms.reindexPlayerSeats(state.players);
            if (slot === Rooms.GodSlots.GOD_ONE) {
                state.godOneUserId = targetId;
                state.godOnePlayer = player;
                state.godOneDisconnectedAt = player.waitingDisconnectedAt;
            }
            else {
                state.godTwoUserId = targetId;
                state.godTwoPlayer = player;
                state.godTwoDisconnectedAt = player.waitingDisconnectedAt;
            }
            state.godSelectionOrder.push(slot);
            Rooms.getGodSeatNumbers(state.players.length, state.godSelectionOrder);
        }
        Rooms.assignPlayerToGodSlot = assignPlayerToGodSlot;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function removeGodFromSlot(state, slot) {
            if (state.gameStatus !== Rooms.GameStatuses.WAITING) {
                throw new Error("God removal is closed");
            }
            var player = null;
            if (slot === Rooms.GodSlots.GOD_ONE) {
                if (state.godOneUserId === null || state.godOnePlayer === null) {
                    throw new Error("God one slot is empty");
                }
                player = state.godOnePlayer;
                state.godOneUserId = null;
                state.godOnePlayer = null;
                state.godOneDisconnectedAt = null;
            }
            else if (slot === Rooms.GodSlots.GOD_TWO) {
                if (state.godTwoUserId === null || state.godTwoPlayer === null) {
                    throw new Error("God two slot is empty");
                }
                player = state.godTwoPlayer;
                state.godTwoUserId = null;
                state.godTwoPlayer = null;
                state.godTwoDisconnectedAt = null;
            }
            else {
                throw new Error("Invalid god slot");
            }
            player.waitingDisconnectedAt = null;
            state.players.push(player);
            Rooms.reindexPlayerSeats(state.players);
            state.godSelectionOrder = state.godSelectionOrder.filter(function (selectedSlot) {
                return selectedSlot !== slot;
            });
        }
        Rooms.removeGodFromSlot = removeGodFromSlot;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function promoteGodTwoToGodOne(state) {
            if (state.gameStatus !== Rooms.GameStatuses.WAITING) {
                throw new Error("God promotion is closed");
            }
            if (state.godOneUserId === null || state.godTwoUserId === null ||
                state.godOnePlayer === null || state.godTwoPlayer === null) {
                throw new Error("Both god slots must be occupied");
            }
            var userId = state.godOneUserId;
            state.godOneUserId = state.godTwoUserId;
            state.godTwoUserId = userId;
            var player = state.godOnePlayer;
            state.godOnePlayer = state.godTwoPlayer;
            state.godTwoPlayer = player;
            var disconnectedAt = state.godOneDisconnectedAt;
            state.godOneDisconnectedAt = state.godTwoDisconnectedAt;
            state.godTwoDisconnectedAt = disconnectedAt;
            state.godSelectionOrder = state.godSelectionOrder.map(function (slot) {
                if (slot === Rooms.GodSlots.GOD_ONE)
                    return Rooms.GodSlots.GOD_TWO;
                if (slot === Rooms.GodSlots.GOD_TWO)
                    return Rooms.GodSlots.GOD_ONE;
                return slot;
            });
        }
        Rooms.promoteGodTwoToGodOne = promoteGodTwoToGodOne;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.RoomMatchHandler = {
            matchInit: function (ctx, logger, nk, params) {
                var roomId = typeof params.roomId === 'string'
                    ? params.roomId
                    : '';
                if (roomId.length === 0) {
                    throw new Error('Room ID is required');
                }
                if (params && params.restore === true) {
                    var storedSnapshot = Rooms.loadRoomSnapshot(nk, roomId);
                    if (storedSnapshot === null) {
                        throw new Error('Room recovery snapshot was not found');
                    }
                    var restoredState = storedSnapshot.snapshot.state;
                    restoredState.recoveryLockToken =
                        params && typeof params.recoveryLockToken === 'string'
                            ? params.recoveryLockToken
                            : null;
                    restoredState.recoveryLockVersion =
                        params && typeof params.recoveryLockVersion === 'string'
                            ? params.recoveryLockVersion
                            : null;
                    if (restoredState.roomId !== roomId ||
                        (restoredState.gameStatus !== Rooms.GameStatuses.IN_PROGRESS &&
                            restoredState.gameStatus !== Rooms.GameStatuses.WAITING) ||
                        restoredState.recovery.status !== Rooms.RecoveryStatuses.SERVER_OUTAGE) {
                        throw new Error('Room snapshot is not eligible for recovery');
                    }
                    var reconnectingPlayerIds = restoredState.players.map(function (player) {
                        return player.userId;
                    });
                    if (restoredState.deleteRequested === true) {
                        restoredState.recovery.status = Rooms.RecoveryStatuses.ABORTED;
                        restoredState.recovery.pendingReconnectUserIds = [];
                        restoredState.recovery.playerReconnects = [];
                    }
                    else {
                        Rooms.restoreRoomServer(restoredState.recovery, Date.now(), reconnectingPlayerIds);
                    }
                    restoredState.snapshotMatchIdPending =
                        restoredState.recovery.status !== Rooms.RecoveryStatuses.ABORTED;
                    logger.info('Room recovery initialized: ' + roomId +
                        ', status: ' + restoredState.recovery.status);
                    return {
                        state: restoredState,
                        tickRate: 1,
                        label: JSON.stringify({ roomId: roomId })
                    };
                }
                var roomName = typeof params.roomName === 'string'
                    ? params.roomName.trim()
                    : '';
                var capacity = typeof params.capacity === 'number'
                    ? params.capacity
                    : 0;
                var roomOwnerId = typeof params.roomOwnerId === 'string'
                    ? params.roomOwnerId
                    : '';
                var groupId = typeof params.groupId === 'string'
                    ? params.groupId
                    : '';
                if (roomName.length === 0 || roomName.length > 40) {
                    throw new Error('Invalid room name');
                }
                if (Math.floor(capacity) !== capacity ||
                    capacity < 6 ||
                    capacity > Rooms.Limits.MAX_PLAYERS) {
                    throw new Error('Invalid room capacity');
                }
                if (roomOwnerId.length === 0) {
                    throw new Error('Room owner is required');
                }
                if (groupId.length === 0) {
                    throw new Error('Room group is required');
                }
                var state = {
                    roomId: roomId,
                    roomName: roomName,
                    capacity: capacity,
                    snapshotVersion: "",
                    lastSnapshotAt: 0,
                    snapshotMatchIdPending: false,
                    recoveryLockToken: null,
                    recoveryLockVersion: null,
                    groupId: groupId,
                    roomOwnerId: roomOwnerId,
                    deleteRequested: false,
                    lockMode: Rooms.RoomLockModes.OPEN,
                    passwordHash: null,
                    passwordSalt: null,
                    joinAuthorizations: [],
                    bannedPlayerIds: [],
                    kickedPlayerIds: [],
                    newJoinsBlocked: false,
                    gameStatus: Rooms.GameStatuses.WAITING,
                    currentPhase: null,
                    selectedScenario: null,
                    scenarioRuntime: null,
                    roomLighting: Rooms.RoomLightingModes.DAY,
                    timeSettings: Rooms.createDefaultRoomTimeSettings(),
                    players: [],
                    godOneUserId: null,
                    godTwoUserId: null,
                    godOnePlayer: null,
                    godTwoPlayer: null,
                    godOneDisconnectedAt: null,
                    godTwoDisconnectedAt: null,
                    godSelectionOrder: [],
                    specialSeats: [],
                    ghostObservers: [],
                    recovery: Rooms.createRoomRecoveryState()
                };
                return {
                    state: state,
                    tickRate: 1,
                    label: JSON.stringify({ roomId: roomId })
                };
            },
            matchJoinAttempt: function (ctx, logger, nk, dispatcher, tick, state, presence, metadata) {
                if (state.deleteRequested) {
                    return { state: state, accept: false };
                }
                if (state.bannedPlayerIds.indexOf(presence.userId) !== -1) {
                    return { state: state, accept: false };
                }
                if (state.kickedPlayerIds.indexOf(presence.userId) !== -1) {
                    return { state: state, accept: false };
                }
                var alreadyPresent = state.players.some(function (player) {
                    return player.userId === presence.userId;
                }) ||
                    state.godOneUserId === presence.userId ||
                    state.godTwoUserId === presence.userId ||
                    state.specialSeats.some(function (seat) {
                        return seat.userId === presence.userId;
                    }) ||
                    state.ghostObservers.some(function (observer) {
                        return observer.userId === presence.userId;
                    });
                if (alreadyPresent) {
                    var recoveringPlayer = state.players.filter(function (player) {
                        return player.userId === presence.userId;
                    })[0];
                    if (recoveringPlayer &&
                        state.recovery.status === Rooms.RecoveryStatuses.RECONNECTING) {
                        var recoveryRecord = state.recovery.playerReconnects.filter(function (item) {
                            return item.userId === presence.userId;
                        })[0];
                        if (!recoveryRecord ||
                            recoveryRecord.processed ||
                            (!recoveryRecord.reconnected &&
                                Date.now() >= recoveryRecord.deadlineAt)) {
                            return { state: state, accept: false };
                        }
                    }
                    return { state: state, accept: true };
                }
                if (state.newJoinsBlocked) {
                    return { state: state, accept: false };
                }
                if (state.gameStatus !== Rooms.GameStatuses.WAITING) {
                    return { state: state, accept: false };
                }
                if (state.lockMode === Rooms.RoomLockModes.CLOSED) {
                    return { state: state, accept: false };
                }
                if (state.lockMode === Rooms.RoomLockModes.PASSWORD) {
                    var nowMs = Date.now();
                    var hasAuthorization = state.joinAuthorizations.some(function (authorization) {
                        return authorization.userId === presence.userId &&
                            authorization.expiresAt > nowMs;
                    });
                    if (!hasAuthorization) {
                        return { state: state, accept: false };
                    }
                }
                else if (state.lockMode !== Rooms.RoomLockModes.OPEN) {
                    return { state: state, accept: false };
                }
                return {
                    state: state,
                    accept: state.players.length < state.capacity
                };
            },
            matchJoin: function (ctx, logger, nk, dispatcher, tick, state, presences) {
                if (state.deleteRequested) {
                    dispatcher.matchKick(presences);
                    return { state: state };
                }
                for (var i = 0; i < presences.length; i++) {
                    var presence = presences[i];
                    if (state.godOneUserId === presence.userId) {
                        state.godOneDisconnectedAt = null;
                        if (state.godOnePlayer) {
                            state.godOnePlayer.sessionId = presence.sessionId;
                            state.godOnePlayer.node = presence.node;
                            state.godOnePlayer.username = presence.username;
                            state.godOnePlayer.waitingDisconnectedAt = null;
                        }
                    }
                    if (state.godTwoUserId === presence.userId) {
                        state.godTwoDisconnectedAt = null;
                        if (state.godTwoPlayer) {
                            state.godTwoPlayer.sessionId = presence.sessionId;
                            state.godTwoPlayer.node = presence.node;
                            state.godTwoPlayer.username = presence.username;
                            state.godTwoPlayer.waitingDisconnectedAt = null;
                        }
                    }
                    var existingPlayer = null;
                    for (var j = 0; j < state.players.length; j++) {
                        if (state.players[j].userId === presence.userId) {
                            existingPlayer = state.players[j];
                            break;
                        }
                    }
                    if (existingPlayer) {
                        existingPlayer.sessionId = presence.sessionId;
                        existingPlayer.node = presence.node;
                        existingPlayer.username = presence.username;
                        existingPlayer.waitingDisconnectedAt = null;
                        if (state.recovery.status === Rooms.RecoveryStatuses.RECONNECTING) {
                            Rooms.markRoomPlayerReconnected(state.recovery, presence.userId, Date.now());
                        }
                        continue;
                    }
                    for (var k = 0; k < state.specialSeats.length; k++) {
                        if (state.specialSeats[k].userId === presence.userId) {
                            state.specialSeats[k].sessionId = presence.sessionId;
                            state.specialSeats[k].username = presence.username;
                            state.specialSeats[k].disconnectedAt = null;
                            break;
                        }
                    }
                    for (var m = 0; m < state.ghostObservers.length; m++) {
                        if (state.ghostObservers[m].userId === presence.userId) {
                            state.ghostObservers[m].sessionId = presence.sessionId;
                            state.ghostObservers[m].disconnectedAt = null;
                            break;
                        }
                    }
                    var alreadyAssigned = state.godOneUserId === presence.userId ||
                        state.godTwoUserId === presence.userId ||
                        state.specialSeats.some(function (seat) {
                            return seat.userId === presence.userId;
                        }) ||
                        state.ghostObservers.some(function (observer) {
                            return observer.userId === presence.userId;
                        });
                    if (alreadyAssigned || state.players.length >= state.capacity) {
                        continue;
                    }
                    state.players.push({
                        userId: presence.userId,
                        sessionId: presence.sessionId,
                        node: presence.node,
                        username: presence.username,
                        seatNumber: state.players.length + 1,
                        isAlive: true,
                        deathReason: null,
                        disconnectState: Rooms.createDisconnectState(),
                        waitingDisconnectedAt: null
                    });
                    Rooms.reindexPlayerSeats(state.players);
                    state.joinAuthorizations = state.joinAuthorizations.filter(function (authorization) {
                        return authorization.userId !== presence.userId;
                    });
                }
                if (typeof ctx.matchId === "string" && ctx.matchId.length > 0) {
                    try {
                        Rooms.saveRoomSnapshotForMatch(nk, state, ctx.matchId, Date.now());
                    }
                    catch (error) {
                        logger.error("Room snapshot after join failed: " + error);
                    }
                }
                return { state: state };
            },
            matchLeave: function (ctx, logger, nk, dispatcher, tick, state, presences) {
                var nowMs = Date.now();
                for (var i = 0; i < presences.length; i++) {
                    var presence = presences[i];
                    if (presence.reason === 4) {
                        if (state.gameStatus !== Rooms.GameStatuses.WAITING) {
                            continue;
                        }
                        if (state.godOneUserId === presence.userId &&
                            state.godOnePlayer &&
                            state.godOnePlayer.sessionId === presence.sessionId) {
                            state.godOneDisconnectedAt = nowMs;
                            continue;
                        }
                        if (state.godTwoUserId === presence.userId &&
                            state.godTwoPlayer &&
                            state.godTwoPlayer.sessionId === presence.sessionId) {
                            state.godTwoDisconnectedAt = nowMs;
                            continue;
                        }
                        for (var j = 0; j < state.players.length; j++) {
                            if (state.players[j].userId === presence.userId &&
                                state.players[j].sessionId === presence.sessionId) {
                                state.players[j].waitingDisconnectedAt = nowMs;
                                break;
                            }
                        }
                        for (var k = 0; k < state.specialSeats.length; k++) {
                            if (state.specialSeats[k].userId === presence.userId &&
                                state.specialSeats[k].sessionId === presence.sessionId) {
                                state.specialSeats[k].disconnectedAt = nowMs;
                                break;
                            }
                        }
                        for (var m = 0; m < state.ghostObservers.length; m++) {
                            if (state.ghostObservers[m].userId === presence.userId &&
                                state.ghostObservers[m].sessionId === presence.sessionId) {
                                state.ghostObservers[m].disconnectedAt = nowMs;
                                break;
                            }
                        }
                    }
                    else if (presence.reason === 3) {
                        if (state.gameStatus !== Rooms.GameStatuses.WAITING) {
                            continue;
                        }
                        if (state.godOneUserId === presence.userId &&
                            state.godOnePlayer &&
                            state.godOnePlayer.sessionId === presence.sessionId) {
                            continue;
                        }
                        if (state.godTwoUserId === presence.userId &&
                            state.godTwoPlayer &&
                            state.godTwoPlayer.sessionId === presence.sessionId) {
                            continue;
                        }
                        state.players = state.players.filter(function (player) {
                            return !(player.userId === presence.userId &&
                                player.sessionId === presence.sessionId);
                        });
                        state.specialSeats = state.specialSeats.filter(function (seat) {
                            return !(seat.userId === presence.userId &&
                                seat.sessionId === presence.sessionId);
                        });
                        state.ghostObservers = state.ghostObservers.filter(function (observer) {
                            return !(observer.userId === presence.userId &&
                                observer.sessionId === presence.sessionId);
                        });
                        state.joinAuthorizations = state.joinAuthorizations.filter(function (authorization) {
                            return authorization.userId !== presence.userId;
                        });
                        Rooms.reindexPlayerSeats(state.players);
                    }
                }
                if (typeof ctx.matchId === "string" && ctx.matchId.length > 0) {
                    try {
                        Rooms.saveRoomSnapshotForMatch(nk, state, ctx.matchId, Date.now());
                    }
                    catch (error) {
                        logger.error("Room snapshot after leave failed: " + error);
                    }
                }
                return { state: state };
            },
            matchLoop: function (ctx, logger, nk, dispatcher, tick, state, messages) {
                var nowMs = Date.now();
                var waitingRoomChanged = false;
                if (state.recovery.status === Rooms.RecoveryStatuses.ABORTED) {
                    if (!state.snapshotVersion) {
                        logger.error("Aborted room cleanup failed: Snapshot version is missing");
                        return { state: state };
                    }
                    try {
                        Rooms.deleteRoomSnapshot(nk, state.roomId, state.snapshotVersion);
                        Rooms.removeRoomFromRegistry(nk, state.roomId, nowMs);
                    }
                    catch (error) {
                        logger.error("Aborted room cleanup failed, will retry: " + error);
                        return { state: state };
                    }
                    if (typeof state.recoveryLockToken === "string" &&
                        state.recoveryLockToken.length > 0 &&
                        typeof state.recoveryLockVersion === "string" &&
                        state.recoveryLockVersion.length > 0) {
                        try {
                            Rooms.releaseRoomRecoveryLock(nk, {
                                roomId: state.roomId,
                                token: state.recoveryLockToken,
                                version: state.recoveryLockVersion
                            });
                            logger.info("Recovery lock released after aborted cleanup: " + state.roomId);
                        }
                        catch (releaseError) {
                            logger.error("Recovery lock release after aborted cleanup failed: " + releaseError);
                        }
                    }
                    logger.info("Aborted room removed without game result: " + state.roomId);
                    return null;
                }
                if (state.snapshotMatchIdPending) {
                    if (typeof ctx.matchId !== "string" || ctx.matchId.length === 0) {
                        logger.error("Recovery snapshot update failed: Match ID is missing");
                        return { state: state };
                    }
                    var recoveryLockToken = state.recoveryLockToken;
                    var recoveryLockVersion = state.recoveryLockVersion;
                    state.snapshotMatchIdPending = false;
                    state.recoveryLockToken = null;
                    state.recoveryLockVersion = null;
                    try {
                        Rooms.saveRoomSnapshotForMatch(nk, state, ctx.matchId, nowMs);
                        logger.info("Recovery snapshot updated with new Match ID: " + state.roomId);
                    }
                    catch (error) {
                        state.snapshotMatchIdPending = true;
                        state.recoveryLockToken = recoveryLockToken;
                        state.recoveryLockVersion = recoveryLockVersion;
                        logger.error("Recovery snapshot update failed, will retry: " + error);
                        return { state: state };
                    }
                    if (typeof recoveryLockToken === "string" &&
                        recoveryLockToken.length > 0 &&
                        typeof recoveryLockVersion === "string" &&
                        recoveryLockVersion.length > 0) {
                        try {
                            Rooms.releaseRoomRecoveryLock(nk, {
                                roomId: state.roomId,
                                token: recoveryLockToken,
                                version: recoveryLockVersion
                            });
                            logger.info("Room recovery lock released after snapshot: " + state.roomId);
                        }
                        catch (releaseError) {
                            logger.error("Room recovery lock release failed: " + releaseError);
                        }
                    }
                }
                if (state.recovery.status === Rooms.RecoveryStatuses.RECONNECTING) {
                    var missingRecoveryPlayerIds = Rooms.getRoomPlayersMissingAfterRecovery(state.recovery, nowMs);
                    if (missingRecoveryPlayerIds.length > 0) {
                        if (state.gameStatus === Rooms.GameStatuses.IN_PROGRESS) {
                            for (var recoveryIndex = 0; recoveryIndex < state.players.length; recoveryIndex++) {
                                var recoveryPlayer = state.players[recoveryIndex];
                                if (missingRecoveryPlayerIds.indexOf(recoveryPlayer.userId) !== -1 &&
                                    recoveryPlayer.isAlive) {
                                    recoveryPlayer.isAlive = false;
                                    recoveryPlayer.deathReason =
                                        Rooms.RECOVERY_TIMEOUT_DEATH_REASON;
                                }
                            }
                        }
                        else if (state.gameStatus === Rooms.GameStatuses.WAITING) {
                            state.players = state.players.filter(function (player) {
                                return missingRecoveryPlayerIds.indexOf(player.userId) === -1;
                            });
                            Rooms.reindexPlayerSeats(state.players);
                        }
                        Rooms.markRoomPlayersProcessedAfterRecovery(state.recovery, missingRecoveryPlayerIds, nowMs);
                    }
                    var previousRecoveryStatus = state.recovery.status;
                    Rooms.completeRoomRecovery(state.recovery);
                    if (missingRecoveryPlayerIds.length > 0 ||
                        state.recovery.status !== previousRecoveryStatus) {
                        try {
                            if (typeof ctx.matchId !== "string" || ctx.matchId.length === 0) {
                                throw new Error("Match ID is required for recovery snapshot");
                            }
                            Rooms.saveRoomSnapshotForMatch(nk, state, ctx.matchId, nowMs);
                            logger.info("Room recovery participants processed: " + state.roomId);
                        }
                        catch (error) {
                            state.lastSnapshotAt = 0;
                            logger.error("Room recovery result snapshot failed, will retry: " + error);
                        }
                    }
                }
                if (!state.snapshotVersion) {
                    if (typeof ctx.matchId !== "string" || ctx.matchId.length === 0) {
                        logger.error("Initial room snapshot failed: Match ID is missing");
                        return { state: state };
                    }
                    try {
                        Rooms.saveRoomSnapshotForMatch(nk, state, ctx.matchId, nowMs);
                    }
                    catch (error) {
                        logger.error("Initial room snapshot failed, will retry: " + error);
                        return { state: state };
                    }
                }
                if (state.deleteRequested) {
                    if (typeof ctx.matchId !== "string" || ctx.matchId.length === 0) {
                        logger.error("Room deletion failed: Match ID is missing");
                        return { state: state };
                    }
                    try {
                        var pendingDeleteSnapshot = nk.storageRead([{
                                collection: Rooms.RoomStorage.COLLECTION,
                                key: state.roomId,
                                userId: ""
                            }]);
                        if (pendingDeleteSnapshot && pendingDeleteSnapshot.length > 0) {
                            Rooms.saveRoomSnapshotForMatch(nk, state, ctx.matchId, nowMs);
                            Rooms.deleteRoomSnapshot(nk, state.roomId, state.snapshotVersion);
                        }
                        Rooms.removeRoomFromRegistry(nk, state.roomId, nowMs);
                        logger.info("Room deleted successfully: " + state.roomId);
                        return null;
                    }
                    catch (error) {
                        logger.error("Room deletion failed, will retry: " + error);
                        return { state: state };
                    }
                }
                var validJoinAuthorizations = state.joinAuthorizations.filter(function (authorization) {
                    return authorization.expiresAt > nowMs;
                });
                if (validJoinAuthorizations.length !== state.joinAuthorizations.length) {
                    state.joinAuthorizations = validJoinAuthorizations;
                    waitingRoomChanged = true;
                }
                if (state.gameStatus === Rooms.GameStatuses.WAITING) {
                    if (state.godOneUserId !== null &&
                        Rooms.hasWaitingDisconnectExpired(state.godOneDisconnectedAt, nowMs)) {
                        state.godOneUserId = null;
                        state.godOnePlayer = null;
                        state.godOneDisconnectedAt = null;
                        waitingRoomChanged = true;
                        state.godSelectionOrder = state.godSelectionOrder.filter(function (slot) { return slot !== Rooms.GodSlots.GOD_ONE; });
                    }
                    if (state.godTwoUserId !== null &&
                        Rooms.hasWaitingDisconnectExpired(state.godTwoDisconnectedAt, nowMs)) {
                        state.godTwoUserId = null;
                        state.godTwoPlayer = null;
                        state.godTwoDisconnectedAt = null;
                        waitingRoomChanged = true;
                        state.godSelectionOrder = state.godSelectionOrder.filter(function (slot) { return slot !== Rooms.GodSlots.GOD_TWO; });
                    }
                    var remainingPlayers = [];
                    for (var i = 0; i < state.players.length; i++) {
                        var player = state.players[i];
                        var hasPendingRecovery = state.recovery.status === Rooms.RecoveryStatuses.RECONNECTING &&
                            state.recovery.playerReconnects.some(function (record) {
                                return (record.userId === player.userId &&
                                    !record.reconnected &&
                                    !record.processed);
                            });
                        if (hasPendingRecovery) {
                            remainingPlayers.push(player);
                            continue;
                        }
                        if (Rooms.hasWaitingDisconnectExpired(player.waitingDisconnectedAt, nowMs)) {
                            continue;
                        }
                        remainingPlayers.push(player);
                    }
                    if (remainingPlayers.length !== state.players.length) {
                        state.players = remainingPlayers;
                        Rooms.reindexPlayerSeats(state.players);
                        waitingRoomChanged = true;
                    }
                    var remainingSpecialSeats = state.specialSeats.filter(function (seat) {
                        return !Rooms.hasWaitingDisconnectExpired(seat.disconnectedAt, nowMs);
                    });
                    if (remainingSpecialSeats.length !== state.specialSeats.length) {
                        state.specialSeats = remainingSpecialSeats;
                        waitingRoomChanged = true;
                    }
                    var remainingGhostObservers = state.ghostObservers.filter(function (observer) {
                        return !Rooms.hasWaitingDisconnectExpired(observer.disconnectedAt, nowMs);
                    });
                    if (remainingGhostObservers.length !== state.ghostObservers.length) {
                        state.ghostObservers = remainingGhostObservers;
                        waitingRoomChanged = true;
                    }
                }
                if (waitingRoomChanged &&
                    typeof ctx.matchId === "string" &&
                    ctx.matchId.length > 0) {
                    try {
                        Rooms.saveRoomSnapshotForMatch(nk, state, ctx.matchId, nowMs);
                    }
                    catch (error) {
                        logger.error("Room snapshot after waiting-room cleanup failed: " + error);
                    }
                }
                if (nowMs - state.lastSnapshotAt >= Rooms.RoomStorage.SNAPSHOT_INTERVAL_MS) {
                    if (typeof ctx.matchId !== "string" || ctx.matchId.length === 0) {
                        throw new Error("Match ID is required for room snapshot");
                    }
                    try {
                        Rooms.saveRoomSnapshotForMatch(nk, state, ctx.matchId, nowMs);
                    }
                    catch (error) {
                        logger.error("Room snapshot save failed: " + error);
                    }
                }
                return { state: state };
            },
            matchTerminate: function (ctx, logger, nk, dispatcher, tick, state, graceSeconds) {
                var shutdownNow = Date.now();
                try {
                    if (!state.recovery) {
                        throw new Error("Room recovery state is missing");
                    }
                    Rooms.startRoomServerOutage(state.recovery, shutdownNow);
                    if (typeof ctx.matchId !== "string" || ctx.matchId.length === 0) {
                        throw new Error("Missing match ID during graceful shutdown");
                    }
                    Rooms.saveRoomSnapshotForMatch(nk, state, ctx.matchId, shutdownNow);
                    logger.info("Room shutdown recovery snapshot saved: " +
                        state.roomId +
                        " graceSeconds=" +
                        graceSeconds);
                }
                catch (error) {
                    logger.error("Room shutdown recovery snapshot failed for " +
                        state.roomId +
                        ": " +
                        error);
                }
                return { state: state };
            },
            matchSignal: function (ctx, logger, nk, dispatcher, tick, state, data) {
                var request;
                try {
                    request = JSON.parse(data || "{}");
                }
                catch (error) {
                    throw new Error("Invalid god action signal");
                }
                if (typeof request.actorId !== "string" ||
                    request.actorId.length === 0 ||
                    request.roomId !== state.roomId ||
                    request.groupId !== state.groupId ||
                    (request.action !== "assign" &&
                        request.action !== "remove" &&
                        request.action !== "promote" &&
                        request.action !== "set_lock" &&
                        request.action !== "set_lighting" &&
                        request.action !== "set_time_setting" &&
                        request.action !== "set_scenario" &&
                        request.action !== "authorize_join" &&
                        request.action !== "delete_room" &&
                        request.action !== "kick" &&
                        request.action !== "ban" &&
                        request.action !== "unban" &&
                        request.action !== "move_seat" &&
                        request.action !== "set_new_joins_blocked" &&
                        request.action !== "allow_kicked_rejoin" &&
                        request.action !== "get_player_status" &&
                        request.action !== "get_room_state")) {
                    throw new Error("Invalid god action signal data");
                }
                if (request.action === "get_room_state") {
                    var stateGroup = MafiaRoyale.Groups.loadGroupManagementData(nk, state.groupId);
                    if (MafiaRoyale.Rooms.canManageRoomWithGroupMembership(nk, request.actorId, state, stateGroup ? stateGroup.data.leaderId : null, stateGroup ? stateGroup.data.deputyId : null) === false) {
                        throw new Error("Room management permission denied");
                    }
                    return {
                        state: state,
                        data: JSON.stringify({
                            ok: true,
                            roomId: state.roomId,
                            groupId: state.groupId,
                            roomOwnerId: state.roomOwnerId,
                            gameStatus: state.gameStatus,
                            currentPhase: state.currentPhase,
                            roomLighting: state.roomLighting,
                            lockMode: state.lockMode,
                            newJoinsBlocked: state.newJoinsBlocked,
                            kickedPlayerIds: state.kickedPlayerIds.slice(),
                            timeSettings: state.timeSettings,
                            selectedScenario: state.selectedScenario,
                            scenarioRuntime: state.scenarioRuntime,
                            godOneUserId: state.godOneUserId,
                            godTwoUserId: state.godTwoUserId,
                            players: state.players.map(function (player) {
                                return {
                                    userId: player.userId,
                                    username: player.username,
                                    seatNumber: player.seatNumber,
                                    isAlive: player.isAlive
                                };
                            }),
                            specialSeats: state.specialSeats.map(function (seat) {
                                return {
                                    userId: seat.userId,
                                    username: seat.username,
                                    globalRole: seat.globalRole
                                };
                            })
                        })
                    };
                }
                if (request.action === "authorize_join") {
                    var now = Date.now();
                    if (state.deleteRequested ||
                        state.gameStatus !== Rooms.GameStatuses.WAITING ||
                        state.lockMode !== Rooms.RoomLockModes.PASSWORD ||
                        typeof request.expiresAt !== "number" ||
                        !isFinite(request.expiresAt) ||
                        request.expiresAt <= now ||
                        request.expiresAt > now + 30000) {
                        throw new Error("Invalid room join authorization");
                    }
                    state.joinAuthorizations = state.joinAuthorizations.filter(function (authorization) {
                        return authorization.userId !== request.actorId;
                    });
                    state.joinAuthorizations.push({
                        userId: request.actorId,
                        expiresAt: request.expiresAt
                    });
                    if (typeof ctx.matchId === "string" && ctx.matchId.length > 0) {
                        Rooms.saveRoomSnapshotForMatch(nk, state, ctx.matchId, now);
                    }
                    return {
                        state: state,
                        data: JSON.stringify({ ok: true, action: "authorize_join" })
                    };
                }
                if (request.action === "get_player_status") {
                    if (state.deleteRequested === true ||
                        (state.gameStatus !== Rooms.GameStatuses.IN_PROGRESS &&
                            state.gameStatus !== Rooms.GameStatuses.WAITING)) {
                        return {
                            state: state,
                            data: JSON.stringify({ ok: true, found: false })
                        };
                    }
                    var requestedPlayer = null;
                    var requestedIsGod = false;
                    for (var playerIndex = 0; playerIndex < state.players.length; playerIndex++) {
                        if (state.players[playerIndex].userId === request.actorId) {
                            requestedPlayer = state.players[playerIndex];
                            break;
                        }
                    }
                    if (!requestedPlayer && state.godOnePlayer &&
                        state.godOnePlayer.userId === request.actorId) {
                        requestedPlayer = state.godOnePlayer;
                        requestedIsGod = true;
                    }
                    if (!requestedPlayer && state.godTwoPlayer &&
                        state.godTwoPlayer.userId === request.actorId) {
                        requestedPlayer = state.godTwoPlayer;
                        requestedIsGod = true;
                    }
                    if (!requestedPlayer) {
                        return {
                            state: state,
                            data: JSON.stringify({ ok: true, found: false })
                        };
                    }
                    return {
                        state: state,
                        data: JSON.stringify({
                            ok: true,
                            found: true,
                            roomId: state.roomId,
                            groupId: state.groupId,
                            gameStatus: state.gameStatus,
                            isAlive: requestedPlayer.isAlive,
                            deathReason: requestedPlayer.deathReason,
                            seatNumber: requestedPlayer.seatNumber,
                            isGod: requestedIsGod
                        })
                    };
                }
                var role = "";
                var group = MafiaRoyale.Groups.loadGroupManagementData(nk, state.groupId);
                var groupLeaderId = group ? group.data.leaderId : null;
                var groupDeputyId = group ? group.data.deputyId : null;
                var managementRequest = {
                    action: request.action,
                    actorId: request.actorId,
                    targetId: typeof request.targetId === "string"
                        ? request.targetId : undefined,
                    setting: typeof request.setting === "string"
                        ? request.setting : undefined,
                    value: typeof request.value === "number"
                        ? request.value : undefined,
                    lockMode: typeof request.lockMode === "string"
                        ? request.lockMode : undefined,
                    passwordHash: typeof request.passwordHash === "string"
                        ? request.passwordHash : undefined,
                    passwordSalt: typeof request.passwordSalt === "string"
                        ? request.passwordSalt : undefined,
                    roomLighting: typeof request.roomLighting === "string"
                        ? request.roomLighting : undefined,
                    seatNumber: typeof request.seatNumber === "number"
                        ? request.seatNumber : undefined,
                    scenarioId: typeof request.scenarioId === "string"
                        ? request.scenarioId : undefined,
                    enabled: typeof request.enabled === "boolean"
                        ? request.enabled : undefined
                };
                var managementContext = {
                    nk: nk,
                    state: state,
                    matchId: ctx.matchId,
                    groupLeaderId: groupLeaderId,
                    groupDeputyId: groupDeputyId,
                    nowMs: Date.now()
                };
                if (!MafiaRoyale.Rooms.authorizeRoomManagement(managementRequest, managementContext)) {
                    throw new Error("Room management permission denied");
                }
                if (request.actorId === state.roomOwnerId) {
                    role = "owner";
                }
                else if (MafiaRoyale.Rooms.isSeatedRoomGod(request.actorId, state)) {
                    role = request.actorId === state.godOneUserId ? "god_one" : "god_two";
                }
                else if (group && request.actorId === group.data.leaderId) {
                    role = "leader";
                }
                else if (group && request.actorId === group.data.deputyId) {
                    role = "deputy";
                }
                else if (group &&
                    group.data.roomCreatorIds.indexOf(request.actorId) !== -1) {
                    role = "room_creator";
                }
                if (request.action === "move_seat") {
                    var moveSeatResult = MafiaRoyale.Rooms.executeRoomManagement(managementRequest, managementContext, function (actionRequest, actionContext) {
                        if (typeof actionRequest.targetId !== "string" ||
                            actionRequest.targetId.length === 0 ||
                            actionRequest.targetId === actionRequest.actorId) {
                            throw new Error("Invalid move seat target");
                        }
                        var destination = actionRequest.seatNumber;
                        if (typeof destination !== "number" ||
                            Math.floor(destination) !== destination ||
                            destination < 1 ||
                            destination > 16) {
                            throw new Error("Invalid destination seat");
                        }
                        var targetPlayer = null;
                        var destinationPlayer = null;
                        for (var i = 0; i < actionContext.state.players.length; i++) {
                            var currentPlayer = actionContext.state.players[i];
                            if (currentPlayer.userId === actionRequest.targetId) {
                                targetPlayer = currentPlayer;
                            }
                            if (currentPlayer.seatNumber === destination) {
                                destinationPlayer = currentPlayer;
                            }
                        }
                        if (!targetPlayer) {
                            throw new Error("Target player not found in room");
                        }
                        if (!destinationPlayer) {
                            throw new Error("Destination seat is empty");
                        }
                        if (destinationPlayer.userId !== targetPlayer.userId) {
                            var oldSeat = targetPlayer.seatNumber;
                            targetPlayer.seatNumber = destinationPlayer.seatNumber;
                            destinationPlayer.seatNumber = oldSeat;
                        }
                        return MafiaRoyale.Rooms.createRoomManagementResult(true, "move_seat", undefined, {
                            targetId: targetPlayer.userId,
                            seatNumber: targetPlayer.seatNumber,
                            swappedWithId: destinationPlayer.userId
                        });
                    });
                    dispatcher.broadcastMessage(MafiaRoyale.Rooms.MessageOpcodes.PLAYER_SEAT_CHANGED, JSON.stringify({
                        action: moveSeatResult.action,
                        roomId: state.roomId,
                        data: moveSeatResult.data
                    }), null, null, true);
                    return {
                        state: state,
                        data: JSON.stringify({
                            ok: moveSeatResult.ok,
                            action: moveSeatResult.action,
                            data: moveSeatResult.data
                        })
                    };
                }
                if (request.action === "set_new_joins_blocked") {
                    var joinBlockResult = MafiaRoyale.Rooms.executeRoomManagement(managementRequest, managementContext, function (actionRequest, actionContext) {
                        if (typeof actionRequest.enabled !== "boolean") {
                            throw new Error("New joins setting must be boolean");
                        }
                        actionContext.state.newJoinsBlocked = actionRequest.enabled;
                        return MafiaRoyale.Rooms.createRoomManagementResult(true, "set_new_joins_blocked", undefined, { newJoinsBlocked: actionContext.state.newJoinsBlocked });
                    });
                    return {
                        state: state,
                        data: JSON.stringify({
                            ok: joinBlockResult.ok,
                            action: joinBlockResult.action,
                            data: joinBlockResult.data
                        })
                    };
                }
                if (request.action === "allow_kicked_rejoin") {
                    var allowRejoinResult = MafiaRoyale.Rooms.executeRoomManagement(managementRequest, managementContext, function (actionRequest, actionContext) {
                        if (typeof actionRequest.targetId !== "string" ||
                            actionRequest.targetId.length === 0) {
                            throw new Error("Invalid kicked player target");
                        }
                        var targetId = actionRequest.targetId;
                        var kickedIndex = actionContext.state.kickedPlayerIds.indexOf(targetId);
                        if (kickedIndex === -1) {
                            throw new Error("Player is not on the kicked list");
                        }
                        actionContext.state.kickedPlayerIds =
                            actionContext.state.kickedPlayerIds.filter(function (id) { return id !== targetId; });
                        return MafiaRoyale.Rooms.createRoomManagementResult(true, "allow_kicked_rejoin", undefined, { targetId: targetId });
                    });
                    return {
                        state: state,
                        data: JSON.stringify({
                            ok: allowRejoinResult.ok,
                            action: allowRejoinResult.action,
                            data: allowRejoinResult.data
                        })
                    };
                }
                if (request.action === "kick" ||
                    request.action === "ban" ||
                    request.action === "unban") {
                    var playerManagementResult = MafiaRoyale.Rooms.executeRoomManagement(managementRequest, managementContext, function (actionRequest, actionContext) {
                        if (typeof actionRequest.targetId !== "string" ||
                            actionRequest.targetId.length === 0 ||
                            actionRequest.targetId === actionRequest.actorId) {
                            throw new Error("Invalid player management target");
                        }
                        var targetId = actionRequest.targetId;
                        if (actionRequest.action === "unban") {
                            if (actionContext.state.bannedPlayerIds.indexOf(targetId) === -1) {
                                throw new Error("Player is not banned");
                            }
                            actionContext.state.bannedPlayerIds =
                                actionContext.state.bannedPlayerIds.filter(function (id) { return id !== targetId; });
                            return MafiaRoyale.Rooms.createRoomManagementResult(true, "unban");
                        }
                        var targetPlayer = null;
                        for (var playerIndex = 0; playerIndex < actionContext.state.players.length; playerIndex++) {
                            if (actionContext.state.players[playerIndex].userId === targetId) {
                                targetPlayer = actionContext.state.players[playerIndex];
                                break;
                            }
                        }
                        if (!targetPlayer) {
                            throw new Error("Target player not found in room");
                        }
                        if (!targetPlayer.sessionId ||
                            !targetPlayer.node ||
                            !targetPlayer.username) {
                            throw new Error("Target player presence information is incomplete");
                        }
                        if (actionRequest.action === "ban" &&
                            actionContext.state.bannedPlayerIds.indexOf(targetId) === -1) {
                            actionContext.state.bannedPlayerIds.push(targetId);
                        }
                        if (actionRequest.action === "kick" &&
                            actionContext.state.kickedPlayerIds.indexOf(targetId) === -1) {
                            actionContext.state.kickedPlayerIds.push(targetId);
                        }
                        actionContext.state.players =
                            actionContext.state.players.filter(function (player) { return player.userId !== targetId; });
                        Rooms.reindexPlayerSeats(actionContext.state.players);
                        dispatcher.matchKick([{
                                userId: targetPlayer.userId,
                                sessionId: targetPlayer.sessionId,
                                username: targetPlayer.username,
                                node: targetPlayer.node
                            }]);
                        return MafiaRoyale.Rooms.createRoomManagementResult(true, actionRequest.action);
                    });
                    return {
                        state: state,
                        data: JSON.stringify({
                            ok: playerManagementResult.ok,
                            action: playerManagementResult.action
                        })
                    };
                }
                if (request.action === "delete_room") {
                    if (state.gameStatus !== Rooms.GameStatuses.WAITING) {
                        throw new Error("Room cannot be deleted after game start");
                    }
                    if (state.deleteRequested) {
                        throw new Error("Room deletion is already requested");
                    }
                    state.deleteRequested = true;
                    if (typeof ctx.matchId === "string" && ctx.matchId.length > 0) {
                        MafiaRoyale.Rooms.saveRoomManagementChanges(managementContext);
                    }
                    return {
                        state: state,
                        data: JSON.stringify({ ok: true, action: "delete_room" })
                    };
                }
                if (request.action === "set_scenario") {
                    var scenarioResult = MafiaRoyale.Rooms.executeRoomManagement(managementRequest, managementContext, function (actionRequest, actionContext) {
                        if (actionContext.state.gameStatus !== Rooms.GameStatuses.WAITING) {
                            throw new Error("Scenario can only be changed before game start");
                        }
                        if (typeof actionRequest.scenarioId !== "string" ||
                            actionRequest.scenarioId.length === 0) {
                            throw new Error("Scenario ID is required");
                        }
                        var selectedScenario = MafiaRoyale.Rooms.getScenarioById(actionRequest.scenarioId);
                        if (!selectedScenario) {
                            throw new Error("Scenario not found");
                        }
                        actionContext.state.selectedScenario = selectedScenario;
                        actionContext.state.scenarioRuntime = null;
                        return MafiaRoyale.Rooms.createRoomManagementResult(true, "set_scenario", undefined, {
                            scenarioId: selectedScenario.id,
                            scenarioVersion: selectedScenario.version,
                            scenarioName: selectedScenario.name
                        });
                    });
                    return {
                        state: state,
                        data: JSON.stringify({
                            ok: scenarioResult.ok,
                            action: scenarioResult.action,
                            data: scenarioResult.data
                        })
                    };
                }
                if (request.action === "set_lock") {
                    var lockResult = MafiaRoyale.Rooms.executeRoomManagement(managementRequest, managementContext, function (actionRequest, actionContext) {
                        if (actionRequest.lockMode !== Rooms.RoomLockModes.OPEN &&
                            actionRequest.lockMode !== Rooms.RoomLockModes.CLOSED &&
                            actionRequest.lockMode !== Rooms.RoomLockModes.PASSWORD) {
                            throw new Error("Invalid room lock mode");
                        }
                        if (actionRequest.lockMode === Rooms.RoomLockModes.PASSWORD &&
                            (typeof actionRequest.passwordHash !== "string" ||
                                !/^[0-9a-f]{64}$/.test(actionRequest.passwordHash) ||
                                typeof actionRequest.passwordSalt !== "string" ||
                                actionRequest.passwordSalt.length === 0)) {
                            throw new Error("Invalid room password credentials");
                        }
                        actionContext.state.lockMode = actionRequest.lockMode;
                        actionContext.state.passwordHash =
                            actionRequest.lockMode === Rooms.RoomLockModes.PASSWORD
                                ? actionRequest.passwordHash
                                : null;
                        actionContext.state.passwordSalt =
                            actionRequest.lockMode === Rooms.RoomLockModes.PASSWORD
                                ? actionRequest.passwordSalt
                                : null;
                        actionContext.state.joinAuthorizations = [];
                        return MafiaRoyale.Rooms.createRoomManagementResult(true, "set_lock");
                    });
                    return {
                        state: state,
                        data: JSON.stringify({
                            ok: lockResult.ok,
                            action: lockResult.action
                        })
                    };
                }
                if (request.action === "set_lighting") {
                    var lightingResult = MafiaRoyale.Rooms.executeRoomManagement(managementRequest, managementContext, function (actionRequest, actionContext) {
                        if (typeof actionRequest.roomLighting !== "string" ||
                            !Rooms.isValidRoomLightingMode(actionRequest.roomLighting)) {
                            throw new Error("Invalid room lighting mode");
                        }
                        actionContext.state.roomLighting = actionRequest.roomLighting;
                        return MafiaRoyale.Rooms.createRoomManagementResult(true, "set_lighting", undefined, { roomLighting: actionContext.state.roomLighting });
                    });
                    dispatcher.broadcastMessage(MafiaRoyale.Rooms.MessageOpcodes.ROOM_LIGHTING_CHANGED, JSON.stringify({
                        action: lightingResult.action,
                        roomId: state.roomId,
                        roomLighting: state.roomLighting
                    }), null, null, true);
                    return {
                        state: state,
                        data: JSON.stringify({
                            ok: lightingResult.ok,
                            action: lightingResult.action,
                            roomLighting: state.roomLighting
                        })
                    };
                }
                if (request.action === "set_time_setting") {
                    var timeResult = MafiaRoyale.Rooms.executeRoomManagement(managementRequest, managementContext, function (actionRequest, actionContext) {
                        if (typeof actionRequest.setting !== "string" ||
                            typeof actionRequest.value !== "number") {
                            throw new Error("Invalid room time setting data");
                        }
                        var updatedTimeSettings = Rooms.updateRoomTimeSetting(actionContext.state.timeSettings, actionRequest.setting, actionRequest.value);
                        if (!updatedTimeSettings) {
                            throw new Error("Invalid room time setting");
                        }
                        actionContext.state.timeSettings = updatedTimeSettings;
                        return MafiaRoyale.Rooms.createRoomManagementResult(true, "set_time_setting", undefined, { timeSettings: actionContext.state.timeSettings });
                    });
                    return {
                        state: state,
                        data: JSON.stringify({
                            ok: timeResult.ok,
                            action: timeResult.action,
                            timeSettings: state.timeSettings
                        })
                    };
                }
                if (state.gameStatus !== Rooms.GameStatuses.WAITING) {
                    throw new Error("God management is only available before game start");
                }
                if (request.action === "assign") {
                    if (typeof request.targetId !== "string" ||
                        request.targetId.length === 0 ||
                        (request.slot !== Rooms.GodSlots.GOD_ONE &&
                            request.slot !== Rooms.GodSlots.GOD_TWO) ||
                        !Rooms.canChangeGodAssignments(role, false)) {
                        throw new Error("Invalid god assignment request");
                    }
                    Rooms.assignPlayerToGodSlot(state, request.targetId, request.slot);
                }
                else if (request.action === "remove") {
                    if ((request.slot !== Rooms.GodSlots.GOD_ONE &&
                        request.slot !== Rooms.GodSlots.GOD_TWO) ||
                        !Rooms.canKickGod(role, false)) {
                        throw new Error("Invalid god removal request");
                    }
                    Rooms.removeGodFromSlot(state, request.slot);
                }
                else {
                    if (!Rooms.canPromoteGodTwo(role, false)) {
                        throw new Error("God promotion permission denied");
                    }
                    Rooms.promoteGodTwoToGodOne(state);
                }
                if (typeof ctx.matchId === "string" && ctx.matchId.length > 0) {
                    MafiaRoyale.Rooms.saveRoomManagementChanges(managementContext);
                }
                return {
                    state: state,
                    data: JSON.stringify({ ok: true, action: request.action })
                };
            }
        };
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.MessageOpcodes = {
            ROOM_STATE: 100,
            PLAYER_JOINED: 101,
            PLAYER_LEFT: 102,
            PLAYER_KICKED: 103,
            PLAYER_SEAT_CHANGED: 104,
            GOD_ASSIGN: 110,
            GOD_REMOVE: 111,
            GOD_PROMOTE: 112,
            GAME_START: 120,
            GAME_END: 121,
            PLAYER_KILL: 122,
            PLAYER_REVIVE: 123,
            ROOM_SETTINGS_UPDATE: 130,
            ROOM_LIGHTING_CHANGED: 131,
            ERROR: 199
        };
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.GamePhases = {
            DAY: "day",
            INTRO_NIGHT: "intro_night",
            NIGHT: "night"
        };
        function isValidGamePhase(phase) {
            return phase === Rooms.GamePhases.DAY ||
                phase === Rooms.GamePhases.INTRO_NIGHT ||
                phase === Rooms.GamePhases.NIGHT;
        }
        Rooms.isValidGamePhase = isValidGamePhase;
        function isDayPhase(phase) {
            return phase === Rooms.GamePhases.DAY;
        }
        Rooms.isDayPhase = isDayPhase;
        function isIntroNightPhase(phase) {
            return phase === Rooms.GamePhases.INTRO_NIGHT;
        }
        Rooms.isIntroNightPhase = isIntroNightPhase;
        function isRegularNightPhase(phase) {
            return phase === Rooms.GamePhases.NIGHT;
        }
        Rooms.isRegularNightPhase = isRegularNightPhase;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.SERVER_OUTAGE_LIMIT_MS = 3 * 60 * 1000;
        Rooms.PLAYER_RECONNECT_LIMIT_MS = 5 * 60 * 1000;
        Rooms.RECOVERY_TIMEOUT_DEATH_REASON = "server_recovery_timeout";
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function startRoomServerOutage(recovery, nowMs) {
            if (recovery.status !== Rooms.RecoveryStatuses.NORMAL) {
                return recovery;
            }
            recovery.status = Rooms.RecoveryStatuses.SERVER_OUTAGE;
            recovery.outageStartedAt = nowMs;
            recovery.outageDeadlineAt = nowMs + Rooms.SERVER_OUTAGE_LIMIT_MS;
            return recovery;
        }
        Rooms.startRoomServerOutage = startRoomServerOutage;
        function restoreRoomServer(recovery, nowMs, participantUserIds) {
            if (recovery.status !== Rooms.RecoveryStatuses.SERVER_OUTAGE) {
                return recovery;
            }
            if (recovery.outageDeadlineAt === null ||
                nowMs > recovery.outageDeadlineAt) {
                recovery.status = Rooms.RecoveryStatuses.ABORTED;
                recovery.pendingReconnectUserIds = [];
                recovery.playerReconnects = [];
                return recovery;
            }
            if (!isFinite(nowMs) || !Array.isArray(participantUserIds)) {
                return recovery;
            }
            var uniqueUserIds = [];
            for (var i = 0; i < participantUserIds.length; i++) {
                var userId = participantUserIds[i];
                if (typeof userId !== "string" ||
                    userId.length === 0 ||
                    uniqueUserIds.indexOf(userId) !== -1) {
                    continue;
                }
                uniqueUserIds.push(userId);
            }
            recovery.status = Rooms.RecoveryStatuses.RECONNECTING;
            recovery.restoredAt = nowMs;
            recovery.pendingReconnectUserIds = uniqueUserIds.slice();
            recovery.playerReconnects = uniqueUserIds.map(function (userId) {
                return {
                    userId: userId,
                    startedAt: nowMs,
                    deadlineAt: nowMs + Rooms.PLAYER_RECONNECT_LIMIT_MS,
                    reconnected: false,
                    processed: false
                };
            });
            return recovery;
        }
        Rooms.restoreRoomServer = restoreRoomServer;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function markRoomPlayerReconnected(recovery, userId, nowMs) {
            if (recovery.status !== Rooms.RecoveryStatuses.RECONNECTING ||
                !isFinite(nowMs)) {
                return recovery;
            }
            var player = recovery.playerReconnects.filter(function (item) {
                return item.userId === userId;
            })[0];
            if (!player ||
                player.reconnected ||
                nowMs >= player.deadlineAt) {
                return recovery;
            }
            player.reconnected = true;
            recovery.pendingReconnectUserIds =
                recovery.pendingReconnectUserIds.filter(function (pendingUserId) { return pendingUserId !== userId; });
            return recovery;
        }
        Rooms.markRoomPlayerReconnected = markRoomPlayerReconnected;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function getRoomPlayersMissingAfterRecovery(recovery, nowMs) {
            if (recovery.status !== Rooms.RecoveryStatuses.RECONNECTING) {
                return [];
            }
            return recovery.playerReconnects
                .filter(function (player) {
                return (!player.reconnected &&
                    !player.processed &&
                    nowMs >= player.deadlineAt);
            })
                .map(function (player) {
                return player.userId;
            });
        }
        Rooms.getRoomPlayersMissingAfterRecovery = getRoomPlayersMissingAfterRecovery;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function completeRoomRecovery(recovery) {
            if (recovery.status !== Rooms.RecoveryStatuses.RECONNECTING ||
                recovery.pendingReconnectUserIds.length > 0 ||
                recovery.playerReconnects.some(function (player) {
                    return !player.reconnected && !player.processed;
                })) {
                return recovery;
            }
            recovery.status = Rooms.RecoveryStatuses.NORMAL;
            recovery.outageStartedAt = null;
            recovery.outageDeadlineAt = null;
            recovery.restoredAt = null;
            recovery.pendingReconnectUserIds = [];
            recovery.playerReconnects = [];
            return recovery;
        }
        Rooms.completeRoomRecovery = completeRoomRecovery;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function markRoomPlayersProcessedAfterRecovery(recovery, processedUserIds, nowMs) {
            if (recovery.status !== Rooms.RecoveryStatuses.RECONNECTING) {
                return recovery;
            }
            recovery.playerReconnects = recovery.playerReconnects.map(function (player) {
                if (processedUserIds.indexOf(player.userId) === -1 ||
                    player.reconnected ||
                    player.processed ||
                    !isFinite(nowMs) ||
                    nowMs < player.deadlineAt) {
                    return player;
                }
                return {
                    userId: player.userId,
                    startedAt: player.startedAt,
                    deadlineAt: player.deadlineAt,
                    reconnected: false,
                    processed: true
                };
            });
            recovery.pendingReconnectUserIds =
                recovery.pendingReconnectUserIds.filter(function (userId) {
                    var player = recovery.playerReconnects.filter(function (item) {
                        return item.userId === userId;
                    })[0];
                    return !!player && !player.reconnected && !player.processed;
                });
            return recovery;
        }
        Rooms.markRoomPlayersProcessedAfterRecovery = markRoomPlayersProcessedAfterRecovery;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function canChangeGodAssignments(role, gameStarted) {
            return gameStarted === false && Rooms.canManageGods(role);
        }
        Rooms.canChangeGodAssignments = canChangeGodAssignments;
        function canChangeRoomTimeSettings(nk, userId, state, groupLeaderId, groupDeputyId) {
            return MafiaRoyale.Rooms.canManageRoomWithGroupMembership(nk, userId, state, groupLeaderId, groupDeputyId);
        }
        Rooms.canChangeRoomTimeSettings = canChangeRoomTimeSettings;
        function canStartGame(godSlot) {
            return godSlot === Rooms.GodSlots.GOD_ONE;
        }
        Rooms.canStartGame = canStartGame;
        function canStartGameWithSpecialSeats(godSlot, specialSeatCount) {
            return godSlot === Rooms.GodSlots.GOD_ONE &&
                specialSeatCount === 0;
        }
        Rooms.canStartGameWithSpecialSeats = canStartGameWithSpecialSeats;
        function canUseGodPowers(godSlot) {
            return godSlot === Rooms.GodSlots.GOD_ONE || godSlot === Rooms.GodSlots.GOD_TWO;
        }
        Rooms.canUseGodPowers = canUseGodPowers;
        function canKickGod(role, gameStarted) {
            return gameStarted === false && Rooms.canManageGods(role);
        }
        Rooms.canKickGod = canKickGod;
        function canPromoteGodTwo(role, gameStarted) {
            return gameStarted === false && Rooms.canManageGods(role);
        }
        Rooms.canPromoteGodTwo = canPromoteGodTwo;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function canStartRoomGame(state) {
            return state.gameStatus === Rooms.GameStatuses.WAITING &&
                state.godOneUserId !== null &&
                state.specialSeats.length === 0 &&
                state.players.length <= state.capacity;
        }
        Rooms.canStartRoomGame = canStartRoomGame;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.ScenarioPhaseTypes = {
            INTRO_DAY: "intro_day",
            DAY: "day",
            INTRO_NIGHT: "intro_night",
            NIGHT: "night",
            VOTING: "voting",
            DEFENSE: "defense",
            LAST_WILL: "last_will",
            CHAOS_DAY: "chaos_day",
            PRISON: "prison",
            CUSTOM: "custom"
        };
        Rooms.ScenarioDisconnectPolicies = {
            DAY: "day",
            NIGHT: "night",
            NONE: "none"
        };
        Rooms.ScenarioRuntimeStatuses = {
            RUNNING: "running",
            COMPLETED: "completed"
        };
        function validateScenario(scenario) {
            if (!scenario ||
                !isValidScenarioIdentifier(scenario.id) ||
                !isValidScenarioName(scenario.name) ||
                typeof scenario.version !== "number" ||
                Math.floor(scenario.version) !== scenario.version ||
                scenario.version < 1 ||
                !isValidScenarioIdentifier(scenario.startPhaseId) ||
                !Array.isArray(scenario.endPhaseIds) ||
                scenario.endPhaseIds.length === 0 ||
                !Array.isArray(scenario.phases) ||
                scenario.phases.length === 0) {
                return false;
            }
            var phaseIds = [];
            var transitionIds = [];
            for (var i = 0; i < scenario.phases.length; i++) {
                var phase = scenario.phases[i];
                if (!phase ||
                    !isValidScenarioIdentifier(phase.id) ||
                    !isValidScenarioPhaseType(phase.type) ||
                    !isValidScenarioDurationSettingKey(phase.durationSettingKey) ||
                    !isValidScenarioDisconnectPolicy(phase.disconnectPolicy) ||
                    !Array.isArray(phase.transitions) ||
                    !Array.isArray(phase.allowedActions) ||
                    typeof phase.revealTeammates !== "boolean" ||
                    typeof phase.allowVoting !== "boolean" ||
                    typeof phase.mafiaTeamVisibility !== "boolean" ||
                    phaseIds.indexOf(phase.id) !== -1) {
                    return false;
                }
                phaseIds.push(phase.id);
                var actionIds = [];
                for (var actionIndex = 0; actionIndex < phase.allowedActions.length; actionIndex++) {
                    var actionId = phase.allowedActions[actionIndex];
                    if (!isValidScenarioIdentifier(actionId) ||
                        actionIds.indexOf(actionId) !== -1) {
                        return false;
                    }
                    actionIds.push(actionId);
                }
                for (var transitionIndex = 0; transitionIndex < phase.transitions.length; transitionIndex++) {
                    var transition = phase.transitions[transitionIndex];
                    if (!transition ||
                        !isValidScenarioIdentifier(transition.id) ||
                        !isValidScenarioIdentifier(transition.targetPhaseId) ||
                        !isValidScenarioTransitionCondition(transition.condition) ||
                        transitionIds.indexOf(transition.id) !== -1) {
                        return false;
                    }
                    transitionIds.push(transition.id);
                }
            }
            if (phaseIds.indexOf(scenario.startPhaseId) === -1) {
                return false;
            }
            var endPhaseIdsSeen = [];
            for (var endIndex = 0; endIndex < scenario.endPhaseIds.length; endIndex++) {
                var endPhaseId = scenario.endPhaseIds[endIndex];
                if (!isValidScenarioIdentifier(endPhaseId) ||
                    phaseIds.indexOf(endPhaseId) === -1 ||
                    endPhaseIdsSeen.indexOf(endPhaseId) !== -1) {
                    return false;
                }
                endPhaseIdsSeen.push(endPhaseId);
            }
            for (var phaseIndex = 0; phaseIndex < scenario.phases.length; phaseIndex++) {
                var currentPhase = scenario.phases[phaseIndex];
                var isEndPhase = endPhaseIdsSeen.indexOf(currentPhase.id) !== -1;
                if (isEndPhase && currentPhase.transitions.length !== 0) {
                    return false;
                }
                if (!isEndPhase && currentPhase.transitions.length === 0) {
                    return false;
                }
                for (var edgeIndex = 0; edgeIndex < currentPhase.transitions.length; edgeIndex++) {
                    if (phaseIds.indexOf(currentPhase.transitions[edgeIndex].targetPhaseId) === -1) {
                        return false;
                    }
                }
            }
            var reachablePhaseIds = [scenario.startPhaseId];
            var changed = true;
            while (changed) {
                changed = false;
                for (var reachableIndex = 0; reachableIndex < scenario.phases.length; reachableIndex++) {
                    var reachablePhase = scenario.phases[reachableIndex];
                    if (reachablePhaseIds.indexOf(reachablePhase.id) === -1) {
                        continue;
                    }
                    for (var reachableEdgeIndex = 0; reachableEdgeIndex < reachablePhase.transitions.length; reachableEdgeIndex++) {
                        var reachableTarget = reachablePhase.transitions[reachableEdgeIndex].targetPhaseId;
                        if (reachablePhaseIds.indexOf(reachableTarget) === -1) {
                            reachablePhaseIds.push(reachableTarget);
                            changed = true;
                        }
                    }
                }
            }
            if (reachablePhaseIds.length !== scenario.phases.length) {
                return false;
            }
            var canReachEndIds = endPhaseIdsSeen.slice();
            changed = true;
            while (changed) {
                changed = false;
                for (var reverseIndex = 0; reverseIndex < scenario.phases.length; reverseIndex++) {
                    var reversePhase = scenario.phases[reverseIndex];
                    if (canReachEndIds.indexOf(reversePhase.id) !== -1) {
                        continue;
                    }
                    for (var reverseEdgeIndex = 0; reverseEdgeIndex < reversePhase.transitions.length; reverseEdgeIndex++) {
                        if (canReachEndIds.indexOf(reversePhase.transitions[reverseEdgeIndex].targetPhaseId) !== -1) {
                            canReachEndIds.push(reversePhase.id);
                            changed = true;
                            break;
                        }
                    }
                }
            }
            return canReachEndIds.length === scenario.phases.length;
        }
        Rooms.validateScenario = validateScenario;
        var scenarioCatalog = [];
        function registerScenario(scenario) {
            if (!validateScenario(scenario)) {
                throw new Error("Invalid scenario definition");
            }
            for (var i = 0; i < scenarioCatalog.length; i++) {
                if (scenarioCatalog[i].id === scenario.id) {
                    throw new Error("Scenario ID is already registered");
                }
            }
            scenarioCatalog.push(JSON.parse(JSON.stringify(scenario)));
        }
        Rooms.registerScenario = registerScenario;
        function listAvailableScenarios() {
            return JSON.parse(JSON.stringify(scenarioCatalog));
        }
        Rooms.listAvailableScenarios = listAvailableScenarios;
        function getScenarioById(scenarioId) {
            for (var i = 0; i < scenarioCatalog.length; i++) {
                if (scenarioCatalog[i].id === scenarioId) {
                    return JSON.parse(JSON.stringify(scenarioCatalog[i]));
                }
            }
            return null;
        }
        Rooms.getScenarioById = getScenarioById;
        function isValidScenarioPhaseType(type) {
            return type === Rooms.ScenarioPhaseTypes.INTRO_DAY ||
                type === Rooms.ScenarioPhaseTypes.DAY ||
                type === Rooms.ScenarioPhaseTypes.INTRO_NIGHT ||
                type === Rooms.ScenarioPhaseTypes.NIGHT ||
                type === Rooms.ScenarioPhaseTypes.VOTING ||
                type === Rooms.ScenarioPhaseTypes.DEFENSE ||
                type === Rooms.ScenarioPhaseTypes.LAST_WILL ||
                type === Rooms.ScenarioPhaseTypes.CHAOS_DAY ||
                type === Rooms.ScenarioPhaseTypes.PRISON ||
                type === Rooms.ScenarioPhaseTypes.CUSTOM;
        }
        Rooms.isValidScenarioPhaseType = isValidScenarioPhaseType;
        function isValidScenarioDisconnectPolicy(policy) {
            return policy === Rooms.ScenarioDisconnectPolicies.DAY ||
                policy === Rooms.ScenarioDisconnectPolicies.NIGHT ||
                policy === Rooms.ScenarioDisconnectPolicies.NONE;
        }
        Rooms.isValidScenarioDisconnectPolicy = isValidScenarioDisconnectPolicy;
        function isValidScenarioTransitionCondition(condition) {
            if (!condition ||
                !isValidScenarioIdentifier(condition.type)) {
                return false;
            }
            if (typeof condition.value === "undefined") {
                return true;
            }
            return typeof condition.value === "string" ||
                typeof condition.value === "number" && isFinite(condition.value) ||
                typeof condition.value === "boolean";
        }
        Rooms.isValidScenarioTransitionCondition = isValidScenarioTransitionCondition;
        function isValidScenarioDurationSettingKey(key) {
            return key === null ||
                key === "introDaySeconds" ||
                key === "daySeconds" ||
                key === "citizenNightSeconds" ||
                key === "mafiaNightSeconds" ||
                key === "chaosDaySeconds" ||
                key === "defenseSeconds" ||
                key === "lastWillSeconds";
        }
        function isValidScenarioIdentifier(value) {
            return typeof value === "string" &&
                /^[a-z][a-z0-9_]{0,39}$/.test(value);
        }
        function isValidScenarioName(value) {
            return typeof value === "string" &&
                value.trim().length > 0 &&
                value.length <= 80;
        }
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.RoomLightingModes = {
            DAY: "day",
            DUSK: "dusk"
        };
        function isValidRoomLightingMode(mode) {
            return mode === Rooms.RoomLightingModes.DAY ||
                mode === Rooms.RoomLightingModes.DUSK;
        }
        Rooms.isValidRoomLightingMode = isValidRoomLightingMode;
        function updateRoomLighting(currentMode, newMode) {
            if (!isValidRoomLightingMode(newMode)) {
                return null;
            }
            return newMode;
        }
        Rooms.updateRoomLighting = updateRoomLighting;
        Rooms.RoomTimeLimits = {
            INTRO_DAY: { min: 30, max: 200 },
            DAY: { min: 30, max: 200 },
            CITIZEN_NIGHT: { min: 30, max: 200 },
            MAFIA_NIGHT: { min: 30, max: 200 },
            CHAOS_DAY: { min: 90, max: 200 },
            DEFENSE: { min: 30, max: 200 },
            LAST_WILL: { min: 30, max: 200 }
        };
        function createDefaultRoomTimeSettings() {
            return {
                introDaySeconds: 30,
                daySeconds: 30,
                citizenNightSeconds: 30,
                mafiaNightSeconds: 30,
                chaosDaySeconds: 90,
                defenseSeconds: 30,
                lastWillSeconds: 30
            };
        }
        Rooms.createDefaultRoomTimeSettings = createDefaultRoomTimeSettings;
        function isValidRoomTimeSettings(settings) {
            if (!settings) {
                return false;
            }
            return (isWithinTimeLimit(settings.introDaySeconds, Rooms.RoomTimeLimits.INTRO_DAY) &&
                isWithinTimeLimit(settings.daySeconds, Rooms.RoomTimeLimits.DAY) &&
                isWithinTimeLimit(settings.citizenNightSeconds, Rooms.RoomTimeLimits.CITIZEN_NIGHT) &&
                isWithinTimeLimit(settings.mafiaNightSeconds, Rooms.RoomTimeLimits.MAFIA_NIGHT) &&
                isWithinTimeLimit(settings.chaosDaySeconds, Rooms.RoomTimeLimits.CHAOS_DAY) &&
                isWithinTimeLimit(settings.defenseSeconds, Rooms.RoomTimeLimits.DEFENSE) &&
                isWithinTimeLimit(settings.lastWillSeconds, Rooms.RoomTimeLimits.LAST_WILL));
        }
        Rooms.isValidRoomTimeSettings = isValidRoomTimeSettings;
        function updateRoomTimeSetting(current, setting, value) {
            if (!current || !isValidRoomTimeSetting(setting, value)) {
                return null;
            }
            var updated = {
                introDaySeconds: current.introDaySeconds,
                daySeconds: current.daySeconds,
                citizenNightSeconds: current.citizenNightSeconds,
                mafiaNightSeconds: current.mafiaNightSeconds,
                chaosDaySeconds: current.chaosDaySeconds,
                defenseSeconds: current.defenseSeconds,
                lastWillSeconds: current.lastWillSeconds
            };
            switch (setting) {
                case "introDaySeconds":
                    updated.introDaySeconds = value;
                    break;
                case "daySeconds":
                    updated.daySeconds = value;
                    break;
                case "citizenNightSeconds":
                    updated.citizenNightSeconds = value;
                    break;
                case "mafiaNightSeconds":
                    updated.mafiaNightSeconds = value;
                    break;
                case "chaosDaySeconds":
                    updated.chaosDaySeconds = value;
                    break;
                case "defenseSeconds":
                    updated.defenseSeconds = value;
                    break;
                case "lastWillSeconds":
                    updated.lastWillSeconds = value;
                    break;
                default:
                    return null;
            }
            return updated;
        }
        Rooms.updateRoomTimeSetting = updateRoomTimeSetting;
        function isValidRoomTimeSetting(setting, value) {
            switch (setting) {
                case "introDaySeconds":
                    return isWithinTimeLimit(value, Rooms.RoomTimeLimits.INTRO_DAY);
                case "daySeconds":
                    return isWithinTimeLimit(value, Rooms.RoomTimeLimits.DAY);
                case "citizenNightSeconds":
                    return isWithinTimeLimit(value, Rooms.RoomTimeLimits.CITIZEN_NIGHT);
                case "mafiaNightSeconds":
                    return isWithinTimeLimit(value, Rooms.RoomTimeLimits.MAFIA_NIGHT);
                case "chaosDaySeconds":
                    return isWithinTimeLimit(value, Rooms.RoomTimeLimits.CHAOS_DAY);
                case "defenseSeconds":
                    return isWithinTimeLimit(value, Rooms.RoomTimeLimits.DEFENSE);
                case "lastWillSeconds":
                    return isWithinTimeLimit(value, Rooms.RoomTimeLimits.LAST_WILL);
                default:
                    return false;
            }
        }
        Rooms.isValidRoomTimeSetting = isValidRoomTimeSetting;
        function isWithinTimeLimit(value, limits) {
            return typeof value === "number" &&
                value % 1 === 0 &&
                value >= limits.min &&
                value <= limits.max;
        }
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.GameStatuses = {
            WAITING: "waiting",
            IN_PROGRESS: "in_progress",
            FINISHED: "finished"
        };
        Rooms.RoomLockModes = {
            OPEN: "open",
            CLOSED: "closed",
            PASSWORD: "password"
        };
        function hashArrayBufferToHex(buffer) {
            var bytes = new Uint8Array(buffer);
            var result = "";
            for (var i = 0; i < bytes.length; i++) {
                var hex = bytes[i].toString(16);
                result += hex.length === 1 ? "0" + hex : hex;
            }
            return result;
        }
        function createRoomPasswordCredentials(nk, env, password) {
            var secret = env["MAFIA_ROOM_SECRET"];
            if (typeof secret !== "string" || secret.length < 32) {
                throw new Error("Room password secret is not configured");
            }
            var salt = nk.uuidv4();
            var hash = nk.hmacSha256Hash(salt + ":" + password, secret);
            return {
                passwordHash: hashArrayBufferToHex(hash),
                passwordSalt: salt
            };
        }
        Rooms.createRoomPasswordCredentials = createRoomPasswordCredentials;
        function verifyRoomPassword(nk, env, password, salt, expectedHash) {
            var secret = env["MAFIA_ROOM_SECRET"];
            if (typeof secret !== "string" ||
                secret.length < 32 ||
                typeof password !== "string" ||
                typeof salt !== "string" ||
                typeof expectedHash !== "string") {
                return false;
            }
            var actualHash = hashArrayBufferToHex(nk.hmacSha256Hash(salt + ":" + password, secret));
            var difference = actualHash.length ^ expectedHash.length;
            var maxLength = Math.max(actualHash.length, expectedHash.length);
            for (var i = 0; i < maxLength; i++) {
                var actualCode = i < actualHash.length ? actualHash.charCodeAt(i) : 0;
                var expectedCode = i < expectedHash.length ? expectedHash.charCodeAt(i) : 0;
                difference |= actualCode ^ expectedCode;
            }
            return difference === 0;
        }
        Rooms.verifyRoomPassword = verifyRoomPassword;
        Rooms.RecoveryStatuses = {
            NORMAL: "normal",
            SERVER_OUTAGE: "server_outage",
            RECONNECTING: "reconnecting",
            ABORTED: "aborted"
        };
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function createRoomRecoveryState() {
            return {
                status: Rooms.RecoveryStatuses.NORMAL,
                outageStartedAt: null,
                outageDeadlineAt: null,
                restoredAt: null,
                pendingReconnectUserIds: [],
                playerReconnects: []
            };
        }
        Rooms.createRoomRecoveryState = createRoomRecoveryState;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.RoomStorage = {
            COLLECTION: "mafia_royale_rooms",
            REGISTRY_KEY: "active_rooms",
            SCHEMA_VERSION: 1,
            SNAPSHOT_INTERVAL_MS: 30 * 1000
        };
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function saveRoomSnapshot(nk, snapshot, version) {
            if (!snapshot.roomId ||
                !snapshot.matchId ||
                !snapshot.roomOwnerId ||
                !snapshot.state ||
                snapshot.state.roomId !== snapshot.roomId ||
                !snapshot.state.groupId ||
                snapshot.schemaVersion !== Rooms.RoomStorage.SCHEMA_VERSION ||
                typeof snapshot.savedAt !== "number" ||
                !isFinite(snapshot.savedAt)) {
                throw new Error("Invalid room snapshot");
            }
            if (version !== "*" && (!version || version.length === 0)) {
                throw new Error("Invalid room storage version");
            }
            var acknowledgements = nk.storageWrite([{
                    collection: Rooms.RoomStorage.COLLECTION,
                    key: snapshot.roomId,
                    userId: "",
                    value: {
                        roomId: snapshot.roomId,
                        matchId: snapshot.matchId,
                        roomOwnerId: snapshot.roomOwnerId,
                        savedAt: snapshot.savedAt,
                        schemaVersion: snapshot.schemaVersion,
                        state: snapshot.state
                    },
                    version: version,
                    permissionRead: 0,
                    permissionWrite: 0
                }]);
            if (!acknowledgements ||
                acknowledgements.length !== 1 ||
                typeof acknowledgements[0].version !== "string" ||
                acknowledgements[0].version.length === 0) {
                throw new Error("Room snapshot storage write failed");
            }
            return acknowledgements[0].version;
        }
        Rooms.saveRoomSnapshot = saveRoomSnapshot;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function loadRoomSnapshot(nk, roomId) {
            if (!roomId) {
                throw new Error("Invalid room ID");
            }
            var objects = nk.storageRead([{
                    collection: Rooms.RoomStorage.COLLECTION,
                    key: roomId,
                    userId: ""
                }]);
            if (!objects || objects.length === 0) {
                return null;
            }
            var stored = objects[0];
            var value = stored.value;
            if (value && value.state && typeof value.state === "object") {
                if (typeof value.state.roomName !== "string" ||
                    value.state.roomName.length === 0) {
                    value.state.roomName = "اتاق قدیمی";
                }
                if (typeof value.state.capacity !== "number" ||
                    Math.floor(value.state.capacity) !== value.state.capacity ||
                    value.state.capacity < 6 ||
                    value.state.capacity > Rooms.Limits.MAX_PLAYERS) {
                    value.state.capacity = Rooms.Limits.MAX_PLAYERS;
                }
                if (typeof value.state.selectedScenario === "undefined") {
                    value.state.selectedScenario = null;
                }
                if (typeof value.state.scenarioRuntime === "undefined") {
                    value.state.scenarioRuntime = null;
                }
                if (typeof value.state.recovery === "undefined" || value.state.recovery === null) {
                    value.state.recovery = Rooms.createRoomRecoveryState();
                }
                if (typeof value.state.godOneDisconnectedAt === "undefined") {
                    value.state.godOneDisconnectedAt = null;
                }
                if (typeof value.state.godTwoDisconnectedAt === "undefined") {
                    value.state.godTwoDisconnectedAt = null;
                }
                if (typeof value.state.godOnePlayer === "undefined") {
                    value.state.godOnePlayer = null;
                }
                if (typeof value.state.godTwoPlayer === "undefined") {
                    value.state.godTwoPlayer = null;
                }
                if (typeof value.state.deleteRequested === "undefined") {
                    value.state.deleteRequested = false;
                }
                if (typeof value.state.snapshotMatchIdPending === "undefined") {
                    value.state.snapshotMatchIdPending = false;
                }
                if (typeof value.state.lockMode === "undefined") {
                    value.state.lockMode = Rooms.RoomLockModes.OPEN;
                }
                if (typeof value.state.passwordHash === "undefined") {
                    value.state.passwordHash = null;
                }
                if (typeof value.state.passwordSalt === "undefined") {
                    value.state.passwordSalt = null;
                }
                if (!Array.isArray(value.state.joinAuthorizations)) {
                    value.state.joinAuthorizations = [];
                }
                if (!Array.isArray(value.state.bannedPlayerIds)) {
                    value.state.bannedPlayerIds = [];
                }
                if (!Array.isArray(value.state.kickedPlayerIds)) {
                    value.state.kickedPlayerIds = [];
                }
                if (typeof value.state.newJoinsBlocked !== "boolean") {
                    value.state.newJoinsBlocked = false;
                }
                if (Array.isArray(value.state.players)) {
                    for (var i = 0; i < value.state.players.length; i++) {
                        if (typeof value.state.players[i].waitingDisconnectedAt === "undefined") {
                            value.state.players[i].waitingDisconnectedAt = null;
                        }
                        if (!value.state.players[i].disconnectState ||
                            typeof value.state.players[i].disconnectState !== "object") {
                            value.state.players[i].disconnectState = Rooms.createDisconnectState();
                        }
                        else {
                            var disconnectState = value.state.players[i].disconnectState;
                            if (typeof disconnectState.dayDisconnectedSince === "undefined")
                                disconnectState.dayDisconnectedSince = null;
                            if (typeof disconnectState.disconnectPhase === "undefined")
                                disconnectState.disconnectPhase = null;
                            if (typeof disconnectState.dayDisconnectedTotalMs === "undefined")
                                disconnectState.dayDisconnectedTotalMs = 0;
                            if (typeof disconnectState.nightDisconnectedSince === "undefined")
                                disconnectState.nightDisconnectedSince = null;
                            if (typeof disconnectState.disconnected === "undefined")
                                disconnectState.disconnected = false;
                            if (typeof disconnectState.disconnectKilled === "undefined")
                                disconnectState.disconnectKilled = false;
                            if (typeof disconnectState.disconnectHistoryRecorded === "undefined")
                                disconnectState.disconnectHistoryRecorded = false;
                        }
                    }
                }
                if (Array.isArray(value.state.specialSeats)) {
                    for (var j = 0; j < value.state.specialSeats.length; j++) {
                        if (typeof value.state.specialSeats[j].disconnectedAt === "undefined") {
                            value.state.specialSeats[j].disconnectedAt = null;
                        }
                    }
                }
                if (Array.isArray(value.state.ghostObservers)) {
                    for (var k = 0; k < value.state.ghostObservers.length; k++) {
                        if (typeof value.state.ghostObservers[k].disconnectedAt === "undefined") {
                            value.state.ghostObservers[k].disconnectedAt = null;
                        }
                    }
                }
            }
            if (value.roomId !== roomId ||
                typeof value.matchId !== "string" ||
                value.matchId.length === 0 ||
                typeof value.roomOwnerId !== "string" ||
                value.roomOwnerId.length === 0 ||
                typeof value.savedAt !== "number" ||
                !isFinite(value.savedAt) ||
                value.schemaVersion !== Rooms.RoomStorage.SCHEMA_VERSION ||
                !value.state ||
                value.state.roomId !== roomId ||
                typeof value.state.roomName !== "string" ||
                value.state.roomName.length === 0 ||
                typeof value.state.capacity !== "number" ||
                Math.floor(value.state.capacity) !== value.state.capacity ||
                value.state.capacity < 6 ||
                value.state.capacity > Rooms.Limits.MAX_PLAYERS ||
                typeof value.state.groupId !== "string" ||
                value.state.groupId.length === 0 ||
                value.state.roomOwnerId !== value.roomOwnerId ||
                typeof stored.version !== "string" ||
                stored.version.length === 0) {
                throw new Error("Invalid stored room snapshot");
            }
            value.state.snapshotVersion = stored.version;
            value.state.lastSnapshotAt = value.savedAt;
            return {
                snapshot: {
                    roomId: value.roomId,
                    matchId: value.matchId,
                    roomOwnerId: value.roomOwnerId,
                    savedAt: value.savedAt,
                    schemaVersion: value.schemaVersion,
                    state: value.state
                },
                version: stored.version
            };
        }
        Rooms.loadRoomSnapshot = loadRoomSnapshot;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function loadActiveRoomRegistry(nk) {
            var objects = nk.storageRead([{
                    collection: Rooms.RoomStorage.COLLECTION,
                    key: Rooms.RoomStorage.REGISTRY_KEY,
                    userId: ""
                }]);
            if (!objects || objects.length === 0) {
                return null;
            }
            var stored = objects[0];
            var value = stored.value;
            if (!Array.isArray(value.roomIds) ||
                value.roomIds.some(function (id) {
                    return typeof id !== "string" || id.length === 0;
                }) ||
                value.schemaVersion !== Rooms.RoomStorage.SCHEMA_VERSION ||
                typeof value.updatedAt !== "number" ||
                !isFinite(value.updatedAt) ||
                typeof stored.version !== "string" ||
                stored.version.length === 0) {
                throw new Error("Invalid active room registry");
            }
            return {
                registry: {
                    roomIds: value.roomIds.slice(),
                    schemaVersion: value.schemaVersion,
                    updatedAt: value.updatedAt
                },
                version: stored.version
            };
        }
        Rooms.loadActiveRoomRegistry = loadActiveRoomRegistry;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function addRoomToRegistry(nk, roomId, nowMs) {
            if (!roomId || !isFinite(nowMs)) {
                throw new Error("Invalid room registry update");
            }
            for (var attempt = 0; attempt < 5; attempt++) {
                var stored = Rooms.loadActiveRoomRegistry(nk);
                var roomIds = stored ? stored.registry.roomIds.slice() : [];
                if (roomIds.indexOf(roomId) !== -1) {
                    return stored ? stored.version : "";
                }
                roomIds.push(roomId);
                try {
                    var acknowledgements = nk.storageWrite([{
                            collection: Rooms.RoomStorage.COLLECTION,
                            key: Rooms.RoomStorage.REGISTRY_KEY,
                            userId: "",
                            value: {
                                roomIds: roomIds,
                                schemaVersion: Rooms.RoomStorage.SCHEMA_VERSION,
                                updatedAt: nowMs
                            },
                            version: stored ? stored.version : "*",
                            permissionRead: 0,
                            permissionWrite: 0
                        }]);
                    if (acknowledgements &&
                        acknowledgements.length === 1 &&
                        acknowledgements[0].version) {
                        return acknowledgements[0].version;
                    }
                }
                catch (error) {
                    if (attempt === 4) {
                        throw new Error("Active room registry update failed after retries");
                    }
                }
            }
            throw new Error("Active room registry update failed after retries");
        }
        Rooms.addRoomToRegistry = addRoomToRegistry;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function removeRoomFromRegistry(nk, roomId, nowMs) {
            if (!roomId || !isFinite(nowMs)) {
                throw new Error("Invalid room registry update");
            }
            for (var attempt = 0; attempt < 5; attempt++) {
                var stored = Rooms.loadActiveRoomRegistry(nk);
                if (stored === null) {
                    return "";
                }
                var roomIds = stored.registry.roomIds.filter(function (id) {
                    return id !== roomId;
                });
                if (roomIds.length === stored.registry.roomIds.length) {
                    return stored.version;
                }
                try {
                    var acknowledgements = nk.storageWrite([{
                            collection: Rooms.RoomStorage.COLLECTION,
                            key: Rooms.RoomStorage.REGISTRY_KEY,
                            userId: "",
                            value: {
                                roomIds: roomIds,
                                schemaVersion: Rooms.RoomStorage.SCHEMA_VERSION,
                                updatedAt: nowMs
                            },
                            version: stored.version,
                            permissionRead: 0,
                            permissionWrite: 0
                        }]);
                    if (acknowledgements &&
                        acknowledgements.length === 1 &&
                        acknowledgements[0].version) {
                        return acknowledgements[0].version;
                    }
                }
                catch (error) {
                    if (attempt === 4) {
                        throw new Error("Active room registry removal failed after retries");
                    }
                }
            }
            throw new Error("Active room registry removal failed after retries");
        }
        Rooms.removeRoomFromRegistry = removeRoomFromRegistry;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function deleteRoomSnapshot(nk, roomId, version) {
            if (!roomId || !version || version.length === 0) {
                throw new Error("Room ID and storage version are required");
            }
            var existingSnapshot = nk.storageRead([{
                    collection: Rooms.RoomStorage.COLLECTION,
                    key: roomId,
                    userId: ""
                }]);
            if (!existingSnapshot || existingSnapshot.length === 0) {
                return;
            }
            if (existingSnapshot[0].version !== version) {
                throw new Error("Room snapshot version changed before deletion");
            }
            nk.storageDelete([{
                    collection: Rooms.RoomStorage.COLLECTION,
                    key: roomId,
                    userId: "",
                    version: version
                }]);
        }
        Rooms.deleteRoomSnapshot = deleteRoomSnapshot;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function listStoredRoomSnapshots(nk, limit, cursor) {
            if (!isFinite(limit) ||
                Math.floor(limit) !== limit ||
                limit < 1 ||
                limit > 100) {
                throw new Error("Invalid room storage page size");
            }
            var result = nk.storageList("", Rooms.RoomStorage.COLLECTION, limit, cursor, "");
            if (result.objects) {
                result.objects = result.objects.filter(function (object) {
                    return object.key !== Rooms.RoomStorage.REGISTRY_KEY;
                });
            }
            return result;
        }
        Rooms.listStoredRoomSnapshots = listStoredRoomSnapshots;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function saveRoomSnapshotForMatch(nk, state, matchId, nowMs) {
            var previousSnapshotAt = state.lastSnapshotAt;
            state.lastSnapshotAt = nowMs;
            try {
                var newVersion = Rooms.saveRoomSnapshot(nk, {
                    roomId: state.roomId,
                    matchId: matchId,
                    roomOwnerId: state.roomOwnerId,
                    savedAt: nowMs,
                    schemaVersion: Rooms.RoomStorage.SCHEMA_VERSION,
                    state: state
                }, state.snapshotVersion || "*");
                state.snapshotVersion = newVersion;
            }
            catch (error) {
                state.lastSnapshotAt = previousSnapshotAt;
                throw error;
            }
        }
        Rooms.saveRoomSnapshotForMatch = saveRoomSnapshotForMatch;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        Rooms.ROOM_RECOVERY_LOCK_COLLECTION = "mafia_royale_room_recovery_locks";
        Rooms.ROOM_RECOVERY_LOCK_TTL_MS = 30 * 1000;
        function acquireRoomRecoveryLock(nk, roomId, nowMs) {
            if (!roomId ||
                typeof roomId !== "string" ||
                !isFinite(nowMs)) {
                throw new Error("Invalid room recovery lock request");
            }
            var token = nk.uuidv4();
            for (var attempt = 0; attempt < 3; attempt++) {
                var objects = nk.storageRead([{
                        collection: Rooms.ROOM_RECOVERY_LOCK_COLLECTION,
                        key: roomId,
                        userId: ""
                    }]);
                var stored = objects && objects.length > 0
                    ? objects[0]
                    : null;
                var expectedVersion = "*";
                if (stored) {
                    var value = stored.value;
                    if (!value ||
                        value.roomId !== roomId ||
                        typeof value.token !== "string" ||
                        value.token.length === 0 ||
                        typeof value.expiresAt !== "number" ||
                        !isFinite(value.expiresAt) ||
                        typeof stored.version !== "string" ||
                        stored.version.length === 0) {
                        return null;
                    }
                    if (value.expiresAt > nowMs) {
                        return null;
                    }
                    expectedVersion = stored.version;
                }
                try {
                    var acknowledgements = nk.storageWrite([{
                            collection: Rooms.ROOM_RECOVERY_LOCK_COLLECTION,
                            key: roomId,
                            userId: "",
                            value: {
                                roomId: roomId,
                                token: token,
                                expiresAt: nowMs + Rooms.ROOM_RECOVERY_LOCK_TTL_MS
                            },
                            version: expectedVersion,
                            permissionRead: 0,
                            permissionWrite: 0
                        }]);
                    if (acknowledgements &&
                        acknowledgements.length === 1 &&
                        typeof acknowledgements[0].version === "string" &&
                        acknowledgements[0].version.length > 0) {
                        return {
                            roomId: roomId,
                            token: token,
                            version: acknowledgements[0].version
                        };
                    }
                }
                catch (error) {
                    // Retry after a storage version conflict.
                }
            }
            return null;
        }
        Rooms.acquireRoomRecoveryLock = acquireRoomRecoveryLock;
        function releaseRoomRecoveryLock(nk, lock) {
            if (!lock || !lock.roomId || !lock.token || !lock.version) {
                return;
            }
            var objects = nk.storageRead([{
                    collection: Rooms.ROOM_RECOVERY_LOCK_COLLECTION,
                    key: lock.roomId,
                    userId: ""
                }]);
            if (!objects || objects.length === 0) {
                return;
            }
            var stored = objects[0];
            var value = stored.value;
            if (!value ||
                value.token !== lock.token ||
                stored.version !== lock.version) {
                return;
            }
            nk.storageDelete([{
                    collection: Rooms.ROOM_RECOVERY_LOCK_COLLECTION,
                    key: lock.roomId,
                    userId: "",
                    version: lock.version
                }]);
        }
        Rooms.releaseRoomRecoveryLock = releaseRoomRecoveryLock;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Rooms;
    (function (Rooms) {
        function createRoomManagementResult(ok, action, message, data) {
            var result = {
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
        Rooms.createRoomManagementResult = createRoomManagementResult;
        function authorizeRoomManagement(request, context) {
            if (!request || !context || !request.actorId) {
                return false;
            }
            return Rooms.canManageRoomWithGroupMembership(context.nk, request.actorId, context.state, context.groupLeaderId, context.groupDeputyId);
        }
        Rooms.authorizeRoomManagement = authorizeRoomManagement;
        function saveRoomManagementChanges(context) {
            if (!context || !context.nk || !context.state ||
                !context.matchId) {
                throw new Error("Invalid room management save context");
            }
            Rooms.saveRoomSnapshotForMatch(context.nk, context.state, context.matchId, context.nowMs);
        }
        Rooms.saveRoomManagementChanges = saveRoomManagementChanges;
        function executeRoomManagement(request, context, handler) {
            if (!authorizeRoomManagement(request, context)) {
                throw new Error("Room management permission denied");
            }
            if (context.state.gameStatus !== Rooms.GameStatuses.WAITING) {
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
        Rooms.executeRoomManagement = executeRoomManagement;
    })(Rooms = MafiaRoyale.Rooms || (MafiaRoyale.Rooms = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Shared;
    (function (Shared) {
        function registerRpcHandlers(initializer, handlers) {
            for (var i = 0; i < handlers.length; i++) {
                initializer.registerRpc(handlers[i].id, handlers[i].handler);
            }
        }
        Shared.registerRpcHandlers = registerRpcHandlers;
    })(Shared = MafiaRoyale.Shared || (MafiaRoyale.Shared = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Wallet;
    (function (Wallet) {
        var COLLECTION = "mafia_royale_coin_wallets";
        var SCHEMA_VERSION = 1;
        var MAX_SAFE_INTEGER = 9007199254740991;
        function isValidAmount(value) {
            return (typeof value === "number" &&
                isFinite(value) &&
                Math.floor(value) === value &&
                value >= 0 &&
                value <= MAX_SAFE_INTEGER);
        }
        function validateWallet(wallet, userId) {
            if (wallet === null ||
                typeof wallet !== "object" ||
                wallet.userId !== userId ||
                wallet.schemaVersion !== SCHEMA_VERSION ||
                !isValidAmount(wallet.personalCoins) ||
                !isValidAmount(wallet.giftCoins) ||
                !isValidAmount(wallet.totalGems) ||
                wallet.personalCoins > MAX_SAFE_INTEGER - wallet.giftCoins) {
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
        function readStoredWallet(nk, userId) {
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
        function createWallet(nk, userId) {
            if (!userId) {
                throw new Error("User ID is required");
            }
            var wallet = {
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
            }
            catch (error) {
                var existing = readStoredWallet(nk, userId);
                if (existing !== null) {
                    return existing.wallet;
                }
                throw new Error("Wallet creation failed");
            }
        }
        Wallet.createWallet = createWallet;
        function getWallet(nk, userId) {
            if (!userId) {
                throw new Error("User ID is required");
            }
            var stored = readStoredWallet(nk, userId);
            if (stored !== null) {
                return stored.wallet;
            }
            return createWallet(nk, userId);
        }
        Wallet.getWallet = getWallet;
    })(Wallet = MafiaRoyale.Wallet || (MafiaRoyale.Wallet = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var Finance;
    (function (Finance) {
        var WALLET_COLLECTION = "mafia_royale_coin_wallets";
        var OPERATION_COLLECTION = "mafia_royale_financial_operations";
        var LOCK_COLLECTION = "mafia_royale_wallet_locks";
        var SCHEMA_VERSION = 1;
        var MAX_SAFE_INTEGER = 9007199254740991;
        var LOCK_LEASE_MS = 30000;
        var LOCK_RENEW_BEFORE_MS = 10000;
        var MAX_LOCK_LIFETIME_MS = 120000;
        function validAmount(value) {
            return typeof value === "number" &&
                isFinite(value) &&
                Math.floor(value) === value &&
                value >= 0 &&
                value <= MAX_SAFE_INTEGER;
        }
        function validateIdentity(userId, operationId) {
            if (typeof userId !== "string" || userId.length === 0) {
                throw new Error("User ID is required");
            }
            if (typeof operationId !== "string" ||
                operationId.length < 8 ||
                operationId.length > 128) {
                throw new Error("Invalid operation ID");
            }
        }
        function readWallet(nk, userId) {
            if (typeof userId !== "string" || userId.length === 0) {
                throw new Error("Invalid wallet userId");
            }
            var objects = nk.storageRead([{
                    collection: WALLET_COLLECTION,
                    key: userId,
                    userId: userId
                }]);
            if (!objects || objects.length === 0) {
                MafiaRoyale.Wallet.getWallet(nk, userId);
                objects = nk.storageRead([{
                        collection: WALLET_COLLECTION,
                        key: userId,
                        userId: userId
                    }]);
            }
            if (!objects || objects.length !== 1) {
                throw new Error("Wallet could not be loaded");
            }
            var value = objects[0].value;
            var version = objects[0].version;
            if (value === null ||
                typeof value !== "object" ||
                value.userId !== userId ||
                value.schemaVersion !== SCHEMA_VERSION ||
                !validAmount(value.personalCoins) ||
                !validAmount(value.giftCoins) ||
                !validAmount(value.totalGems) ||
                value.personalCoins > MAX_SAFE_INTEGER - value.giftCoins ||
                typeof version !== "string" ||
                version.length === 0) {
                throw new Error("Invalid wallet data or storage version");
            }
            return {
                value: {
                    userId: userId,
                    personalCoins: value.personalCoins,
                    giftCoins: value.giftCoins,
                    totalGems: value.totalGems,
                    schemaVersion: SCHEMA_VERSION
                },
                version: version
            };
        }
        function validateFinancialOperation(value, userId, operationId) {
            if (!value ||
                typeof value !== "object" ||
                value.userId !== userId ||
                typeof value.operationId !== "string" ||
                value.operationId.length < 8 ||
                value.operationId.length > 128 ||
                (operationId !== undefined && value.operationId !== operationId) ||
                value.schemaVersion !== SCHEMA_VERSION ||
                !validAmount(value.amount) ||
                value.amount <= 0 ||
                (value.kind !== "personal_coins" &&
                    value.kind !== "gift_coins" &&
                    value.kind !== "gems" &&
                    value.kind !== "spend_coins") ||
                (value.status !== "pending" &&
                    value.status !== "unknown" &&
                    value.status !== "fulfilled" &&
                    value.status !== "refunded") ||
                !validAmount(value.giftDebited) ||
                !validAmount(value.personalDebited) ||
                (value.kind === "spend_coins"
                    ? value.giftDebited > MAX_SAFE_INTEGER - value.personalDebited ||
                        value.giftDebited + value.personalDebited !== value.amount
                    : value.giftDebited !== 0 || value.personalDebited !== 0) ||
                typeof value.createdAt !== "number" ||
                !isFinite(value.createdAt) ||
                typeof value.updatedAt !== "number" ||
                !isFinite(value.updatedAt) ||
                value.updatedAt < value.createdAt ||
                (value.status === "refunded"
                    ? typeof value.refundId !== "string" || value.refundId.length === 0
                    : value.refundId !== null)) {
                return false;
            }
            return true;
        }
        function readOperation(nk, userId, operationId) {
            validateIdentity(userId, operationId);
            var objects = nk.storageRead([{
                    collection: OPERATION_COLLECTION,
                    key: operationId,
                    userId: userId
                }]);
            if (!objects || objects.length === 0) {
                return null;
            }
            if (objects.length !== 1) {
                throw new Error("Multiple financial operation records found");
            }
            var value = objects[0].value;
            var version = objects[0].version;
            if (!validateFinancialOperation(value, userId, operationId) ||
                typeof version !== "string" ||
                version.length === 0) {
                throw new Error("Invalid financial operation record");
            }
            return {
                value: value,
                version: version
            };
        }
        function sameRequest(operation, kind, amount) {
            return operation.kind === kind && operation.amount === amount;
        }
        function assertSameRequest(operation, kind, amount) {
            if (!sameRequest(operation, kind, amount)) {
                throw new Error("Operation ID was already used for another request");
            }
        }
        var WalletCore;
        (function (WalletCore) {
            function credit(wallet, kind, amount) {
                if (!wallet ||
                    typeof wallet.userId !== "string" ||
                    wallet.userId.length === 0 ||
                    !validAmount(wallet.personalCoins) ||
                    !validAmount(wallet.giftCoins) ||
                    !validAmount(wallet.totalGems) ||
                    wallet.schemaVersion !== SCHEMA_VERSION) {
                    throw new Error("Invalid wallet balance for credit");
                }
                if (!validAmount(amount) || amount <= 0) {
                    throw new Error("Invalid credit amount");
                }
                if (wallet.personalCoins > MAX_SAFE_INTEGER - wallet.giftCoins) {
                    throw new Error("Wallet coin balance exceeds safe integer limit");
                }
                var updated = {
                    userId: wallet.userId,
                    personalCoins: wallet.personalCoins,
                    giftCoins: wallet.giftCoins,
                    totalGems: wallet.totalGems,
                    schemaVersion: SCHEMA_VERSION
                };
                if (kind === "personal_coins") {
                    if (amount > MAX_SAFE_INTEGER - updated.personalCoins ||
                        amount > MAX_SAFE_INTEGER - updated.personalCoins - updated.giftCoins) {
                        throw new Error("Coin balance limit exceeded");
                    }
                    updated.personalCoins += amount;
                }
                else if (kind === "gift_coins") {
                    if (amount > MAX_SAFE_INTEGER - updated.giftCoins ||
                        amount > MAX_SAFE_INTEGER - updated.personalCoins - updated.giftCoins) {
                        throw new Error("Coin balance limit exceeded");
                    }
                    updated.giftCoins += amount;
                }
                else if (kind === "gems") {
                    if (amount > MAX_SAFE_INTEGER - updated.totalGems) {
                        throw new Error("Gem balance limit exceeded");
                    }
                    updated.totalGems += amount;
                }
                else {
                    throw new Error("Unsupported credit type");
                }
                return updated;
            }
            WalletCore.credit = credit;
            function debitCoins(wallet, amount) {
                if (!wallet ||
                    typeof wallet.userId !== "string" ||
                    wallet.userId.length === 0 ||
                    !validAmount(wallet.giftCoins) ||
                    !validAmount(wallet.personalCoins) ||
                    !validAmount(wallet.totalGems) ||
                    wallet.schemaVersion !== SCHEMA_VERSION) {
                    throw new Error("Invalid wallet balance for debit");
                }
                if (!validAmount(amount) || amount <= 0) {
                    throw new Error("Invalid debit amount");
                }
                if (wallet.giftCoins > MAX_SAFE_INTEGER - wallet.personalCoins) {
                    throw new Error("Wallet coin balance exceeds safe integer limit");
                }
                var totalCoins = wallet.giftCoins + wallet.personalCoins;
                if (amount > totalCoins) {
                    throw new Error("Insufficient coin balance");
                }
                var giftDebited = Math.min(wallet.giftCoins, amount);
                var personalDebited = amount - giftDebited;
                return {
                    wallet: {
                        userId: wallet.userId,
                        personalCoins: wallet.personalCoins - personalDebited,
                        giftCoins: wallet.giftCoins - giftDebited,
                        totalGems: wallet.totalGems,
                        schemaVersion: SCHEMA_VERSION
                    },
                    giftDebited: giftDebited,
                    personalDebited: personalDebited
                };
            }
            WalletCore.debitCoins = debitCoins;
            function refundCoins(wallet, operation) {
                if (!wallet ||
                    typeof wallet.userId !== "string" ||
                    wallet.userId.length === 0 ||
                    wallet.schemaVersion !== SCHEMA_VERSION ||
                    !operation ||
                    operation.kind !== "spend_coins" ||
                    operation.userId !== wallet.userId) {
                    throw new Error("Invalid refund operation identity or type");
                }
                if (!validAmount(operation.amount) ||
                    operation.amount <= 0 ||
                    !validAmount(operation.giftDebited) ||
                    !validAmount(operation.personalDebited) ||
                    operation.giftDebited > MAX_SAFE_INTEGER - operation.personalDebited ||
                    operation.giftDebited + operation.personalDebited !== operation.amount) {
                    throw new Error("Invalid refund breakdown");
                }
                if (!validAmount(wallet.giftCoins) ||
                    !validAmount(wallet.personalCoins) ||
                    !validAmount(wallet.totalGems)) {
                    throw new Error("Invalid wallet balance for refund");
                }
                if (wallet.giftCoins > MAX_SAFE_INTEGER - wallet.personalCoins) {
                    throw new Error("Wallet coin balance exceeds safe integer limit");
                }
                var totalRefund = operation.amount;
                var currentCoins = wallet.giftCoins + wallet.personalCoins;
                if (totalRefund > MAX_SAFE_INTEGER - currentCoins) {
                    throw new Error("Refund would exceed wallet balance limit");
                }
                return {
                    userId: wallet.userId,
                    personalCoins: wallet.personalCoins + operation.personalDebited,
                    giftCoins: wallet.giftCoins + operation.giftDebited,
                    totalGems: wallet.totalGems,
                    schemaVersion: SCHEMA_VERSION
                };
            }
            WalletCore.refundCoins = refundCoins;
        })(WalletCore || (WalletCore = {}));
        var OperationManager;
        (function (OperationManager) {
            function create(userId, operationId, kind, amount, status, giftDebited, personalDebited) {
                var now = Date.now();
                return {
                    operationId: operationId,
                    userId: userId,
                    kind: kind,
                    amount: amount,
                    status: status,
                    giftDebited: giftDebited,
                    personalDebited: personalDebited,
                    createdAt: now,
                    updatedAt: now,
                    refundId: null,
                    schemaVersion: SCHEMA_VERSION
                };
            }
            OperationManager.create = create;
            function updateStatus(operation, status, refundId) {
                return {
                    operationId: operation.operationId,
                    userId: operation.userId,
                    kind: operation.kind,
                    amount: operation.amount,
                    status: status,
                    giftDebited: operation.giftDebited,
                    personalDebited: operation.personalDebited,
                    createdAt: operation.createdAt,
                    updatedAt: Date.now(),
                    refundId: refundId,
                    schemaVersion: SCHEMA_VERSION
                };
            }
            OperationManager.updateStatus = updateStatus;
        })(OperationManager || (OperationManager = {}));
        var IdempotencyManager;
        (function (IdempotencyManager) {
            function find(nk, userId, operationId, kind, amount) {
                var existing = readOperation(nk, userId, operationId);
                if (existing !== null) {
                    assertSameRequest(existing.value, kind, amount);
                }
                return existing;
            }
            IdempotencyManager.find = find;
        })(IdempotencyManager || (IdempotencyManager = {}));
        var AtomicStorageWriter;
        (function (AtomicStorageWriter) {
            function commit(nk, userId, wallet, operation, lock, walletValue, operationValue, createOperation) {
                if (!lock ||
                    !lock.value ||
                    lock.value.userId !== userId ||
                    typeof lock.value.token !== "string" ||
                    lock.value.token.length === 0 ||
                    typeof lock.version !== "string" ||
                    lock.version.length === 0) {
                    throw new Error("Invalid acquired wallet lock");
                }
                if ((wallet === null) !== (walletValue === null)) {
                    throw new Error("Wallet write arguments are inconsistent");
                }
                if (wallet !== null) {
                    if (!wallet.value ||
                        wallet.value.userId !== userId ||
                        wallet.value.schemaVersion !== SCHEMA_VERSION ||
                        typeof wallet.version !== "string" ||
                        wallet.version.length === 0) {
                        throw new Error("Invalid stored wallet or wallet version");
                    }
                }
                if (!validateFinancialOperation(operationValue, userId, operationValue && operationValue.operationId)) {
                    throw new Error("Invalid financial operation write value");
                }
                if (createOperation && operation !== null) {
                    throw new Error("New operation must not have an existing record");
                }
                if (!createOperation && operation === null) {
                    throw new Error("Operation update requires an existing record");
                }
                if (operation !== null) {
                    if (typeof operation.version !== "string" ||
                        operation.version.length === 0 ||
                        !validateFinancialOperation(operation.value, userId, operationValue.operationId)) {
                        throw new Error("Invalid stored operation or operation version");
                    }
                }
                lock = renewLock(nk, userId, lock);
                var lockValue = {
                    userId: userId,
                    token: "",
                    leaseUntil: 0,
                    schemaVersion: SCHEMA_VERSION
                };
                var writes = [];
                if (walletValue !== null && wallet !== null) {
                    writes.push({
                        collection: WALLET_COLLECTION,
                        key: userId,
                        userId: userId,
                        value: walletValue,
                        version: wallet.version,
                        permissionRead: 0,
                        permissionWrite: 0
                    });
                }
                writes.push({
                    collection: OPERATION_COLLECTION,
                    key: operationValue.operationId,
                    userId: userId,
                    value: operationValue,
                    version: createOperation ? "*" : operation.version,
                    permissionRead: 0,
                    permissionWrite: 0
                });
                writes.push({
                    collection: LOCK_COLLECTION,
                    key: userId,
                    userId: userId,
                    value: lockValue,
                    version: lock.version,
                    permissionRead: 0,
                    permissionWrite: 0
                });
                var acks = nk.storageWrite(writes);
                if (!acks || acks.length !== writes.length) {
                    throw new Error("Atomic financial write was not fully acknowledged");
                }
            }
            AtomicStorageWriter.commit = commit;
        })(AtomicStorageWriter || (AtomicStorageWriter = {}));
        function acquireLock(nk, userId) {
            var token = nk.uuidv4();
            var objects = nk.storageRead([{
                    collection: LOCK_COLLECTION,
                    key: userId,
                    userId: userId
                }]);
            if (objects && objects.length > 1) {
                throw new Error("Multiple wallet lock records found");
            }
            var acquiredAt = Date.now();
            var hardDeadline = acquiredAt + MAX_LOCK_LIFETIME_MS;
            var lock = {
                userId: userId,
                token: token,
                leaseUntil: Math.min(acquiredAt + LOCK_LEASE_MS, hardDeadline),
                schemaVersion: SCHEMA_VERSION
            };
            var version = "*";
            if (objects && objects.length > 0) {
                if (typeof objects[0].version !== "string" ||
                    objects[0].version.length === 0) {
                    throw new Error("Invalid wallet lock storage version");
                }
                var current = objects[0].value;
                if (!current ||
                    current.userId !== userId ||
                    current.schemaVersion !== SCHEMA_VERSION ||
                    typeof current.token !== "string" ||
                    typeof current.leaseUntil !== "number" ||
                    !isFinite(current.leaseUntil) ||
                    current.leaseUntil < 0 ||
                    (current.token.length === 0 && current.leaseUntil !== 0) ||
                    (current.token.length > 0 && current.leaseUntil === 0)) {
                    throw new Error("Invalid wallet lock record");
                }
                if (current.leaseUntil > Date.now()) {
                    throw new Error("Wallet is busy; retry with the same operation ID");
                }
                version = objects[0].version;
            }
            try {
                var acks = nk.storageWrite([{
                        collection: LOCK_COLLECTION,
                        key: userId,
                        userId: userId,
                        value: lock,
                        version: version,
                        permissionRead: 0,
                        permissionWrite: 0
                    }]);
                if (!acks || acks.length !== 1) {
                    throw new Error("Wallet lock was not acknowledged");
                }
                return {
                    value: lock,
                    version: acks[0].version,
                    acquiredAt: acquiredAt,
                    hardDeadline: hardDeadline
                };
            }
            catch (error) {
                var check;
                try {
                    check = nk.storageRead([{
                            collection: LOCK_COLLECTION,
                            key: userId,
                            userId: userId
                        }]);
                }
                catch (readError) {
                    throw new Error("Wallet lock acquisition outcome could not be verified. "
                        + "No financial operation was committed. Retry with the same "
                        + "operation ID after the lock lease expires. "
                        + String(readError));
                }
                if (check &&
                    check.length === 1 &&
                    check[0].value.userId === userId &&
                    check[0].value.token === token &&
                    check[0].value.schemaVersion === SCHEMA_VERSION &&
                    check[0].value.leaseUntil === lock.leaseUntil &&
                    check[0].value.leaseUntil > Date.now()) {
                    return {
                        value: lock,
                        version: check[0].version,
                        acquiredAt: acquiredAt,
                        hardDeadline: hardDeadline
                    };
                }
                throw new Error("Could not verify wallet lock acquisition. "
                    + "Retry with the same operation ID after the lock lease expires.");
            }
        }
        function renewLock(nk, userId, lock) {
            var now = Date.now();
            if (!lock ||
                !lock.value ||
                lock.value.userId !== userId ||
                !lock.value.token ||
                !lock.version ||
                now >= lock.hardDeadline) {
                throw new Error("Wallet lock is no longer valid");
            }
            var current = nk.storageRead([{
                    collection: LOCK_COLLECTION,
                    key: userId,
                    userId: userId
                }]);
            if (!current ||
                current.length !== 1 ||
                current[0].version !== lock.version) {
                throw new Error("Wallet lock ownership or version changed");
            }
            var currentValue = current[0].value;
            if (!currentValue ||
                currentValue.userId !== userId ||
                currentValue.token !== lock.value.token ||
                currentValue.schemaVersion !== SCHEMA_VERSION ||
                typeof currentValue.leaseUntil !== "number" ||
                !isFinite(currentValue.leaseUntil) ||
                currentValue.leaseUntil <= now) {
                throw new Error("Wallet lock expired or is no longer owned");
            }
            if (currentValue.leaseUntil - now > LOCK_RENEW_BEFORE_MS) {
                return lock;
            }
            var nextLeaseUntil = Math.min(now + LOCK_LEASE_MS, lock.hardDeadline);
            if (nextLeaseUntil <= now) {
                throw new Error("Wallet lock reached its maximum lifetime");
            }
            var renewedValue = {
                userId: userId,
                token: lock.value.token,
                leaseUntil: nextLeaseUntil,
                schemaVersion: SCHEMA_VERSION
            };
            try {
                var acks = nk.storageWrite([{
                        collection: LOCK_COLLECTION,
                        key: userId,
                        userId: userId,
                        value: renewedValue,
                        version: current[0].version,
                        permissionRead: 0,
                        permissionWrite: 0
                    }]);
                if (!acks || acks.length !== 1) {
                    throw new Error("Wallet lock renewal was not acknowledged");
                }
                return {
                    value: renewedValue,
                    version: acks[0].version,
                    acquiredAt: lock.acquiredAt,
                    hardDeadline: lock.hardDeadline
                };
            }
            catch (writeError) {
                var verified;
                try {
                    verified = nk.storageRead([{
                            collection: LOCK_COLLECTION,
                            key: userId,
                            userId: userId
                        }]);
                }
                catch (readError) {
                    throw new Error("Wallet lock renewal outcome is unknown. "
                        + "Do not continue the financial operation. "
                        + "Write error: " + String(writeError)
                        + ". Verification error: " + String(readError));
                }
                if (verified &&
                    verified.length === 1 &&
                    verified[0].value.userId === userId &&
                    verified[0].value.token === lock.value.token &&
                    verified[0].value.schemaVersion === SCHEMA_VERSION &&
                    verified[0].value.leaseUntil === nextLeaseUntil &&
                    verified[0].value.leaseUntil > Date.now()) {
                    return {
                        value: renewedValue,
                        version: verified[0].version,
                        acquiredAt: lock.acquiredAt,
                        hardDeadline: lock.hardDeadline
                    };
                }
                throw new Error("Wallet lock renewal outcome could not be verified: "
                    + String(writeError));
            }
        }
        function releaseLock(nk, userId, lock) {
            var current = nk.storageRead([{
                    collection: LOCK_COLLECTION,
                    key: userId,
                    userId: userId
                }]);
            if (!current ||
                current.length !== 1 ||
                !current[0].value ||
                current[0].value.userId !== userId ||
                current[0].value.token !== lock.value.token ||
                current[0].value.schemaVersion !== SCHEMA_VERSION ||
                typeof current[0].value.leaseUntil !== "number" ||
                !isFinite(current[0].value.leaseUntil) ||
                current[0].value.leaseUntil <= Date.now() ||
                typeof current[0].version !== "string" ||
                current[0].version.length === 0) {
                return;
            }
            nk.storageWrite([{
                    collection: LOCK_COLLECTION,
                    key: userId,
                    userId: userId,
                    value: {
                        userId: userId,
                        token: "",
                        leaseUntil: 0,
                        schemaVersion: SCHEMA_VERSION
                    },
                    version: current[0].version,
                    permissionRead: 0,
                    permissionWrite: 0
                }]);
        }
        function safeReleaseLock(nk, userId, lock) {
            try {
                releaseLock(nk, userId, lock);
            }
            catch (ignored) {
                // The lease expires automatically; never mask the original error.
            }
        }
        function commitNewOperation(nk, userId, operationId, kind, amount, status) {
            validateIdentity(userId, operationId);
            if (!validAmount(amount) || amount <= 0) {
                throw new Error("Invalid financial amount");
            }
            var existing = IdempotencyManager.find(nk, userId, operationId, kind, amount);
            if (existing !== null) {
                return existing.value;
            }
            var lock = acquireLock(nk, userId);
            try {
                existing = IdempotencyManager.find(nk, userId, operationId, kind, amount);
                if (existing !== null) {
                    safeReleaseLock(nk, userId, lock);
                    return existing.value;
                }
                var storedWallet = readWallet(nk, userId);
                var updatedWallet;
                var giftDebited = 0;
                var personalDebited = 0;
                if (kind === "spend_coins") {
                    var debit = WalletCore.debitCoins(storedWallet.value, amount);
                    updatedWallet = debit.wallet;
                    giftDebited = debit.giftDebited;
                    personalDebited = debit.personalDebited;
                }
                else {
                    updatedWallet = WalletCore.credit(storedWallet.value, kind, amount);
                }
                var operation = OperationManager.create(userId, operationId, kind, amount, status, giftDebited, personalDebited);
                try {
                    AtomicStorageWriter.commit(nk, userId, storedWallet, null, lock, updatedWallet, operation, true);
                    return operation;
                }
                catch (writeError) {
                    return resolveAmbiguousOperationWrite(nk, userId, operationId, operation, writeError);
                }
            }
            catch (error) {
                safeReleaseLock(nk, userId, lock);
                throw error;
            }
        }
        function resolveAmbiguousOperationWrite(nk, userId, operationId, expected, writeError) {
            var stored;
            try {
                stored = readOperation(nk, userId, operationId);
            }
            catch (readError) {
                throw new Error("Financial operation outcome is unknown. Retry only with the same "
                    + "operation ID after recovery. Write error: " + String(writeError)
                    + ". Verification error: " + String(readError));
            }
            if (stored === null) {
                throw writeError;
            }
            var actual = stored.value;
            if (actual.userId === expected.userId &&
                actual.operationId === expected.operationId &&
                actual.kind === expected.kind &&
                actual.amount === expected.amount &&
                actual.status === expected.status &&
                actual.giftDebited === expected.giftDebited &&
                actual.personalDebited === expected.personalDebited &&
                actual.refundId === expected.refundId &&
                actual.schemaVersion === expected.schemaVersion) {
                return actual;
            }
            if (actual.userId === expected.userId &&
                actual.operationId === expected.operationId &&
                actual.kind === expected.kind &&
                actual.amount === expected.amount) {
                throw new Error("Financial operation exists in a different state. "
                    + "Recover its current state before another action.");
            }
            throw new Error("Financial operation ID conflict detected during write verification.");
        }
        var FinancialEngine;
        (function (FinancialEngine) {
            function creditPersonalCoins(nk, userId, amount, operationId) {
                return commitNewOperation(nk, userId, operationId, "personal_coins", amount, "fulfilled");
            }
            FinancialEngine.creditPersonalCoins = creditPersonalCoins;
            function creditGiftCoins(nk, userId, amount, operationId) {
                return commitNewOperation(nk, userId, operationId, "gift_coins", amount, "fulfilled");
            }
            FinancialEngine.creditGiftCoins = creditGiftCoins;
            function creditGems(nk, userId, amount, operationId) {
                return commitNewOperation(nk, userId, operationId, "gems", amount, "fulfilled");
            }
            FinancialEngine.creditGems = creditGems;
            function spendCoins(nk, userId, amount, operationId) {
                return commitNewOperation(nk, userId, operationId, "spend_coins", amount, "pending");
            }
            FinancialEngine.spendCoins = spendCoins;
        })(FinancialEngine = Finance.FinancialEngine || (Finance.FinancialEngine = {}));
        var OperationTransitions;
        (function (OperationTransitions) {
            function markFulfilled(nk, userId, operationId, expectedVersion) {
                validateIdentity(userId, operationId);
                var lock = acquireLock(nk, userId);
                try {
                    var stored = readOperation(nk, userId, operationId);
                    if (stored === null) {
                        throw new Error("Financial operation not found");
                    }
                    if (stored.version !== expectedVersion) {
                        throw new Error("Financial operation changed during recovery; verify it again");
                    }
                    if (stored.value.status === "fulfilled") {
                        safeReleaseLock(nk, userId, lock);
                        return stored.value;
                    }
                    if (stored.value.status !== "pending" &&
                        stored.value.status !== "unknown") {
                        throw new Error("Operation cannot be marked fulfilled");
                    }
                    var updated = OperationManager.updateStatus(stored.value, "fulfilled", null);
                    try {
                        AtomicStorageWriter.commit(nk, userId, null, stored, lock, null, updated, false);
                        return updated;
                    }
                    catch (writeError) {
                        return resolveAmbiguousOperationWrite(nk, userId, operationId, updated, writeError);
                    }
                }
                catch (error) {
                    safeReleaseLock(nk, userId, lock);
                    throw error;
                }
            }
            OperationTransitions.markFulfilled = markFulfilled;
            function markUnknown(nk, userId, operationId, expectedVersion) {
                validateIdentity(userId, operationId);
                var lock = acquireLock(nk, userId);
                try {
                    var stored = readOperation(nk, userId, operationId);
                    if (stored === null) {
                        throw new Error("Financial operation not found");
                    }
                    if (stored.version !== expectedVersion) {
                        throw new Error("Financial operation changed during recovery; verify it again");
                    }
                    if (stored.value.status === "unknown") {
                        safeReleaseLock(nk, userId, lock);
                        return stored.value;
                    }
                    if (stored.value.status !== "pending") {
                        throw new Error("Operation cannot be marked unknown");
                    }
                    var updated = OperationManager.updateStatus(stored.value, "unknown", null);
                    try {
                        AtomicStorageWriter.commit(nk, userId, null, stored, lock, null, updated, false);
                        return updated;
                    }
                    catch (writeError) {
                        return resolveAmbiguousOperationWrite(nk, userId, operationId, updated, writeError);
                    }
                }
                catch (error) {
                    safeReleaseLock(nk, userId, lock);
                    throw error;
                }
            }
            OperationTransitions.markUnknown = markUnknown;
        })(OperationTransitions || (OperationTransitions = {}));
        var RefundManager;
        (function (RefundManager) {
            function refundVerifiedFailure(nk, userId, operationId, expectedVersion) {
                validateIdentity(userId, operationId);
                var lock = acquireLock(nk, userId);
                try {
                    var storedOperation = readOperation(nk, userId, operationId);
                    if (storedOperation === null) {
                        throw new Error("Financial operation not found");
                    }
                    if (storedOperation.version !== expectedVersion) {
                        throw new Error("Financial operation changed during recovery; verify it again");
                    }
                    if (storedOperation.value.status === "refunded") {
                        safeReleaseLock(nk, userId, lock);
                        return storedOperation.value;
                    }
                    if (storedOperation.value.status !== "pending" &&
                        storedOperation.value.status !== "unknown") {
                        throw new Error("Operation is not eligible for refund");
                    }
                    if (storedOperation.value.kind !== "spend_coins") {
                        throw new Error("Only coin spending operations can be refunded");
                    }
                    var storedWallet = readWallet(nk, userId);
                    var updatedWallet = WalletCore.refundCoins(storedWallet.value, storedOperation.value);
                    var refundId = nk.uuidv4();
                    var updatedOperation = OperationManager.updateStatus(storedOperation.value, "refunded", refundId);
                    try {
                        AtomicStorageWriter.commit(nk, userId, storedWallet, storedOperation, lock, updatedWallet, updatedOperation, false);
                        return updatedOperation;
                    }
                    catch (writeError) {
                        return resolveAmbiguousOperationWrite(nk, userId, operationId, updatedOperation, writeError);
                    }
                }
                catch (error) {
                    safeReleaseLock(nk, userId, lock);
                    throw error;
                }
            }
            RefundManager.refundVerifiedFailure = refundVerifiedFailure;
        })(RefundManager || (RefundManager = {}));
        var RecoveryManager;
        (function (RecoveryManager) {
            function resolve(nk, userId, operationId, verifyOutcome) {
                validateIdentity(userId, operationId);
                if (typeof verifyOutcome !== "function") {
                    throw new Error("Recovery outcome verifier is required");
                }
                var stored = readOperation(nk, userId, operationId);
                if (stored === null) {
                    throw new Error("Financial operation not found");
                }
                if (stored.value.status === "fulfilled" ||
                    stored.value.status === "refunded") {
                    return stored.value;
                }
                var outcome = verifyOutcome(stored.value);
                if (outcome === "fulfilled") {
                    return OperationTransitions.markFulfilled(nk, userId, operationId, stored.version);
                }
                if (outcome === "failed") {
                    return RefundManager.refundVerifiedFailure(nk, userId, operationId, stored.version);
                }
                if (outcome === "unknown") {
                    return OperationTransitions.markUnknown(nk, userId, operationId, stored.version);
                }
                throw new Error("Invalid recovery outcome");
            }
            RecoveryManager.resolve = resolve;
            function listUnresolved(nk, userId, cursor) {
                if (typeof userId !== "string" || userId.length === 0) {
                    throw new Error("Invalid userId");
                }
                if (cursor !== undefined &&
                    (typeof cursor !== "string" || cursor.length === 0)) {
                    throw new Error("Invalid recovery cursor");
                }
                var result = nk.storageList(userId, OPERATION_COLLECTION, 100, cursor || undefined);
                var operations = [];
                var objects = result && result.objects ? result.objects : [];
                for (var i = 0; i < objects.length; i++) {
                    var object = objects[i];
                    var value = object && object.value;
                    if (!object ||
                        typeof object.version !== "string" ||
                        object.version.length === 0 ||
                        !validateFinancialOperation(value, userId)) {
                        throw new Error("Invalid financial operation record in recovery list");
                    }
                    if (value.status === "pending" || value.status === "unknown") {
                        operations.push(value);
                    }
                }
                var nextCursor = result && result.cursor ? result.cursor : null;
                return {
                    operations: operations,
                    nextCursor: nextCursor,
                    hasMore: nextCursor !== null
                };
            }
            RecoveryManager.listUnresolved = listUnresolved;
        })(RecoveryManager || (RecoveryManager = {}));
        var Recovery;
        (function (Recovery) {
            function resolve(nk, userId, operationId, verifyOutcome) {
                return RecoveryManager.resolve(nk, userId, operationId, verifyOutcome);
            }
            Recovery.resolve = resolve;
            function listUnresolved(nk, userId, cursor) {
                return RecoveryManager.listUnresolved(nk, userId, cursor);
            }
            Recovery.listUnresolved = listUnresolved;
        })(Recovery = Finance.Recovery || (Finance.Recovery = {}));
    })(Finance = MafiaRoyale.Finance || (MafiaRoyale.Finance = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
var MafiaRoyale;
(function (MafiaRoyale) {
    var FinanceTest;
    (function (FinanceTest) {
        var TEST_USER_ID = "7f623c56-5fe3-4e70-a433-4eb6fc4ff1bf";
        var RUN_COLLECTION = "mafia_royale_financial_test_runs";
        var LOCK_COLLECTION = "mafia_royale_financial_test_locks";
        var RUN_KEY = "financial_engine_integration_v1";
        var SCHEMA_VERSION = 1;
        var LOCK_LEASE_MS = 600000;
        function fail(message) {
            throw new Error("TEST_ASSERTION_FAILED: " + message);
        }
        function assertEqual(actual, expected, label) {
            if (actual !== expected) {
                fail(label + ": expected " + expected + ", got " + actual);
            }
        }
        function readOne(nk, collection, key) {
            var objects = nk.storageRead([{ collection: collection, key: key, userId: TEST_USER_ID }]);
            if (!objects || objects.length === 0)
                return null;
            if (objects.length !== 1 || typeof objects[0].version !== "string" || objects[0].version.length === 0) {
                throw new Error("Invalid test storage response: " + collection);
            }
            return { value: objects[0].value, version: objects[0].version };
        }
        function writeOne(nk, collection, key, value, version) {
            var acks = nk.storageWrite([{
                    collection: collection,
                    key: key,
                    userId: TEST_USER_ID,
                    value: value,
                    version: version,
                    permissionRead: 0,
                    permissionWrite: 0
                }]);
            if (!acks || acks.length !== 1 || typeof acks[0].version !== "string" || acks[0].version.length === 0) {
                throw new Error("Test storage write was not acknowledged: " + collection);
            }
            return acks[0].version;
        }
        function acquireTestLock(nk) {
            var current = readOne(nk, LOCK_COLLECTION, RUN_KEY);
            var now = Date.now();
            if (current && current.value && current.value.expiresAt > now) {
                throw new Error("TEST_ALREADY_RUNNING");
            }
            var token = nk.uuidv4();
            var lock = { ownerToken: token, expiresAt: now + LOCK_LEASE_MS, schemaVersion: SCHEMA_VERSION };
            try {
                var version = writeOne(nk, LOCK_COLLECTION, RUN_KEY, lock, current ? current.version : "*");
                return { token: token, version: version };
            }
            catch (error) {
                throw new Error("TEST_ALREADY_RUNNING: lock CAS conflict");
            }
        }
        function renewTestLock(nk, lock) {
            var current = readOne(nk, LOCK_COLLECTION, RUN_KEY);
            if (!current || current.value.ownerToken !== lock.token || current.version !== lock.version) {
                throw new Error("Test lock ownership or CAS version changed");
            }
            lock.version = writeOne(nk, LOCK_COLLECTION, RUN_KEY, {
                ownerToken: lock.token,
                expiresAt: Date.now() + LOCK_LEASE_MS,
                schemaVersion: SCHEMA_VERSION
            }, current.version);
        }
        function releaseTestLock(nk, lock) {
            try {
                var current = readOne(nk, LOCK_COLLECTION, RUN_KEY);
                if (!current || current.value.ownerToken !== lock.token)
                    return;
                writeOne(nk, LOCK_COLLECTION, RUN_KEY, {
                    ownerToken: "",
                    expiresAt: 0,
                    schemaVersion: SCHEMA_VERSION
                }, current.version);
            }
            catch (ignored) {
                // The lease expires automatically; do not hide the test result.
            }
        }
        function readRun(nk) {
            return readOne(nk, RUN_COLLECTION, RUN_KEY);
        }
        function saveRun(nk, run, version) {
            run.updatedAt = Date.now();
            return writeOne(nk, RUN_COLLECTION, RUN_KEY, run, version);
        }
        function getBalance(nk) {
            var wallet = MafiaRoyale.Wallet.getWallet(nk, TEST_USER_ID);
            return {
                personalCoins: wallet.personalCoins,
                giftCoins: wallet.giftCoins,
                totalGems: wallet.totalGems
            };
        }
        function assertBalance(nk, expected, label) {
            var actual = getBalance(nk);
            assertEqual(actual.personalCoins, expected.personalCoins, label + ".personalCoins");
            assertEqual(actual.giftCoins, expected.giftCoins, label + ".giftCoins");
            assertEqual(actual.totalGems, expected.totalGems, label + ".totalGems");
        }
        function operationId(runId, scenario) {
            return "wft-" + runId + "-" + scenario;
        }
        function recordScenario(nk, stored, lock, name, opId, fn) {
            renewTestLock(nk, lock);
            var run = stored.value;
            run.status = "running";
            run.currentScenario = name;
            run.error = null;
            var version = saveRun(nk, run, stored.version);
            try {
                var message = fn();
                run.completedScenarios.push(name);
                run.results.push({ scenario: name, status: "passed", operationId: opId, message: message });
                run.currentScenario = null;
                version = saveRun(nk, run, version);
                return { value: run, version: version };
            }
            catch (error) {
                var messageText = String(error);
                var assertionFailure = messageText.indexOf("TEST_ASSERTION_FAILED:") === 0;
                run.status = assertionFailure ? "failed" : "interrupted";
                run.error = messageText;
                run.results.push({ scenario: name, status: assertionFailure ? "failed" : "unknown", operationId: opId, message: messageText });
                try {
                    saveRun(nk, run, version);
                }
                catch (ignored) { }
                throw error;
            }
        }
        function executeSuite(nk, stored, lock) {
            var run = stored.value;
            var v = stored.version;
            var id = function (name) { return operationId(run.testRunId, name); };
            var result = { value: run, version: v };
            if (run.completedScenarios.indexOf("credit_personal") === -1)
                result = recordScenario(nk, result, lock, "credit_personal", id("credit_personal"), function () {
                    var op = MafiaRoyale.Finance.FinancialEngine.creditPersonalCoins(nk, TEST_USER_ID, 200, id("credit_personal"));
                    assertEqual(op.status, "fulfilled", "personal credit status");
                    assertBalance(nk, { personalCoins: 200, giftCoins: 0, totalGems: 0 }, "personal credit");
                    return "200 personal coins credited";
                });
            if (run.completedScenarios.indexOf("credit_gift") === -1)
                result = recordScenario(nk, result, lock, "credit_gift", id("credit_gift"), function () {
                    var op = MafiaRoyale.Finance.FinancialEngine.creditGiftCoins(nk, TEST_USER_ID, 100, id("credit_gift"));
                    assertEqual(op.status, "fulfilled", "gift credit status");
                    assertBalance(nk, { personalCoins: 200, giftCoins: 100, totalGems: 0 }, "gift credit");
                    return "100 gift coins credited";
                });
            if (run.completedScenarios.indexOf("credit_gems") === -1)
                result = recordScenario(nk, result, lock, "credit_gems", id("credit_gems"), function () {
                    var op = MafiaRoyale.Finance.FinancialEngine.creditGems(nk, TEST_USER_ID, 1, id("credit_gems"));
                    assertEqual(op.status, "fulfilled", "gem credit status");
                    assertBalance(nk, { personalCoins: 200, giftCoins: 100, totalGems: 1 }, "gem credit");
                    return "1 test gem credited; it will remain in the test wallet";
                });
            if (run.completedScenarios.indexOf("gift_first_spend") === -1)
                result = recordScenario(nk, result, lock, "gift_first_spend", id("gift_first_spend"), function () {
                    var op = MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, TEST_USER_ID, 150, id("gift_first_spend"));
                    if (op.status !== "pending" && op.status !== "fulfilled")
                        fail("gift-first spend unexpected status: " + op.status);
                    assertEqual(op.giftDebited, 100, "gift-first gift debit");
                    assertEqual(op.personalDebited, 50, "gift-first personal debit");
                    var resolved = MafiaRoyale.Finance.Recovery.resolve(nk, TEST_USER_ID, id("gift_first_spend"), function () { return "fulfilled"; });
                    assertEqual(resolved.status, "fulfilled", "spend recovery status");
                    assertBalance(nk, { personalCoins: 150, giftCoins: 0, totalGems: 1 }, "gift-first spend");
                    return "150 spent: 100 gift coins before 50 personal coins";
                });
            if (run.completedScenarios.indexOf("insufficient_balance") === -1)
                result = recordScenario(nk, result, lock, "insufficient_balance", id("insufficient_balance"), function () {
                    var before = getBalance(nk);
                    var rejected = false;
                    try {
                        MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, TEST_USER_ID, 999999, id("insufficient_balance"));
                    }
                    catch (error) {
                        rejected = String(error).indexOf("Insufficient coin balance") !== -1;
                    }
                    assertEqual(rejected, true, "insufficient balance rejection");
                    assertBalance(nk, before, "insufficient balance no-change");
                    return "insufficient spend rejected without changing the wallet";
                });
            if (run.completedScenarios.indexOf("idempotent_credit") === -1)
                result = recordScenario(nk, result, lock, "idempotent_credit", id("idempotent_credit"), function () {
                    var first = MafiaRoyale.Finance.FinancialEngine.creditPersonalCoins(nk, TEST_USER_ID, 25, id("idempotent_credit"));
                    var second = MafiaRoyale.Finance.FinancialEngine.creditPersonalCoins(nk, TEST_USER_ID, 25, id("idempotent_credit"));
                    assertEqual(first.operationId, second.operationId, "idempotent operation id");
                    assertBalance(nk, { personalCoins: 175, giftCoins: 0, totalGems: 1 }, "idempotent credit");
                    return "repeated identical credit applied once";
                });
            if (run.completedScenarios.indexOf("idempotency_conflict") === -1)
                result = recordScenario(nk, result, lock, "idempotency_conflict", id("idempotency_conflict"), function () {
                    var rejected = false;
                    try {
                        MafiaRoyale.Finance.FinancialEngine.creditPersonalCoins(nk, TEST_USER_ID, 26, id("idempotent_credit"));
                    }
                    catch (error) {
                        rejected = String(error).indexOf("another request") !== -1;
                    }
                    assertEqual(rejected, true, "same operation ID different amount rejection");
                    assertBalance(nk, { personalCoins: 175, giftCoins: 0, totalGems: 1 }, "idempotency conflict no-change");
                    return "same operation ID with a different amount rejected";
                });
            if (run.completedScenarios.indexOf("recovery_fulfilled") === -1)
                result = recordScenario(nk, result, lock, "recovery_fulfilled", id("recovery_fulfilled"), function () {
                    var op = MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, TEST_USER_ID, 10, id("recovery_fulfilled"));
                    if (op.status !== "pending" && op.status !== "fulfilled")
                        fail("fulfilled recovery unexpected status: " + op.status);
                    var resolved = MafiaRoyale.Finance.Recovery.resolve(nk, TEST_USER_ID, id("recovery_fulfilled"), function () { return "fulfilled"; });
                    assertEqual(resolved.status, "fulfilled", "fulfilled recovery final status");
                    assertBalance(nk, { personalCoins: 165, giftCoins: 0, totalGems: 1 }, "fulfilled recovery");
                    return "pending spend transitioned to fulfilled without refund";
                });
            if (run.completedScenarios.indexOf("recovery_refund") === -1)
                result = recordScenario(nk, result, lock, "recovery_refund", id("recovery_refund"), function () {
                    var op = MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, TEST_USER_ID, 20, id("recovery_refund"));
                    if (op.status !== "pending" && op.status !== "refunded")
                        fail("refund recovery unexpected status: " + op.status);
                    var resolved = MafiaRoyale.Finance.Recovery.resolve(nk, TEST_USER_ID, id("recovery_refund"), function () { return "failed"; });
                    assertEqual(resolved.status, "refunded", "refund recovery final status");
                    assertBalance(nk, { personalCoins: 165, giftCoins: 0, totalGems: 1 }, "verified refund");
                    return "verified failed spend refunded exactly 20 personal coins";
                });
            if (run.completedScenarios.indexOf("recovery_unknown") === -1)
                result = recordScenario(nk, result, lock, "recovery_unknown", id("recovery_unknown"), function () {
                    var op = MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, TEST_USER_ID, 15, id("recovery_unknown"));
                    if (op.status !== "pending" && op.status !== "unknown" && op.status !== "fulfilled")
                        fail("unknown recovery unexpected status: " + op.status);
                    var unresolved = MafiaRoyale.Finance.Recovery.resolve(nk, TEST_USER_ID, id("recovery_unknown"), function () { return "unknown"; });
                    assertEqual(unresolved.status, "unknown", "unknown recovery status");
                    assertBalance(nk, { personalCoins: 150, giftCoins: 0, totalGems: 1 }, "unknown no-refund");
                    return "unknown outcome retained debit; no automatic refund";
                });
            if (run.completedScenarios.indexOf("list_unresolved") === -1)
                result = recordScenario(nk, result, lock, "list_unresolved", id("recovery_unknown"), function () {
                    var page = MafiaRoyale.Finance.Recovery.listUnresolved(nk, TEST_USER_ID);
                    var found = false;
                    for (var i = 0; i < page.operations.length; i++) {
                        if (page.operations[i].operationId === id("recovery_unknown") && page.operations[i].status === "unknown")
                            found = true;
                    }
                    if (!found) {
                        var operationObjects = nk.storageRead([{
                                collection: "mafia_royale_financial_operations",
                                key: id("recovery_unknown"),
                                userId: TEST_USER_ID
                            }]);
                        var prior = operationObjects && operationObjects.length === 1
                            ? operationObjects[0].value
                            : null;
                        if (!prior || prior.status !== "fulfilled") {
                            fail("unknown operation does not appear in unresolved list");
                        }
                        return "unknown operation was previously observed unresolved and explicitly finalized as fulfilled";
                    }
                    var resolved = MafiaRoyale.Finance.Recovery.resolve(nk, TEST_USER_ID, id("recovery_unknown"), function () { return "fulfilled"; });
                    assertEqual(resolved.status, "fulfilled", "unknown cleanup resolution");
                    return "unknown operation appeared in unresolved list, then was explicitly resolved as fulfilled";
                });
            if (run.completedScenarios.indexOf("cleanup_coin_balance") === -1)
                result = recordScenario(nk, result, lock, "cleanup_coin_balance", id("cleanup_coin_balance"), function () {
                    var op = MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, TEST_USER_ID, 150, id("cleanup_coin_balance"));
                    if (op.status !== "pending" && op.status !== "fulfilled")
                        fail("cleanup spend unexpected status: " + op.status);
                    var resolved = MafiaRoyale.Finance.Recovery.resolve(nk, TEST_USER_ID, id("cleanup_coin_balance"), function () { return "fulfilled"; });
                    assertEqual(resolved.status, "fulfilled", "cleanup spend final status");
                    assertBalance(nk, { personalCoins: 0, giftCoins: 0, totalGems: 1 }, "final test balance");
                    return "test coin balance returned to zero; one test gem remains";
                });
            run.status = "completed";
            run.currentScenario = null;
            run.finalBalance = getBalance(nk);
            run.error = null;
            v = saveRun(nk, run, result.version);
            return { value: run, version: v };
        }
        function rpcFinancialEngineTest(ctx, logger, nk, payload) {
            if (ctx.userId)
                throw new Error("Server-to-server calls only");
            var request;
            try {
                request = JSON.parse(payload || "{}");
            }
            catch (error) {
                throw new Error("Invalid test request");
            }
            if (typeof request.action === "string" && request.action.indexOf("concurrency_") === 0) {
                return FinanceTest.rpcFinancialEngineConcurrencyTest(ctx, logger, nk, payload);
            }
            if (Object.keys(request).length !== 1 || (request.action !== "run_all" && request.action !== "get_status")) {
                throw new Error("Only run_all and get_status actions are accepted");
            }
            if (request.action === "get_status") {
                var status = readRun(nk);
                return JSON.stringify({ ok: true, run: status ? status.value : null });
            }
            var lock = acquireTestLock(nk);
            try {
                var stored = readRun(nk);
                if (stored && stored.value.status === "completed") {
                    return JSON.stringify({ ok: true, run: stored.value, alreadyCompleted: true });
                }
                if (!stored) {
                    var existingOperations = nk.storageList(TEST_USER_ID, "mafia_royale_financial_operations", 1);
                    if (!existingOperations || !existingOperations.objects) {
                        throw new Error("Could not verify test account financial history");
                    }
                    if (existingOperations.objects.length > 0 ||
                        (existingOperations.cursor && existingOperations.cursor.length > 0)) {
                        throw new Error("Test account already has financial operation history; refusing to run.");
                    }
                    var initial = getBalance(nk);
                    if (initial.personalCoins !== 0 || initial.giftCoins !== 0 || initial.totalGems !== 0) {
                        throw new Error("Test wallet must start empty; no financial operation was executed");
                    }
                    var runId = nk.uuidv4();
                    var run = {
                        testRunId: runId,
                        testUserId: TEST_USER_ID,
                        status: "running",
                        currentScenario: null,
                        completedScenarios: [],
                        results: [],
                        initialBalance: initial,
                        finalBalance: null,
                        error: null,
                        createdAt: Date.now(),
                        updatedAt: Date.now(),
                        schemaVersion: SCHEMA_VERSION
                    };
                    var version = writeOne(nk, RUN_COLLECTION, RUN_KEY, run, "*");
                    stored = { value: run, version: version };
                }
                if (stored.value.status === "blocked" || stored.value.status === "failed") {
                    throw new Error("Test run is blocked or failed; inspect get_status before retrying");
                }
                var completed = executeSuite(nk, stored, lock);
                return JSON.stringify({ ok: true, run: completed.value });
            }
            finally {
                releaseTestLock(nk, lock);
            }
        }
        FinanceTest.rpcFinancialEngineTest = rpcFinancialEngineTest;
    })(FinanceTest = MafiaRoyale.FinanceTest || (MafiaRoyale.FinanceTest = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
(function (MafiaRoyale) {
    var FinanceTest;
    (function (FinanceTest) {
        var CONCURRENCY_TEST_USER_ID = "7f623c56-5fe3-4e70-a433-4eb6fc4ff1bf";
        var CONCURRENCY_RUN_COLLECTION = "mafia_royale_financial_concurrency_runs";
        var CONCURRENCY_RUN_KEY = "active";
        var CONCURRENCY_WALLET_COLLECTION = "mafia_royale_coin_wallets";
        var CONCURRENCY_OPERATION_COLLECTION = "mafia_royale_financial_operations";
        var CONCURRENCY_LOCK_COLLECTION = "mafia_royale_wallet_locks";
        var CONCURRENCY_SCHEMA_VERSION = 1;
        var CONCURRENCY_LOCK_LEASE_MS = 30000;
        function concurrencyReadOne(nk, collection, key) {
            var objects = nk.storageRead([{ collection: collection, key: key, userId: CONCURRENCY_TEST_USER_ID }]);
            if (!objects || objects.length === 0)
                return null;
            if (objects.length !== 1 || typeof objects[0].version !== "string" || objects[0].version.length === 0) {
                throw new Error("Invalid concurrency test storage response: " + collection);
            }
            return { value: objects[0].value, version: objects[0].version };
        }
        function concurrencyWriteOne(nk, collection, key, value, version) {
            var acks = nk.storageWrite([{
                    collection: collection,
                    key: key,
                    userId: CONCURRENCY_TEST_USER_ID,
                    value: value,
                    version: version,
                    permissionRead: 0,
                    permissionWrite: 0
                }]);
            if (!acks || acks.length !== 1 || typeof acks[0].version !== "string" || acks[0].version.length === 0) {
                throw new Error("Concurrency test storage write was not acknowledged: " + collection);
            }
            return acks[0].version;
        }
        function concurrencyBalance(nk) {
            var wallet = MafiaRoyale.Wallet.getWallet(nk, CONCURRENCY_TEST_USER_ID);
            return {
                personalCoins: wallet.personalCoins,
                giftCoins: wallet.giftCoins,
                totalGems: wallet.totalGems
            };
        }
        function concurrencyReadRun(nk) {
            return concurrencyReadOne(nk, CONCURRENCY_RUN_COLLECTION, CONCURRENCY_RUN_KEY);
        }
        function concurrencyRequireRun(nk, runId) {
            var stored = concurrencyReadRun(nk);
            if (!stored || stored.value.schemaVersion !== CONCURRENCY_SCHEMA_VERSION || stored.value.status !== "running") {
                throw new Error("No active financial concurrency test run");
            }
            if (typeof runId !== "string" || runId !== stored.value.runId) {
                throw new Error("Concurrency test run ID mismatch");
            }
            return stored;
        }
        function concurrencyValidateOperationId(runId, operationId) {
            if (typeof operationId !== "string" || operationId.length < 8 || operationId.length > 128 || operationId.indexOf("cct-" + runId + "-") !== 0) {
                throw new Error("Invalid concurrency operation ID or run prefix");
            }
            return operationId;
        }
        function concurrencyOperation(nk, operationId) {
            var stored = concurrencyReadOne(nk, CONCURRENCY_OPERATION_COLLECTION, operationId);
            return stored ? stored.value : null;
        }
        function concurrencyLockRead(nk) {
            return concurrencyReadOne(nk, CONCURRENCY_LOCK_COLLECTION, CONCURRENCY_TEST_USER_ID);
        }
        function concurrencyLockSeed(nk, runId, leaseOffsetMs) {
            var current = concurrencyLockRead(nk);
            if (current && current.value && current.value.token && current.value.leaseUntil > Date.now()) {
                throw new Error("Cannot seed concurrency lock while a wallet lock is active");
            }
            var token = "cct-seed-" + runId;
            var value = {
                userId: CONCURRENCY_TEST_USER_ID,
                token: token,
                leaseUntil: Date.now() + leaseOffsetMs,
                schemaVersion: CONCURRENCY_SCHEMA_VERSION
            };
            concurrencyWriteOne(nk, CONCURRENCY_LOCK_COLLECTION, CONCURRENCY_TEST_USER_ID, value, current ? current.version : "*");
            return token;
        }
        function concurrencyLockCas(nk, mode, expectedToken) {
            var current = concurrencyLockRead(nk);
            if (!current || !current.value || current.value.userId !== CONCURRENCY_TEST_USER_ID || current.value.schemaVersion !== CONCURRENCY_SCHEMA_VERSION) {
                throw new Error("Wallet lock record is missing or invalid");
            }
            var now = Date.now();
            if (mode === "claim" || mode === "takeover") {
                if (current.value.leaseUntil > now) {
                    throw new Error("WALLET_LOCK_BUSY");
                }
                var token = nk.uuidv4();
                var claimed = {
                    userId: CONCURRENCY_TEST_USER_ID,
                    token: token,
                    leaseUntil: now + CONCURRENCY_LOCK_LEASE_MS,
                    schemaVersion: CONCURRENCY_SCHEMA_VERSION
                };
                var version = concurrencyWriteOne(nk, CONCURRENCY_LOCK_COLLECTION, CONCURRENCY_TEST_USER_ID, claimed, current.version);
                return { ok: true, mode: mode, token: token, version: version, leaseUntil: claimed.leaseUntil };
            }
            if (mode === "renew") {
                if (typeof expectedToken !== "string" || current.value.token !== expectedToken || current.value.leaseUntil <= now) {
                    throw new Error("WALLET_LOCK_NOT_OWNED_OR_EXPIRED");
                }
                var renewed = {
                    userId: CONCURRENCY_TEST_USER_ID,
                    token: current.value.token,
                    leaseUntil: now + CONCURRENCY_LOCK_LEASE_MS,
                    schemaVersion: CONCURRENCY_SCHEMA_VERSION
                };
                var renewedVersion = concurrencyWriteOne(nk, CONCURRENCY_LOCK_COLLECTION, CONCURRENCY_TEST_USER_ID, renewed, current.version);
                return { ok: true, mode: mode, token: renewed.token, version: renewedVersion, leaseUntil: renewed.leaseUntil };
            }
            if (mode === "clear") {
                if (typeof expectedToken !== "string" || current.value.token !== expectedToken) {
                    throw new Error("WALLET_LOCK_NOT_OWNED");
                }
                var cleared = {
                    userId: CONCURRENCY_TEST_USER_ID,
                    token: "",
                    leaseUntil: 0,
                    schemaVersion: CONCURRENCY_SCHEMA_VERSION
                };
                var clearedVersion = concurrencyWriteOne(nk, CONCURRENCY_LOCK_COLLECTION, CONCURRENCY_TEST_USER_ID, cleared, current.version);
                return { ok: true, mode: mode, version: clearedVersion };
            }
            throw new Error("Unsupported concurrency lock mode");
        }
        function rpcFinancialEngineConcurrencyTest(ctx, logger, nk, payload) {
            if (ctx.userId)
                throw new Error("Server-to-server calls only");
            if (!ctx.env || ctx.env["MAFIA_FINANCIAL_TEST_ENABLED"] !== "true") {
                throw new Error("Financial concurrency test is disabled");
            }
            var request;
            try {
                request = JSON.parse(payload || "{}");
            }
            catch (error) {
                throw new Error("Invalid concurrency test request");
            }
            if (!request || typeof request !== "object" || Object.keys(request).length < 1) {
                throw new Error("Invalid concurrency test request");
            }
            if (request.action === "concurrency_prepare") {
                if (Object.keys(request).length !== 1)
                    throw new Error("Unexpected prepare parameters");
                var existing = concurrencyReadRun(nk);
                if (existing && existing.value.status === "running")
                    throw new Error("CONCURRENCY_TEST_ALREADY_RUNNING");
                var legacyTestLock = concurrencyReadOne(nk, "mafia_royale_financial_test_locks", "financial_engine_integration_v1");
                if (legacyTestLock && legacyTestLock.value && legacyTestLock.value.ownerToken && legacyTestLock.value.expiresAt > Date.now()) {
                    throw new Error("The original financial integration suite is running; do not overlap test suites");
                }
                var activeWalletLock = concurrencyLockRead(nk);
                if (activeWalletLock && activeWalletLock.value && activeWalletLock.value.token && activeWalletLock.value.leaseUntil > Date.now()) {
                    throw new Error("Wallet lock is active; refusing to begin concurrency tests");
                }
                var initial = concurrencyBalance(nk);
                if (initial.personalCoins !== 0 || initial.giftCoins !== 0) {
                    throw new Error("Test wallet must start with zero coins; no wallet mutation was performed");
                }
                var run = {
                    runId: nk.uuidv4(),
                    status: "running",
                    initialBalance: initial,
                    startedAt: Date.now(),
                    finishedAt: null,
                    cleanupOperationId: null,
                    schemaVersion: CONCURRENCY_SCHEMA_VERSION
                };
                var runVersion = concurrencyWriteOne(nk, CONCURRENCY_RUN_COLLECTION, CONCURRENCY_RUN_KEY, run, existing ? existing.version : "*");
                return JSON.stringify({ ok: true, run: run, version: runVersion });
            }
            if (request.action === "concurrency_status") {
                if (Object.keys(request).length !== 2)
                    throw new Error("Status requires runId");
                var statusRun = concurrencyRequireRun(nk, request.runId);
                return JSON.stringify({ ok: true, run: statusRun.value, wallet: concurrencyBalance(nk) });
            }
            if (request.action === "concurrency_worker") {
                if (Object.keys(request).length !== 6)
                    throw new Error("Worker requires runId, workerAction, operationId, amount and outcome fields");
                var workerRun = concurrencyRequireRun(nk, request.runId);
                var opId = concurrencyValidateOperationId(workerRun.value.runId, request.operationId);
                if (typeof request.workerAction !== "string")
                    throw new Error("Invalid concurrency worker action");
                var amount = request.amount;
                if (request.workerAction === "credit_personal" || request.workerAction === "spend") {
                    if (typeof amount !== "number" || !isFinite(amount) || Math.floor(amount) !== amount || amount <= 0 || amount > 1000000) {
                        throw new Error("Invalid concurrency worker amount");
                    }
                    var operation = request.workerAction === "credit_personal"
                        ? MafiaRoyale.Finance.FinancialEngine.creditPersonalCoins(nk, CONCURRENCY_TEST_USER_ID, amount, opId)
                        : MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, CONCURRENCY_TEST_USER_ID, amount, opId);
                    return JSON.stringify({ ok: true, operation: operation, wallet: concurrencyBalance(nk) });
                }
                if (request.workerAction === "recover") {
                    if (request.outcome !== "fulfilled" && request.outcome !== "failed" && request.outcome !== "unknown") {
                        throw new Error("Invalid recovery outcome");
                    }
                    var recovered = MafiaRoyale.Finance.Recovery.resolve(nk, CONCURRENCY_TEST_USER_ID, opId, function () {
                        return request.outcome;
                    });
                    return JSON.stringify({ ok: true, operation: recovered, wallet: concurrencyBalance(nk) });
                }
                if (request.workerAction === "inspect") {
                    return JSON.stringify({ ok: true, operation: concurrencyOperation(nk, opId), wallet: concurrencyBalance(nk) });
                }
                throw new Error("Unsupported concurrency worker action");
            }
            if (request.action === "concurrency_lock_seed") {
                if (Object.keys(request).length !== 3)
                    throw new Error("Lock seed requires runId and leaseOffsetMs");
                var lockRun = concurrencyRequireRun(nk, request.runId);
                if (typeof request.leaseOffsetMs !== "number" || !isFinite(request.leaseOffsetMs) || Math.floor(request.leaseOffsetMs) !== request.leaseOffsetMs || request.leaseOffsetMs < -60000 || request.leaseOffsetMs > 5000) {
                    throw new Error("Invalid lock seed lease offset");
                }
                var seededToken = concurrencyLockSeed(nk, lockRun.value.runId, request.leaseOffsetMs);
                return JSON.stringify({ ok: true, token: seededToken, leaseOffsetMs: request.leaseOffsetMs, note: "Storage-CAS test fixture only; this does not invoke the private engine lock functions" });
            }
            if (request.action === "concurrency_lock_cas") {
                if (Object.keys(request).length !== 4)
                    throw new Error("Lock CAS requires runId, mode and expectedToken");
                concurrencyRequireRun(nk, request.runId);
                var lockResult = concurrencyLockCas(nk, request.mode, request.expectedToken);
                return JSON.stringify(lockResult);
            }
            if (request.action === "concurrency_finish") {
                if (Object.keys(request).length !== 2)
                    throw new Error("Finish requires runId");
                var finishRun = concurrencyRequireRun(nk, request.runId);
                var cleanupId = "cct-" + finishRun.value.runId + "-cleanup";
                var priorCleanup = concurrencyOperation(nk, cleanupId);
                if (priorCleanup && (priorCleanup.status === "pending" || priorCleanup.status === "unknown")) {
                    priorCleanup = MafiaRoyale.Finance.Recovery.resolve(nk, CONCURRENCY_TEST_USER_ID, cleanupId, function () { return "fulfilled"; });
                }
                if (priorCleanup && priorCleanup.status === "refunded") {
                    throw new Error("Prior cleanup operation was refunded; inspect wallet before continuing");
                }
                var activeLockBeforeCleanup = concurrencyLockRead(nk);
                if (activeLockBeforeCleanup && activeLockBeforeCleanup.value && activeLockBeforeCleanup.value.token && activeLockBeforeCleanup.value.leaseUntil > Date.now()) {
                    throw new Error("A wallet lock is still active; clear the test lock before finishing");
                }
                var cursor = undefined;
                do {
                    var operationPage = nk.storageList(CONCURRENCY_TEST_USER_ID, CONCURRENCY_OPERATION_COLLECTION, 100, cursor);
                    var operationObjects = operationPage && operationPage.objects ? operationPage.objects : [];
                    for (var operationIndex = 0; operationIndex < operationObjects.length; operationIndex++) {
                        var candidate = operationObjects[operationIndex] && operationObjects[operationIndex].value;
                        if (candidate && typeof candidate.operationId === "string" && candidate.operationId.indexOf("cct-" + finishRun.value.runId + "-") === 0 && (candidate.status === "pending" || candidate.status === "unknown")) {
                            throw new Error("Unresolved concurrency test operation remains: " + candidate.operationId);
                        }
                    }
                    cursor = operationPage && operationPage.cursor ? operationPage.cursor : undefined;
                } while (cursor);
                var currentBalance = concurrencyBalance(nk);
                var coinTotal = currentBalance.personalCoins + currentBalance.giftCoins;
                var initialTotal = finishRun.value.initialBalance.personalCoins + finishRun.value.initialBalance.giftCoins;
                if (coinTotal > initialTotal) {
                    var cleanup = MafiaRoyale.Finance.FinancialEngine.spendCoins(nk, CONCURRENCY_TEST_USER_ID, coinTotal - initialTotal, cleanupId);
                    var finalCleanup = MafiaRoyale.Finance.Recovery.resolve(nk, CONCURRENCY_TEST_USER_ID, cleanupId, function () { return "fulfilled"; });
                    if (finalCleanup.status !== "fulfilled")
                        throw new Error("Concurrency cleanup spend did not reach fulfilled status");
                    finishRun.value.cleanupOperationId = cleanupId;
                }
                else if (coinTotal < initialTotal) {
                    if (currentBalance.giftCoins !== finishRun.value.initialBalance.giftCoins) {
                        throw new Error("Gift coin balance changed unexpectedly; refusing automatic compensation");
                    }
                    var restoreAmount = initialTotal - coinTotal;
                    var restore = MafiaRoyale.Finance.FinancialEngine.creditPersonalCoins(nk, CONCURRENCY_TEST_USER_ID, restoreAmount, cleanupId);
                    if (restore.status !== "fulfilled")
                        throw new Error("Concurrency cleanup credit did not reach fulfilled status");
                    finishRun.value.cleanupOperationId = cleanupId;
                }
                var afterCleanup = concurrencyBalance(nk);
                if (afterCleanup.personalCoins !== finishRun.value.initialBalance.personalCoins || afterCleanup.giftCoins !== finishRun.value.initialBalance.giftCoins || afterCleanup.totalGems !== finishRun.value.initialBalance.totalGems) {
                    throw new Error("Final wallet does not match the initial test baseline");
                }
                finishRun.value.status = "completed";
                finishRun.value.finishedAt = Date.now();
                var finalVersion = concurrencyWriteOne(nk, CONCURRENCY_RUN_COLLECTION, CONCURRENCY_RUN_KEY, finishRun.value, finishRun.version);
                return JSON.stringify({ ok: true, run: finishRun.value, finalBalance: afterCleanup, version: finalVersion });
            }
            throw new Error("Unsupported financial concurrency test action");
        }
        FinanceTest.rpcFinancialEngineConcurrencyTest = rpcFinancialEngineConcurrencyTest;
    })(FinanceTest = MafiaRoyale.FinanceTest || (MafiaRoyale.FinanceTest = {}));
})(MafiaRoyale || (MafiaRoyale = {}));
