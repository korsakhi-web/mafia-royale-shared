enum GroupRole {
  leader,
  deputy,
  member,
}

extension GroupRoleExtension on GroupRole {
  String get label {
    switch (this) {
      case GroupRole.leader:
        return 'لیدر گروه';
      case GroupRole.deputy:
        return 'معاون گروه';
      case GroupRole.member:
        return 'عضو گروه';
    }
  }
}
