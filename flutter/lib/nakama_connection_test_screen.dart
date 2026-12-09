import 'package:flutter/material.dart';
import 'services/nakama_service.dart';

enum ConnectionTestStatus {
  idle,
  checking,
  success,
  failure,
}

class NakamaConnectionTestScreen extends StatefulWidget {
  const NakamaConnectionTestScreen({super.key});

  @override
  State<NakamaConnectionTestScreen> createState() =>
      _NakamaConnectionTestScreenState();
}

class _NakamaConnectionTestScreenState
    extends State<NakamaConnectionTestScreen> {
  ConnectionTestStatus _status = ConnectionTestStatus.idle;

  Future<void> _checkConnection() async {
    if (_status == ConnectionTestStatus.checking) return;

    setState(() {
      _status = ConnectionTestStatus.checking;
    });

    try {
      final connected = await NakamaService.checkConnection();

      if (!mounted) return;

      setState(() {
        _status = connected
            ? ConnectionTestStatus.success
            : ConnectionTestStatus.failure;
      });
    } catch (_) {
      if (!mounted) return;

      setState(() {
        _status = ConnectionTestStatus.failure;
      });
    }
  }

  String get _statusMessage {
    switch (_status) {
      case ConnectionTestStatus.idle:
        return 'هنوز آزمایشی انجام نشده است';
      case ConnectionTestStatus.checking:
        return 'در حال بررسی اتصال به سرور...';
      case ConnectionTestStatus.success:
        return 'اتصال به سرور Nakama برقرار است';
      case ConnectionTestStatus.failure:
        return 'اتصال به سرور برقرار نشد';
    }
  }

  Color get _statusColor {
    switch (_status) {
      case ConnectionTestStatus.idle:
      case ConnectionTestStatus.checking:
        return Colors.white70;
      case ConnectionTestStatus.success:
        return Colors.greenAccent;
      case ConnectionTestStatus.failure:
        return Colors.redAccent;
    }
  }

  IconData get _statusIcon {
    switch (_status) {
      case ConnectionTestStatus.idle:
        return Icons.cloud_outlined;
      case ConnectionTestStatus.checking:
        return Icons.sync;
      case ConnectionTestStatus.success:
        return Icons.cloud_done;
      case ConnectionTestStatus.failure:
        return Icons.cloud_off;
    }
  }

  @override
  Widget build(BuildContext context) {
    final isChecking = _status == ConnectionTestStatus.checking;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        backgroundColor: const Color(0xFF071A35),
        appBar: AppBar(
          title: const Text('آزمایش اتصال Nakama'),
          backgroundColor: const Color(0xFF071A35),
          foregroundColor: const Color(0xFFFFD477),
          elevation: 0,
        ),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(
                  _statusIcon,
                  size: 76,
                  color: _statusColor,
                ),
                const SizedBox(height: 28),
                Text(
                  _statusMessage,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: _statusColor,
                    fontSize: 18,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 36),
                SizedBox(
                  width: double.infinity,
                  height: 52,
                  child: ElevatedButton(
                    onPressed: isChecking ? null : _checkConnection,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFFFFD477),
                      foregroundColor: const Color(0xFF071A35),
                      disabledBackgroundColor: Colors.grey,
                    ),
                    child: isChecking
                        ? const SizedBox(
                            width: 22,
                            height: 22,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Color(0xFF071A35),
                            ),
                          )
                        : const Text(
                            'بررسی اتصال',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                  ),
                ),
                const SizedBox(height: 20),
                const Text(
                  'این آزمایش فقط وضعیت ارتباط gRPC با سرور را بررسی می‌کند. '
                  'احراز هویت و اعتبار نشست کاربر در این آزمایش انجام نمی‌شود.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: Colors.white54,
                    fontSize: 12,
                    height: 1.8,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
