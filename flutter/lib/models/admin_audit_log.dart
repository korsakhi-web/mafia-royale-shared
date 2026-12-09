enum AdminActionType {
  appointStaff,
  removeStaff,
  appointGroupLeader,
  removeGroupLeader,
  suspendUser,
  restoreUser,
  createGroup,
  closeGroup,
  createRoom,
  closeRoom,
  resolveReport,
  changeGameSettings,
}

class AdminAuditLog {
  final String id;
  final String actorUserId;
  final String action;
  final AdminActionType actionType;
  final String? targetUserId;
  final String? targetGroupId;
  final String? targetRoomId;
  final String description;
  final DateTime createdAt;

  const AdminAuditLog({
    required this.id,
    required this.actorUserId,
    required this.action,
    required this.actionType,
    this.targetUserId,
    this.targetGroupId,
    this.targetRoomId,
    required this.description,
    required this.createdAt,
  });

  factory AdminAuditLog.fromJson(Map<String, dynamic> json) {
    return AdminAuditLog(
      id: json['id'] as String,
      actorUserId: json['actor_user_id'] as String,
      action: json['action'] as String,
      actionType: AdminActionType.values.firstWhere(
        (item) => item.name == json['action_type'],
        orElse: () => AdminActionType.resolveReport,
      ),
      targetUserId: json['target_user_id'] as String?,
      targetGroupId: json['target_group_id'] as String?,
      targetRoomId: json['target_room_id'] as String?,
      description: json['description'] as String,
      createdAt: DateTime.parse(json['created_at'] as String),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'actor_user_id': actorUserId,
      'action': action,
      'action_type': actionType.name,
      'target_user_id': targetUserId,
      'target_group_id': targetGroupId,
      'target_room_id': targetRoomId,
      'description': description,
      'created_at': createdAt.toIso8601String(),
    };
  }
}
