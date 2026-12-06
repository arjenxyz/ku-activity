import { describe, expect, it } from 'vitest';
import { isApprovalQrCode, renderApprovalQrPng } from '@/lib/qr/qr-service';

describe('registration approval QR codes', () => {
  it('accepts and normalizes the generated high-entropy format', () => {
    expect(isApprovalQrCode('KU-0123456789ABCDEF01234567')).toBe(true);
    expect(isApprovalQrCode(' ku-0123456789abcdef01234567 ')).toBe(true);
    expect(isApprovalQrCode('KU-1234')).toBe(false);
    expect(isApprovalQrCode('KU-0123456789ABCDEF0123456G')).toBe(false);
  });

  it('renders only valid approval codes as PNG', async () => {
    const png = await renderApprovalQrPng('KU-0123456789ABCDEF01234567');
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    await expect(renderApprovalQrPng('KU-1234')).rejects.toThrow('Geçersiz onay kodu');
  });
});
