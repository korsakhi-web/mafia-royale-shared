
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'services/auth/supabase_auth_provider.dart';
import 'services/auth/secure_supabase_local_storage.dart';
import 'loading_screen.dart';
import 'core/app_services.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await _configureSupabase();
  runApp(const MafiaApp());
}

Future<void> _configureSupabase() async {
  const supabaseUrl = String.fromEnvironment('SUPABASE_URL');
  const publishableKey = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');
  const recoveryRedirect = String.fromEnvironment('SUPABASE_RECOVERY_REDIRECT');

  if (supabaseUrl.isEmpty || publishableKey.isEmpty) return;

  try {
    await Supabase.initialize(
      url: supabaseUrl,
      publishableKey: publishableKey,
      debug: false,
      authOptions: const FlutterAuthClientOptions(
        localStorage: SecureSupabaseLocalStorage(),
      ),
    );
    AppServices.instance.configureAuthProvider(
      SupabaseAuthProvider(
        client: Supabase.instance.client,
        passwordRecoveryRedirectTo:
            recoveryRedirect.isEmpty ? null : recoveryRedirect,
      ),
    );
  } catch (_) {
    // Fail closed: the game can still open, but authenticated operations remain
    // unavailable until valid public Supabase configuration is supplied.
  }
}

class MafiaApp extends StatelessWidget {
  const MafiaApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Mafia',
      theme: ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: const Color(0xFF101827),
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF2589FF),
          brightness: Brightness.dark,
        ),
        useMaterial3: true,
      ),
      home: const LoadingScreen(),
    );
  }
}

class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 45),
              const Icon(
                Icons.masks_rounded,
                size: 75,
                color: Color(0xFF2589FF),
              ),
              const SizedBox(height: 20),
              const Text(
                'MAFIA',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 34,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 5,
                ),
              ),
              const SizedBox(height: 10),
              const Text(
                'به دنیای مافیا خوش آمدی',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 16,
                  color: Colors.white60,
                ),
              ),
              const Spacer(),
              _menuButton(
                icon: Icons.add_circle_outline,
                title: 'ساخت اتاق',
                onTap: () {},
              ),
              const SizedBox(height: 16),
              _menuButton(
                icon: Icons.login_rounded,
                title: 'ورود به اتاق',
                onTap: () {},
              ),
              const SizedBox(height: 16),
              _menuButton(
                icon: Icons.settings_outlined,
                title: 'تنظیمات',
                onTap: () {},
              ),
              const Spacer(),
              const Text(
                'MAFIA GAME',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: Colors.white30,
                  letterSpacing: 3,
                  fontSize: 11,
                ),
              ),
              const SizedBox(height: 20),
            ],
          ),
        ),
      ),
    );
  }

  Widget _menuButton({
    required IconData icon,
    required String title,
    required VoidCallback onTap,
  }) {
    return SizedBox(
      height: 62,
      child: FilledButton.icon(
        onPressed: onTap,
        icon: Icon(icon),
        label: Text(
          title,
          style: const TextStyle(
            fontSize: 17,
            fontWeight: FontWeight.w600,
          ),
        ),
        style: FilledButton.styleFrom(
          backgroundColor: const Color(0xFF1769C2),
          foregroundColor: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
        ),
      ),
    );
  }
}
