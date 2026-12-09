enum RoomPlayerStatus {
  connected,
  disconnected,
  left,
}

class RoomPlayer {
  final String id;
  final String roomId;
  final String userId;
  final String displayName;
  final String? avatarId;
  final int seatNumber;
  final RoomPlayerStatus status;
  final DateTime joinedAt;
  final DateTime? lastSeenAt;

  const RoomPlayer({
    required this.id,
    required this.roomId,
    required this.userId,
    required this.displayName,
    this.avatarId,
    required this.seatNumber,
    this.status = RoomPlayerStatus.connected,
    required this.joinedAt,
    this.lastSeenAt,
  });

  factory RoomPlayer.fromJson(Map<String, dynamic> json) {
    return RoomPlayer(
      id: json['id'] as String,
      roomId: json['room_id'] as String,
      userId: json['user_id'] as String,
      displayName: json['display_name'] as String,
      avatarId: json['avatar_id'] as String?,
      seatNumber: json['seat_number'] as int,
      status: RoomPlayerStatus.values.firstWhere(
        (item) => item.name == json['status'],
        orElse: () => RoomPlayerStatus.connected,
      ),
      joinedAt: DateTime.parse(json['joined_at'] as String),
      lastSeenAt: json['last_seen_at'] == null
          ? null
          : DateTime.parse(json['last_seen_at'] as String),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'room_id': roomId,
      'user_id': userId,
      'display_name': displayName,
      'avatar_id': avatarId,
      'seat_number': seatNumber,
      'status': status.name,
      'joined_at': joinedAt.toIso8601String(),
      'last_seen_at': lastSeenAt?.toIso8601String(),
    };
  }
}
