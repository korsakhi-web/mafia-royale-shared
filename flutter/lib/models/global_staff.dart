import 'roles/global_role.dart';

class GlobalStaff {
  final String id;
  final String userId;
  final GlobalRole role;
  final String appointedBy;
  final DateTime appointedAt;
  final bool isActive;

  const GlobalStaff({
    required this.id,
    required this.userId,
    required this.role,
    required this.appointedBy,
    required this.appointedAt,
    this.isActive = true,
  });

  factory GlobalStaff.fromJson(Map<String, dynamic> json) {
    return GlobalStaff(
      id: json['id'] as String,
      userId: json['user_id'] as String,
      role: GlobalRole.values.firstWhere(
        (item) => item.name == json['role'],
        orElse: () => GlobalRole.moderator,
      ),
      appointedBy: json['appointed_by'] as String,
      appointedAt: DateTime.parse(json['appointed_at'] as String),
      isActive: json['is_active'] as bool? ?? true,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'user_id': userId,
      'role': role.name,
      'appointed_by': appointedBy,
      'appointed_at': appointedAt.toIso8601String(),
      'is_active': isActive,
    };
  }
}
