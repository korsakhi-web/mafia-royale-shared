enum GlobalRole {
  creator,
  deputy,
  seniorModerator,
  moderator,
  player,
}

extension GlobalRoleExtension on GlobalRole {
  String get label {
    switch (this) {
      case GlobalRole.creator:
        return 'مدیر کل';
      case GlobalRole.deputy:
        return 'معاون کل';
      case GlobalRole.seniorModerator:
        return 'ناظر ارشد';
      case GlobalRole.moderator:
        return 'کاربر ناظر';
      case GlobalRole.player:
        return 'بازیکن';
    }
  }

  bool get isGlobalStaff {
    return this != GlobalRole.player;
  }

  bool get canManageGlobalRoles {
    return this == GlobalRole.creator;
  }
}
