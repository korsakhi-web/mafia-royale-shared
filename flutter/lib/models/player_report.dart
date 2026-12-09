enum PlayerReportStatus {
  pending,
  reviewing,
  resolved,
  rejected,
}

enum PlayerReportReason {
  cheating,
  harassment,
  offensiveName,
  inappropriateBehavior,
  spam,
  other,
}

class PlayerReport {
  final String id;
  final String reporterId;
  final String reportedUserId;
  final String? roomId;
  final PlayerReportReason reason;
  final String description;
  final PlayerReportStatus status;
  final String? reviewedBy;
  final String? reviewNote;
  final DateTime createdAt;
  final DateTime? reviewedAt;

  const PlayerReport({
    required this.id,
    required this.reporterId,
    required this.reportedUserId,
    this.roomId,
    required this.reason,
    required this.description,
    this.status = PlayerReportStatus.pending,
    this.reviewedBy,
    this.reviewNote,
    required this.createdAt,
    this.reviewedAt,
  });

  factory PlayerReport.fromJson(Map<String, dynamic> json) {
    return PlayerReport(
      id: json['id'] as String,
      reporterId: json['reporter_id'] as String,
      reportedUserId: json['reported_user_id'] as String,
      roomId: json['room_id'] as String?,
      reason: PlayerReportReason.values.firstWhere(
        (item) => item.name == json['reason'],
        orElse: () => PlayerReportReason.other,
      ),
      description: json['description'] as String,
      status: PlayerReportStatus.values.firstWhere(
        (item) => item.name == json['status'],
        orElse: () => PlayerReportStatus.pending,
      ),
      reviewedBy: json['reviewed_by'] as String?,
      reviewNote: json['review_note'] as String?,
      createdAt: DateTime.parse(json['created_at'] as String),
      reviewedAt: json['reviewed_at'] == null
          ? null
          : DateTime.parse(json['reviewed_at'] as String),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'reporter_id': reporterId,
      'reported_user_id': reportedUserId,
      'room_id': roomId,
      'reason': reason.name,
      'description': description,
      'status': status.name,
      'reviewed_by': reviewedBy,
      'review_note': reviewNote,
      'created_at': createdAt.toIso8601String(),
      'reviewed_at': reviewedAt?.toIso8601String(),
    };
  }
}
