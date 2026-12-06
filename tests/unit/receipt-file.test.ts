import { describe, expect, it } from 'vitest';
import {
  isAllowedReceiptFile,
  resolveVerifiedReceiptMime,
  sniffReceiptMime,
} from '@/lib/payments/receipt-file';

const PDF = Buffer.from('%PDF-1.7\n%âãÏÓ\n1 0 obj\n', 'latin1');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);
const HTML = Buffer.from('<html><script>alert(1)</script></html>');

describe('receipt magic-byte sniffing', () => {
  it('detects PDF, PNG, JPEG and WEBP', () => {
    expect(sniffReceiptMime(PDF)).toBe('application/pdf');
    expect(sniffReceiptMime(PNG)).toBe('image/png');
    expect(sniffReceiptMime(JPEG)).toBe('image/jpeg');
    expect(sniffReceiptMime(WEBP)).toBe('image/webp');
  });

  it('returns null for unknown content', () => {
    expect(sniffReceiptMime(HTML)).toBeNull();
    expect(sniffReceiptMime(Buffer.alloc(0))).toBeNull();
  });
});

describe('receipt file acceptance', () => {
  it('accepts allowed extensions with matching or generic MIME', () => {
    expect(isAllowedReceiptFile({ name: 'dekont.pdf', type: 'application/pdf' })).toBe(true);
    expect(isAllowedReceiptFile({ name: 'DEKONT.JPG', type: '' })).toBe(true);
    expect(isAllowedReceiptFile({ name: 'a.png', type: 'application/octet-stream' })).toBe(true);
  });

  it('rejects other extensions and MIME types', () => {
    expect(isAllowedReceiptFile({ name: 'dekont.html', type: 'text/html' })).toBe(false);
    expect(isAllowedReceiptFile({ name: 'dekont.exe', type: '' })).toBe(false);
    expect(isAllowedReceiptFile({ name: 'dekont', type: 'application/pdf' })).toBe(false);
    expect(isAllowedReceiptFile({ name: 'dekont.pdf', type: 'text/html' })).toBe(false);
  });

  it('verifies content against the declared type', () => {
    expect(resolveVerifiedReceiptMime({ name: 'd.pdf', type: 'application/pdf' }, PDF)).toBe('application/pdf');
    expect(resolveVerifiedReceiptMime({ name: 'd.png', type: 'image/png' }, PNG)).toBe('image/png');
    // Image bytes under a .jpg name are fine (same family)…
    expect(resolveVerifiedReceiptMime({ name: 'd.jpg', type: 'image/jpeg' }, PNG)).toBe('image/png');
    // …but PDF bytes renamed to .png, or an image renamed to .pdf, are rejected.
    expect(resolveVerifiedReceiptMime({ name: 'd.png', type: 'image/png' }, PDF)).toBeNull();
    expect(resolveVerifiedReceiptMime({ name: 'd.pdf', type: 'application/pdf' }, JPEG)).toBeNull();
    // HTML disguised as a PDF is rejected.
    expect(resolveVerifiedReceiptMime({ name: 'd.pdf', type: 'application/pdf' }, HTML)).toBeNull();
    // Rejected extension even with valid bytes.
    expect(resolveVerifiedReceiptMime({ name: 'd.svg', type: 'image/svg+xml' }, PNG)).toBeNull();
  });
});
