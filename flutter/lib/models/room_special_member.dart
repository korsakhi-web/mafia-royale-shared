class RoomSpecialMember {
  final String userId;
  final String displayName;
  final String role;
  final String? avatarId;

  const RoomSpecialMember({
    required this.userId,
    required this.displayName,
    required this.role,
    this.avatarId,
  });

  factory RoomSpecialMember.fromJson(Map<String, dynamic> json) {
    return RoomSpecialMember(
      userId: json['user_id'] as String,
      displayName: json['display_name'] as String,
      role: json['role'] as String,
      avatarId: json['avatar_id'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'user_id': userId,
      'display_name': displayName,
      'role': role,
      'avatar_id': avatarId,
    };
  }
}
