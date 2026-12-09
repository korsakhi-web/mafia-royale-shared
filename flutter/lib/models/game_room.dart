import 'room_player.dart';
import 'room_god.dart';
import 'room_special_member.dart';

enum GameRoomStatus {
  waiting,
  starting,
  playing,
  finished,
  closed,
}

enum GameRoomLighting {
  day,
  dusk,
}

extension GameRoomLightingX on GameRoomLighting {
  bool get isDim => this == GameRoomLighting.dusk;
}

class GameRoom {
  final String id;
  final String name;
  final String groupId;
  final String creatorId;
  final int capacity;
  final int playerCount;
  final GameRoomStatus status;
  final bool isPrivate;
  final String? password;
  final DateTime createdAt;
  final GameRoomLighting lighting;
  final List<RoomPlayer> players;
  final List<RoomGod> gods;
  final List<RoomSpecialMember> specialMembers;

  const GameRoom({
    required this.id,
    required this.name,
    required this.groupId,
    required this.creatorId,
    this.capacity = 16,
    this.playerCount = 0,
    this.status = GameRoomStatus.waiting,
    this.isPrivate = false,
    this.password,
    required this.createdAt,
    this.lighting = GameRoomLighting.day,
    this.players = const [],
    this.gods = const [],
    this.specialMembers = const [],
  });

  factory GameRoom.fromJson(Map<String, dynamic> json) {
    return GameRoom(
      id: json['id'] as String,
      name: json['name'] as String,
      groupId: json['group_id'] as String,
      creatorId: json['creator_id'] as String,
      capacity: json['capacity'] as int? ?? 16,
      playerCount: json['player_count'] as int? ?? 0,
      status: GameRoomStatus.values.firstWhere(
        (item) => item.name == json['status'],
        orElse: () => GameRoomStatus.waiting,
      ),
      isPrivate: json['is_private'] as bool? ?? false,
      password: json['password'] as String?,
      createdAt: DateTime.parse(json['created_at'] as String),
      lighting: GameRoomLighting.values.firstWhere(
        (item) => item.name == json['lighting'],
        orElse: () => GameRoomLighting.day,
      ),
      players: (json['players'] as List<dynamic>? ?? [])
          .map((item) => RoomPlayer.fromJson(
                Map<String, dynamic>.from(item as Map),
              ))
          .toList(),
      gods: (json['gods'] as List<dynamic>? ?? [])
          .map((item) => RoomGod.fromJson(
                Map<String, dynamic>.from(item as Map),
              ))
          .toList(),
      specialMembers:
          (json['special_members'] as List<dynamic>? ?? [])
              .map((item) => RoomSpecialMember.fromJson(
                    Map<String, dynamic>.from(item as Map),
                  ))
              .toList(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'group_id': groupId,
      'creator_id': creatorId,
      'capacity': capacity,
      'player_count': playerCount,
      'status': status.name,
      'is_private': isPrivate,
      'password': password,
      'created_at': createdAt.toIso8601String(),
      'lighting': lighting.name,
      'players': players.map((item) => item.toJson()).toList(),
      'gods': gods.map((item) => item.toJson()).toList(),
      'special_members':
          specialMembers.map((item) => item.toJson()).toList(),
    };
  }
}
