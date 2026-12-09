class RoomGod {
  final String userId;
  final String displayName;
  final String? avatarId;
  final int seatNumber;

  const RoomGod({
    required this.userId,
    required this.displayName,
    this.avatarId,
    required this.seatNumber,
  }) : assert(seatNumber == 17 || seatNumber == 18);

  factory RoomGod.fromJson(Map<String, dynamic> json) {
    return RoomGod(
      userId: json['user_id'] as String,
      displayName: json['display_name'] as String,
      avatarId: json['avatar_id'] as String?,
      seatNumber: json['seat_number'] as int,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'user_id': userId,
      'display_name': displayName,
      'avatar_id': avatarId,
      'seat_number': seatNumber,
    };
  }
}
