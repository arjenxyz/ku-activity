import { describe, expect, it } from 'vitest';
import { emailProblem, nameProblem, newPasswordProblem, normalizeStudentNo, passwordStrength, STUDENT_NO_MAX, studentNoProblem, tidyName } from '@/lib/auth/field-checks';

describe('field checks', () => {
  it('e-mail', () => {
    expect(emailProblem('ad@ornek.com')).toBeNull();
    expect(emailProblem('ad@ornek')).toContain('Geçerli');
    expect(emailProblem('a d@ornek.com')).toContain('boşluk');
    expect(emailProblem('', 'en')).toBe('E-mail is required.');
  });

  it('names', () => {
    expect(nameProblem('Ayşe', 'first')).toBeNull();
    expect(nameProblem("O'Neil-Smith", 'last')).toBeNull();
    expect(nameProblem('A', 'first')).toContain('en az 2');
    expect(nameProblem('Ali3', 'first')).toContain('yalnızca harf');
    expect(tidyName('  ilknur   ışık ')).toBe('İlknur Işık');
  });

  it('student number: any length 3-32, letters, digits and - / .', () => {
    for (const ok of ['202100184', '20210018', 'B2112.10001', 'MU-2024/0007', '1234567890123456', 'ab1']) {
      expect(studentNoProblem(ok)).toBeNull();
    }
    expect(normalizeStudentNo(' ab 12-34 ')).toBe('AB12-34');
    expect(normalizeStudentNo('1'.repeat(40))).toHaveLength(STUDENT_NO_MAX);
    expect(studentNoProblem('')).toContain('gerekli');
    expect(studentNoProblem('12')).toContain('kısa');
    expect(studentNoProblem('12#45')).toContain('yalnızca');
    expect(studentNoProblem('-1234')).toContain('yalnızca');
    expect(studentNoProblem('<b>1</b>')).not.toBeNull();
  });

  it('password strength and minimum', () => {
    expect(passwordStrength('abc').score).toBe(0);
    expect(passwordStrength('abcdefg1').score).toBe(1);
    expect(passwordStrength('Abcdefgh12!x').score).toBe(3);
    expect(passwordStrength('12345678').score).toBe(0);
    expect(newPasswordProblem('kisa1')).toContain('8 karakter');
    expect(newPasswordProblem('aaaaaaaa')).toContain('zayıf');
    expect(newPasswordProblem('Bulusuruz2027')).toBeNull();
  });
});
