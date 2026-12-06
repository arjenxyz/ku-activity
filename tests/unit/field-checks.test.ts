import { describe, expect, it } from 'vitest';
import { emailProblem, nameProblem, newPasswordProblem, passwordStrength, studentNoProblem, tidyName } from '@/lib/auth/field-checks';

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

  it('student number', () => {
    expect(studentNoProblem('202100184')).toBeNull();
    expect(studentNoProblem('20210018')).toContain('8/9');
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
