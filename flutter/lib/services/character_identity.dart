class CharacterIdentity {
  CharacterIdentity._();

  static String displayName(String? characterId) {
    switch ((characterId ?? '').trim().toLowerCase()) {
      case 'victor_black':
        return 'Victor Black';
      case 'victoria_rossi':
        return 'Victoria Rossi';
      case 'don_carlo':
        return 'Don Carlo';
      case 'alexia_morgan':
        return 'Alexia Morgan';
      case 'arthur_graves':
        return 'Arthur Graves';
      default:
        return 'Victor Black';
    }
  }
}
