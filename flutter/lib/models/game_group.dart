
class GameGroup {
  final String id;
  final String name;
  final String creatorId;
  final String leaderId;
  final String? deputyId;
  final DateTime createdAt;
  final int memberCount;
  final bool isActive;

  const GameGroup({
    required this.id,
    required this.name,
    required this.creatorId,
    required this.leaderId,
    this.deputyId,
    required this.createdAt,
    this.memberCount = 1,
    this.isActive = true,
  });

  factory GameGroup.fromJson(Map<String, dynamic> json) {
    return GameGroup(
      id: json['id'] as String,
      name: json['name'] as String,
      creatorId: json['creator_id'] as String,
      leaderId: json['leader_id'] as String,
      deputyId: json['deputy_id'] as String?,
      createdAt: DateTime.parse(json['created_at'] as String),
      memberCount: json['member_count'] as int? ?? 1,
      isActive: json['is_active'] as bool? ?? true,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'creator_id': creatorId,
      'leader_id': leaderId,
      'deputy_id': deputyId,
      'created_at': createdAt.toIso8601String(),
      'member_count': memberCount,
      'is_active': isActive,
    };
  }
}
