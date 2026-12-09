import 'package:flutter/material.dart';
import 'game_room_page.dart';
import 'models/game_room.dart';

class RoomPreviewPage extends StatelessWidget {
  final GameRoom room;

  const RoomPreviewPage({
    super.key,
    required this.room,
  });

  static const Color gold = Color(0xFFFFD36A);
  static const Color navy = Color(0xFF071A35);

  Widget _seatCard({
    required String title,
    required String name,
    required bool occupied,
  }) {
    return Container(
      decoration: BoxDecoration(
        color: occupied ? const Color(0xFF173B50) : navy,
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
            color: Colors.white,
            size: 24,
          ),
          const SizedBox(height: 5),
          Text(
            name,
            textAlign: TextAlign.center,
            style: const TextStyle(color: Colors.white, fontSize: 10),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final count = room.players.length;
    final capacity = room.capacity;
    final gods = room.gods;
    final specialMembers = room.specialMembers;
    final members = room.players
        .map((player) => player.displayName)
        .toList();

    return Scaffold(
      backgroundColor: const Color(0xFF050D1A),
      appBar: AppBar(
        backgroundColor: navy,
        foregroundColor: gold,
        centerTitle: true,
        title: const Text('پیش‌نمایش اتاق'),
      ),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  Text(
                    room.name,
                    style: const TextStyle(
                      color: gold,
                      fontSize: 22,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'بازیکنان حاضر: $count از $capacity',
                    style: const TextStyle(
                      color: Colors.white70,
                      fontSize: 15,
                    ),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'اطلاعات اعضا در این نسخه آزمایشی است',
                    style: TextStyle(
                      color: Colors.orangeAccent,
                      fontSize: 12,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Text(
                    specialMembers.isEmpty
                        ? 'ناظر یا فرد ویژه‌ای در اتاق نیست'
                        : 'افراد ویژه: ${specialMembers.map((member) => '${member.displayName} (${member.role})').join('، ')}',
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.white70),
                  ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(horizontal: 14),
                children: [
                  const Text(
                    'بازیکنان عادی',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: gold,
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 10),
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
                      final occupied = index < members.length;

                      return _seatCard(
                        title: 'صندلی ${index + 1}',
                        name: occupied ? members[index] : 'خالی',
                        occupied: occupied,
                      );
                    },
                  ),
                  const SizedBox(height: 22),
                  const Divider(color: gold),
                  const Text(
                    'جایگاه‌های خدا',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: gold,
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: List.generate(2, (index) {
                      final seatNumber = index + 17;
                      final matchingGod = gods.where(
                        (item) => item.seatNumber == seatNumber,
                      );
                      final god = matchingGod.isEmpty
                          ? null
                          : matchingGod.first;

                      return Expanded(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 4),
                          child: _seatCard(
                            title: 'جایگاه خدا $seatNumber',
                            name: god?.displayName ?? 'خالی',
                            occupied: god != null,
                          ),
                        ),
                      );
                    }),
                  ),
                  const SizedBox(height: 22),
                  const Divider(color: gold),
                  const Text(
                    'افراد ویژه و ناظران',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: gold,
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 10),
                  if (specialMembers.isEmpty)
                    const Padding(
                      padding: EdgeInsets.all(12),
                      child: Text(
                        'هنوز فرد ویژه‌ای وارد اتاق نشده است',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: Colors.white70),
                      ),
                    ),
                  ...specialMembers.map(
                    (member) => Card(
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
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(16),
              decoration: const BoxDecoration(
                color: navy,
                border: Border(top: BorderSide(color: gold, width: 0.5)),
              ),
              child: ElevatedButton(
                onPressed: count >= capacity
                    ? null
                    : () {
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => GameRoomPage(
                              initialPlayers: members,
                              room: room,
                            ),
                          ),
                        );
                      },
                style: ElevatedButton.styleFrom(
                  backgroundColor: gold,
                  foregroundColor: navy,
                  padding: const EdgeInsets.symmetric(vertical: 15),
                ),
                child: Text(
                  count >= capacity ? 'ظرفیت اتاق تکمیل است' : 'پیوستن به اتاق',
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
