import { describe, expect, it } from 'vitest';
import { normalizeTrMobile, splitFullName, validateProfilePatch } from '@/lib/profile/validate';
import { OTHER_DEPARTMENT } from '@/lib/faculty';

const valid = {
  firstName: 'Ayşe',
  lastName: 'Yılmaz',
  department: 'Turizm İşletmeciliği',
  classYear: '3',
  phone: '0532 000 01 84',
};

describe('profile validation', () => {
  it('accepts a valid patch and normalizes the phone', () => {
    const result = validateProfilePatch(valid);
    expect(result).toEqual({
      ok: true,
      data: {
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        fullName: 'Ayşe Yılmaz',
        department: 'Turizm İşletmeciliği',
        classYear: '3',
        phone: '+905320000184',
      },
    });
  });

  it.each([
    [{ firstName: '' }, 'firstName'],
    [{ firstName: '<script>' }, 'firstName'],
    [{ lastName: '' }, 'lastName'],
    [{ department: 'Tıp' }, 'department'],
    [{ department: OTHER_DEPARTMENT, otherDepartment: 'x' }, 'otherDepartment'],
    [{ classYear: '9' }, 'classYear'],
    [{ phone: '' }, 'phone'],
    [{ phone: '0212 000 00 00' }, 'phone'],
  ])('rejects %o on field %s', (patch, field) => {
    const result = validateProfilePatch({ ...valid, ...patch });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe(field);
  });

  it('accepts a free-text department under "Diğer"', () => {
    const result = validateProfilePatch({ ...valid, department: OTHER_DEPARTMENT, otherDepartment: '  İktisat  ' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.department).toBe('İktisat');
  });

  it('splits full names and normalizes TR mobiles', () => {
    expect(splitFullName('  Ali  Veli Can ')).toEqual({ firstName: 'Ali', lastName: 'Veli Can' });
    expect(splitFullName('')).toEqual({ firstName: '', lastName: '' });
    expect(normalizeTrMobile('+90 532 000 01 84')).toBe('5320000184');
    expect(normalizeTrMobile('05320000184')).toBe('5320000184');
  });
});
