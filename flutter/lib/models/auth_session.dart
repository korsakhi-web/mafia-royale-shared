class AuthSession {
  final String userId;
  final DateTime? expiresAt;
  final DateTime? refreshExpiresAt;

  const AuthSession({
    required this.userId,
    this.expiresAt,
    this.refreshExpiresAt,
  });

  bool get isExpired {
    return expiresAt != null &&
        !expiresAt!.isAfter(DateTime.now());
  }
}
