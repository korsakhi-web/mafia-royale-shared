import 'dart:convert';

import 'package:nakama/nakama.dart';
import '../models/public_room.dart';
// ignore: implementation_imports
import 'package:nakama/src/api/api.dart' as google;

class NakamaService {
  // Last confirmed laptop Wi-Fi address from the project notes. This is a
  // LAN endpoint and must be updated if the laptop receives a new address.
  static const String host = '127.0.0.1';

  // Creating the gRPC client does not create a player WebSocket session.
  // Match/socket operations must only be started after a validated identity
  // has been exchanged for a real Nakama session by the server-side bridge.
  static final NakamaGrpcClient client = getNakamaClient(
    host: host,
    ssl: false,
    serverKey: '909f51d1fe5ded25108895625acde376b99025e9fa242ad610dfd2ae1c498fbd',
    httpPort: 17453,
    grpcPort: 17454,
  ) as NakamaGrpcClient;

  static Future<bool> checkConnection() async {
    try {
      await client.rawGrpcClient.healthcheck(google.Empty());
      return true;
    } catch (_) {
      return false;
    }
  }


  static Future<Session> refreshSession({
    required Session session,
  }) async {
    if (session.isRefreshExpired) {
      throw StateError('Nakama refresh session has expired.');
    }

    return client.sessionRefresh(session: session);
  }

  static Future<List<PublicRoom>> getPublicRooms({
    required Session session,
  }) async {
    if (session.isExpired) {
      throw StateError('Nakama session has expired.');
    }

    final response = await client.rpc(
      session: session,
      id: 'rooms_list_public',
    );

    if (response == null || response.isEmpty) {
      throw const FormatException('Empty response from rooms_list_public.');
    }

    final decoded = jsonDecode(response);

    if (decoded is! Map<String, dynamic> || decoded['ok'] != true) {
      throw const FormatException('Invalid public rooms response.');
    }

    final rawRooms = decoded['rooms'];

    if (rawRooms is! List) {
      throw const FormatException('Public rooms list is missing.');
    }

    return rawRooms.map((room) {
      if (room is! Map) {
        throw const FormatException('Invalid public room entry.');
      }

      return PublicRoom.fromJson(Map<String, dynamic>.from(room));
    }).toList(growable: false);
  }
}
