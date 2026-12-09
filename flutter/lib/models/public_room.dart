enum PublicRoomLockMode {
  open,
  closed,
  password,
}

enum PublicRoomGameStatus {
  waiting,
  inProgress,
  finished,
}

class PublicRoom {
  final String roomId;
  final String roomName;
  final int capacity;
  final int playerCount;
  final PublicRoomLockMode lockMode;
  final PublicRoomGameStatus gameStatus;

  const PublicRoom({
    required this.roomId,
    required this.roomName,
    required this.capacity,
    required this.playerCount,
    required this.lockMode,
    required this.gameStatus,
  });

  bool get isFull => playerCount >= capacity;

  bool get isPasswordProtected =>
      lockMode == PublicRoomLockMode.password;

  factory PublicRoom.fromJson(Map<String, dynamic> json) {
    final lockModeValue = json['lockMode'] as String;
    final gameStatusValue = json['gameStatus'] as String;

    return PublicRoom(
      roomId: json['roomId'] as String,
      roomName: json['roomName'] as String,
      capacity: (json['capacity'] as num).toInt(),
      playerCount: (json['playerCount'] as num).toInt(),
      lockMode: PublicRoomLockMode.values.firstWhere(
        (mode) => mode.name == lockModeValue,
      ),
      gameStatus: PublicRoomGameStatus.values.firstWhere(
        (status) {
          switch (status) {
            case PublicRoomGameStatus.waiting:
              return gameStatusValue == 'waiting';
            case PublicRoomGameStatus.inProgress:
              return gameStatusValue == 'in_progress';
            case PublicRoomGameStatus.finished:
              return gameStatusValue == 'finished';
          }
        },
      ),
    );
  }
}
