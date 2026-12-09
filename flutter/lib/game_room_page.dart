import 'package:flutter/material.dart';
import 'models/game_room.dart';
import 'models/room_player.dart';
import 'models/room_god.dart';
import 'models/room_special_member.dart';

class GameRoomPage extends StatefulWidget {
  final GameRoom room;
  final List<String> initialPlayers;

  const GameRoomPage({
    super.key,
    required this.room,
    this.initialPlayers = const [],
  });

  @override
  State<GameRoomPage> createState() => _GameRoomPageState();
}

class _GameRoomPageState extends State<GameRoomPage> {
  static const Color gold = Color(0xFFFFD36A);
  static const Color navy = Color(0xFF071A35);

  late List<RoomPlayer?> mainSeats;
  late List<RoomGod?> godSeats;
  late List<RoomSpecialMember> specialMembers;

  int nextPlayerNumber = 1;
  int nextSpecialNumber = 1;

  @override
  void initState() {
    super.initState();

    mainSeats = List<RoomPlayer?>.filled(16, null);
    godSeats = List<RoomGod?>.filled(2, null);
    specialMembers = List<RoomSpecialMember>.from(
      widget.room.specialMembers,
    );

    for (final player in widget.room.players) {
      if (player.seatNumber >= 1 && player.seatNumber <= 16) {
        mainSeats[player.seatNumber - 1] = player;
      }
    }

    for (var i = 0; i < widget.initialPlayers.length && i < 16; i++) {
      if (mainSeats[i] == null) {
        mainSeats[i] = RoomPlayer(
          id: 'demo_player_${i + 1}',
          roomId: widget.room.id,
          userId: 'demo_user_${i + 1}',
          displayName: widget.initialPlayers[i],
          seatNumber: i + 1,
          status: RoomPlayerStatus.connected,
          joinedAt: DateTime.now(),
        );
      }
    }

    for (final god in widget.room.gods) {
      if (god.seatNumber == 17 || god.seatNumber == 18) {
        godSeats[god.seatNumber - 17] = god;
      }
    }

    nextPlayerNumber = mainSeats.where((p) => p != null).length + 1;
  }

  int get mainCount => mainSeats.where((p) => p != null).length;

