class AppUser {
  final String id;
  final String username;
  final String displayName;
  final String? email;
  final String? avatarCharacterId;
  final DateTime? createdAt;
  final int? referralCode;

  // Legacy fields retained while old profile screens are migrated.
  final String? recoveryEmail;
  final bool recoveryEmailVerified;
  final String? appearanceCharacterId;

  const AppUser({
    required this.id,
    required this.username,
    required this.displayName,
    this.email,
    this.avatarCharacterId,
    this.createdAt,
    this.referralCode,
    this.recoveryEmail,
    this.recoveryEmailVerified = false,
    this.appearanceCharacterId,
  });

  factory AppUser.fromJson(Map<String, dynamic> json) {
    return AppUser(
      id: json['id'] as String,
      username: json['username'] as String,
      displayName: (json['display_name'] ?? json['displayName']) as String,
      email: json['email'] as String?,
      avatarCharacterId: (json['avatar_character'] ??
          json['avatar_character_id'] ??
          json['appearance_character_id']) as String?,
      recoveryEmail: json['recovery_email'] as String?,
      recoveryEmailVerified:
          json['recovery_email_verified'] as bool? ?? false,
      appearanceCharacterId: json['appearance_character_id'] as String?,
      createdAt: json['created_at'] != null
          ? DateTime.parse(json['created_at'] as String)
          : null,
      referralCode: json['referral_code'] == null
          ? null
          : int.tryParse(json['referral_code'].toString()),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'username': username,
        'display_name': displayName,
        'email': email,
        'avatar_character': avatarCharacterId,
        'created_at': createdAt?.toIso8601String(),
        'referral_code': referralCode,
      };
}
