import { describe, expect, it } from 'vitest';
import {
  evaluateReceiptUpload,
  looksLikeBankReceipt,
  parseReceiptText,
  RECEIPT_NOT_RECOGNIZED_ERROR,
  RECEIPT_UNREADABLE_ERROR,
  scoreReceiptMatch,
} from '@/lib/payments/ocr';

const IBAN = 'TR33 0006 1005 1978 6457 8413 26';
const expected = {
  expectedPaymentCode: 'ABN-7F2K',
  expectedRegistrationNo: 'ABN-2027-000184',
  expectedAmount: 850,
  expectedIban: IBAN,
  extractMethod: 'pdf-text' as const,
};

const perfect = `
  ÖRNEK BANKASI A.Ş. — HAVALE DEKONTU
  Gönderen: Ayşe Yılmaz
  Alıcı IBAN: ${IBAN}
  Açıklama: ABN-7F2K
  İşlem Tutarı: 850,00 TL
`;

describe('OCR receipt scoring', () => {
  it('scores a perfect receipt as strong', () => {
    const result = scoreReceiptMatch(perfect, expected);
    expect(result).toMatchObject({
      codeMatched: true,
      amountMatched: true,
      ibanMatched: true,
      confidence: 'strong',
      extractMethod: 'pdf-text',
    });
    expect(result.amount).toBe(850);
  });

  it('scores a receipt with the wrong amount and no IBAN as partial', () => {
    const text = 'HAVALE DEKONTU\nAçıklama: ABN-2027-000184\nTutar: 500,00 TL';
    const result = scoreReceiptMatch(text, expected);
    expect(result.codeMatched).toBe(true);
    expect(result.amountMatched).toBe(false);
    expect(result.ibanMatched).toBe(false);
    expect(result.confidence).toBe('partial');
  });

  it('scores unrelated text as weak', () => {
    const result = scoreReceiptMatch('Market fişi\nEkmek 15 TL\nSüt 40 TL', expected);
    expect(result.confidence).toBe('weak');
  });

  it('tolerates IBAN spacing and amount within 1 TL', () => {
    const text = `EFT\nIBAN: ${IBAN.replace(/\s/g, '')}\nTutar: 849,50 TL\nABN 7F2K`;
    const result = scoreReceiptMatch(text, expected);
    expect(result.ibanMatched).toBe(true);
    expect(result.amountMatched).toBe(true);
  });

  it('parseReceiptText extracts code, amount and IBAN', () => {
    const parsed = parseReceiptText(perfect, 'ABN-7F2K');
    expect(parsed.code).toBe('ABN-7F2K');
    expect(parsed.iban?.replace(/\s/g, '')).toBe(IBAN.replace(/\s/g, ''));
    expect(parsed.amount).toBe(850);
  });
});

describe('receipt upload gate', () => {
  const base = { method: 'pdf-text' as const, mime: 'application/pdf', pageCount: 1 };

  it('accepts strong/partial matches', () => {
    expect(evaluateReceiptUpload({ ...base, confidence: 'strong', text: perfect })).toEqual({ accept: true });
    expect(evaluateReceiptUpload({ ...base, confidence: 'partial', text: 'x' })).toEqual({ accept: true });
  });

  it('sends unreadable but verified files to review', () => {
    expect(
      evaluateReceiptUpload({ ...base, confidence: 'weak', text: '', method: 'empty', mime: 'image/png' })
    ).toEqual({ accept: true });
    expect(
      evaluateReceiptUpload({ ...base, confidence: 'weak', text: '', method: 'empty', mime: 'text/plain' })
    ).toEqual({ accept: false, error: RECEIPT_UNREADABLE_ERROR });
  });

  it('rejects readable text that is not a bank receipt', () => {
    const text = 'Market fişi Ekmek 15 TL';
    expect(looksLikeBankReceipt(text)).toBe(false);
    expect(evaluateReceiptUpload({ ...base, confidence: 'weak', text })).toEqual({
      accept: false,
      error: RECEIPT_NOT_RECOGNIZED_ERROR,
    });
  });
});
