/** Turkish check-in messages shown on the scanner screens (wording kept from the demo store). */
export const attendanceMessages = {
  allCardsDone: 'Tüm geçiş kartları tamamlandı',
  alreadyRecorded: 'Bu katılımcı için check-in zaten kayıtlı',
  recordedAllDone: 'Check-in kaydedildi · tüm kartlar tamam',
  recorded: 'Check-in kaydedildi',
  invalidInput: 'Geçersiz QR veya manuel kod',
  noEvent: 'Etkinlik seçilmedi',
  eventNotFound: 'Etkinlik bulunamadı',
  notAssigned: 'Bu etkinliğe atanmadın',
  passNotFound: 'QR veya manuel kod bulunamadı',
  failed: 'Check-in başarısız',
  noAssignedEvents: 'Sana atanmış etkinlik yok',
} as const;

export type AttendanceMessageKey = keyof typeof attendanceMessages;

export function getAttendanceMessage(key: string): string {
  return (attendanceMessages as Record<string, string>)[key] ?? '';
}

/** Result line after a scan, e.g. `“Otobüs” kaydedildi · sıradaki: Etkinlik alanı`. */
export function checkinResultMessage(input: {
  duplicate: boolean;
  completed: boolean;
  checkCardName: string | null;
  nextCheckCardName: string | null;
}): string {
  const { duplicate, completed, checkCardName: card, nextCheckCardName: next } = input;
  if (duplicate && completed) return attendanceMessages.allCardsDone;
  if (duplicate) return card ? `“${card}” zaten okutulmuş` : attendanceMessages.alreadyRecorded;
  if (completed) return card ? `“${card}” kaydedildi · tüm kartlar tamam` : attendanceMessages.recordedAllDone;
  return card ? `“${card}” kaydedildi${next ? ` · sıradaki: ${next}` : ''}` : attendanceMessages.recorded;
}