  void _addPlayer() {
    final emptySeat = mainSeats.indexWhere((p) => p == null);

    if (emptySeat == -1) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('هر ۱۶ صندلی اصلی پر است')),
      );
      return;
    }

    setState(() {
      final number = nextPlayerNumber++;
      mainSeats[emptySeat] = RoomPlayer(
        id: 'demo_player_$number',
        roomId: widget.room.id,
        userId: 'demo_user_$number',
        displayName: 'بازیکن آزمایشی $number',
        seatNumber: emptySeat + 1,
        status: RoomPlayerStatus.connected,
        joinedAt: DateTime.now(),
      );
    });
  }

  void _addSpecialMember() {
    setState(() {
      final number = nextSpecialNumber++;
      specialMembers.add(
        RoomSpecialMember(
          userId: 'demo_special_$number',
          displayName: 'کاربر ویژه آزمایشی $number',
          role: 'ناظر',
        ),
      );
    });
  }

  void _leaveMainSeat(int index) {
    if (mainSeats[index] == null) return;

    setState(() {
      mainSeats[index] = null;
    });
  }

  void _leaveSpecialMember(int index) {
    setState(() {
      specialMembers.removeAt(index);
    });
  }

  void _startGame() {
    if (mainCount != 16) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('برای شروع بازی باید هر ۱۶ صندلی اصلی پر باشد'),
        ),
      );
      return;
    }

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('شرایط تعداد بازیکنان برای شروع بازی برقرار است'),
      ),
    );
  }

  Widget _seatCard({
    required String title,
    required String name,
    required bool occupied,
    required bool isDim,
    VoidCallback? onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        decoration: BoxDecoration(
          color: occupied
              ? const Color(0xFF173B50)
              : (isDim ? navy : const Color(0xFFDCE5EF)),
          border: Border.all(color: gold, width: 0.7),
          borderRadius: BorderRadius.circular(12),
        ),
        padding: const EdgeInsets.all(5),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              title,
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: gold,
                fontWeight: FontWeight.bold,
                fontSize: 12,
              ),
            ),
            const SizedBox(height: 7),
            Icon(
              occupied ? Icons.person : Icons.event_seat,
              color: occupied ? Colors.white : (isDim ? Colors.white : navy),
              size: 25,
            ),
            const SizedBox(height: 5),
            Text(
              name,
              textAlign: TextAlign.center,
              style: TextStyle(
                color: occupied ? Colors.white : (isDim ? Colors.white70 : navy),
                fontSize: 10,
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDim = widget.room.lighting.isDim;
    final pageBackground = isDim
        ? const Color(0xFF050D1A)
        : const Color(0xFFF1F4F8);
    final barBackground = isDim
        ? navy
        : const Color(0xFFE1E8F0);
    final foreground = isDim
        ? gold
        : const Color(0xFF17324D);

    return Scaffold(
      backgroundColor: pageBackground,
      appBar: AppBar(
        backgroundColor: barBackground,
        foregroundColor: foreground,
        centerTitle: true,
        title: Text(widget.room.name),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(14),
          child: Column(
            children: [
              Text(
                'بازیکنان اصلی: $mainCount از ۱۶',
                style: TextStyle(
                  color: foreground,
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 16),
              GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: 16,
                gridDelegate:
                    const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 4,
                  crossAxisSpacing: 8,
                  mainAxisSpacing: 8,
                  childAspectRatio: 0.9,
                ),
                itemBuilder: (context, index) {
                  final player = mainSeats[index];

                  return _seatCard(
                    title: 'صندلی ${index + 1}',
                    name: player?.displayName ?? 'خالی',
                    occupied: player != null,
                    isDim: isDim,
                    onTap: player == null
                        ? null
                        : () => _leaveMainSeat(index),
                  );
                },
              ),
              const SizedBox(height: 24),
              const Divider(color: gold),
              Text(
                'جایگاه‌های خدا',
                style: TextStyle(
                  color: foreground,
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 10),
              Row(
                children: List.generate(2, (index) {
                  final god = godSeats[index];

                  return Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      child: _seatCard(
                        title: 'جایگاه خدا ${index + 17}',
                        name: god?.displayName ?? 'خالی',
                        occupied: god != null,
                        isDim: isDim,
                      ),
                    ),
                  );
                }),
              ),
              const SizedBox(height: 24),
              const Divider(color: gold),
              Text(
                'افراد ویژه و ناظران',
                style: TextStyle(
                  color: foreground,
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 10),
              if (specialMembers.isEmpty)
                Text(
                  'هنوز فرد ویژه‌ای وارد اتاق نشده است',
                  style: TextStyle(color: foreground),
                ),
              ...List.generate(specialMembers.length, (index) {
                final member = specialMembers[index];

                return Card(
                  color: const Color(0xFF26334A),
                  child: ListTile(
                    leading: const CircleAvatar(
                      backgroundColor: gold,
                      child: Icon(Icons.visibility, color: navy),
                    ),
                    title: Text(
                      member.displayName,
                      style: const TextStyle(color: Colors.white),
                    ),
                    subtitle: Text(
                      member.role,
                      style: const TextStyle(color: gold),
                    ),
                    trailing: IconButton(
                      icon: const Icon(
                        Icons.logout,
                        color: Colors.redAccent,
                      ),
                      onPressed: () => _leaveSpecialMember(index),
                    ),
                  ),
                );
              }),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: _addPlayer,
                child: const Text('ورود بازیکن آزمایشی'),
              ),
              const SizedBox(height: 8),
              ElevatedButton(
                onPressed: _addSpecialMember,
                child: const Text('ورود فرد ویژه آزمایشی'),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: mainCount == 16 ? _startGame : null,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: gold,
                    foregroundColor: navy,
                    padding: const EdgeInsets.all(15),
                  ),
                  child: const Text('شروع بازی'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
