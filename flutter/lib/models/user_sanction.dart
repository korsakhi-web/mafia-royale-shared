enum SanctionType {
  temporaryBan,
  permanentBan,
  chatMute,
}

enum SanctionStatus {
  active,
  expired,
  revoked,
}

class UserSanction {
  final String id;
  final String userId;
  final String issuedBy;
  final SanctionType type;
  final String reason;
  final DateTime issuedAt;
  final DateTime? expiresAt;
  final SanctionStatus status;
  final String? revokedBy;
  final DateTime? revokedAt;

  const UserSanction({
    required this.id,
    required this.userId,
    required this.issuedBy,
    required this.type,
    required this.reason,
    required this.issuedAt,
    this.expiresAt,
    this.status = SanctionStatus.active,
    this.revokedBy,
    this.revokedAt,
  });

  factory UserSanction.fromJson(Map<String, dynamic> json) {
    return UserSanction(
      id: json['id'] as String,
      userId: json['user_id'] as String,
      issuedBy: json['issued_by'] as String,
      type: SanctionType.values.firstWhere(
        (item) => item.name == json['type'],
      ),
      reason: json['reason'] as String,
      issuedAt: DateTime.parse(json['issued_at'] as String),
      expiresAt: json['expires_at'] == null
          ? null
          : DateTime.parse(json['expires_at'] as String),
      status: SanctionStatus.values.firstWhere(
        (item) => item.name == json['status'],
      ),
      revokedBy: json['revoked_by'] as String?,
      revokedAt: json['revoked_at'] == null
          ? null
          : DateTime.parse(json['revoked_at'] as String),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'user_id': userId,
      'issued_by': issuedBy,
      'type': type.name,
      'reason': reason,
      'issued_at': issuedAt.toIso8601String(),
      'expires_at': expiresAt?.toIso8601String(),
      'status': status.name,
      'revoked_by': revokedBy,
      'revoked_at': revokedAt?.toIso8601String(),
    };
  }
}
