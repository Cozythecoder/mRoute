/**
 * QR Code Tests
 * Comprehensive tests for QR code generation
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  generateQRCodeASCII,
  generateQRCodeText,
  generateQRCodeSVG,
  generateQRCodeDataURL,
  generateConnectionUrls,
} from '@mroute/core';
import type { QRCodeOptions } from '@mroute/core';

// Mock qrcode module - must be at top level, no variables
vi.mock('qrcode', () => ({
  toString: vi.fn(),
  toDataURL: vi.fn(),
}));

describe('QR Code Generation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ===== ASCII QR CODE TESTS =====

  describe('generateQRCodeASCII', () => {
    it('should generate ASCII QR code with URL', () => {
      const options: QRCodeOptions = {
        url: 'https://claude.ai/code?env=test-env',
      };

      const result = generateQRCodeASCII(options);

      expect(result).toContain('https://claude.ai/code?env=test-env');
      expect(result).toContain('█');
      expect(result).toContain('Scan with your mobile device');
    });

    it('should handle empty URL gracefully', () => {
      const options: QRCodeOptions = {
        url: '',
      };

      const result = generateQRCodeASCII(options);

      expect(result).toContain('█');
    });

    it('should handle very short URLs', () => {
      const options: QRCodeOptions = {
        url: 'a',
      };

      const result = generateQRCodeASCII(options);

      expect(result).toContain('a');
      expect(result).toContain('█');
    });

    it('should handle special characters in URL', () => {
      const options: QRCodeOptions = {
        url: 'https://example.com?key=value&other=test%20space',
      };

      const result = generateQRCodeASCII(options);

      expect(result).toContain('https://example.com?key=value&other=test%20space');
    });
  });

  // ===== TEXT QR CODE TESTS =====

  describe('generateQRCodeText', () => {
    it('should generate UTF8 QR code text', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toString).mockResolvedValue('UTF8 QR CODE TEXT');

      const options: QRCodeOptions = {
        url: 'https://claude.ai/code',
      };

      const result = await generateQRCodeText(options);

      expect(result).toBe('UTF8 QR CODE TEXT');
      expect(qrcode.toString).toHaveBeenCalledWith(
        'https://claude.ai/code',
        expect.objectContaining({
          type: 'utf8',
          errorCorrectionLevel: 'L',
          small: true,
        })
      );
    });

    it('should use custom error correction level', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toString).mockResolvedValue('QR CODE');

      const options: QRCodeOptions = {
        url: 'https://claude.ai/code',
        errorCorrectionLevel: 'H',
        small: false,
      };

      await generateQRCodeText(options);

      expect(qrcode.toString).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          errorCorrectionLevel: 'H',
          small: false,
        })
      );
    });

    it('should fallback to ASCII on qrcode module error', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toString).mockRejectedValue(new Error('Module not found'));

      const options: QRCodeOptions = {
        url: 'https://claude.ai/code',
      };

      const result = await generateQRCodeText(options);

      expect(result).toContain('█');
      expect(result).toContain('https://claude.ai/code');
    });
  });

  // ===== SVG QR CODE TESTS =====

  describe('generateQRCodeSVG', () => {
    it('should generate SVG QR code', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toString).mockResolvedValue('<svg>QR CODE SVG</svg>');

      const options: QRCodeOptions = {
        url: 'https://claude.ai/code',
      };

      const result = await generateQRCodeSVG(options);

      expect(result).toBe('<svg>QR CODE SVG</svg>');
      expect(qrcode.toString).toHaveBeenCalledWith(
        'https://claude.ai/code',
        expect.objectContaining({
          type: 'svg',
          errorCorrectionLevel: 'M',
        })
      );
    });

    it('should use medium error correction for SVG', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toString).mockResolvedValue('<svg></svg>');

      const options: QRCodeOptions = {
        url: 'https://claude.ai/code',
      };

      await generateQRCodeSVG(options);

      expect(qrcode.toString).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          errorCorrectionLevel: 'M',
        })
      );
    });

    it('should fallback to simple SVG on error', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toString).mockRejectedValue(new Error('Failed to generate'));

      const options: QRCodeOptions = {
        url: 'https://claude.ai/code',
      };

      const result = await generateQRCodeSVG(options);

      expect(result).toContain('<svg');
      expect(result).toContain('https://claude.ai/code');
    });

    it('should generate valid SVG structure in fallback', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toString).mockRejectedValue(new Error('Failed'));

      const options: QRCodeOptions = {
        url: 'https://claude.ai/code',
      };

      const result = await generateQRCodeSVG(options);

      expect(result).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(result).toContain('<rect');
      expect(result).toContain('<text');
    });
  });

  // ===== DATA URL QR CODE TESTS =====

  describe('generateQRCodeDataURL', () => {
    it('should generate data URL', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toDataURL).mockResolvedValue('data:image/png;base64,ABC123');

      const options: QRCodeOptions = {
        url: 'https://claude.ai/code',
      };

      const result = await generateQRCodeDataURL(options);

      expect(result).toBe('data:image/png;base64,ABC123');
      expect(qrcode.toDataURL).toHaveBeenCalledWith(
        'https://claude.ai/code',
        expect.objectContaining({
          width: 256,
          errorCorrectionLevel: 'M',
        })
      );
    });

    it('should use custom width', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toDataURL).mockResolvedValue('data:image/png;base64,ABC');

      const options: QRCodeOptions & { width?: number } = {
        url: 'https://claude.ai/code',
        width: 512,
      };

      await generateQRCodeDataURL(options);

      expect(qrcode.toDataURL).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          width: 512,
        })
      );
    });

    it('should return empty string on error', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toDataURL).mockRejectedValue(new Error('Failed'));

      const options: QRCodeOptions = {
        url: 'https://claude.ai/code',
      };

      const result = await generateQRCodeDataURL(options);

      expect(result).toBe('');
    });
  });

  // ===== CONNECTION URL TESTS =====

  describe('generateConnectionUrls', () => {
    it('should generate connection URL with environment ID', () => {
      const result = generateConnectionUrls('env-123-456');

      expect(result.connectUrl).toContain('env=env-123-456');
      expect(result.connectUrl).toContain('https://claude.ai/code');
    });

    it('should use custom base URL', () => {
      const result = generateConnectionUrls(
        'env-123',
        'https://staging.claude.ai'
      );

      expect(result.connectUrl).toContain('https://staging.claude.ai/code');
    });

    it('should URL-encode environment ID', () => {
      const result = generateConnectionUrls('env with spaces');

      expect(result.connectUrl).toContain('env=env%20with%20spaces');
    });

    it('should handle special characters in environment ID', () => {
      const result = generateConnectionUrls('env&test=value');

      expect(result.connectUrl).toContain('env%26test%3Dvalue');
    });

    it('should handle empty environment ID', () => {
      const result = generateConnectionUrls('');

      expect(result.connectUrl).toBe('https://claude.ai/code?env=');
    });

    it('should not include session URL by default', () => {
      const result = generateConnectionUrls('env-123');

      expect(result.sessionUrl).toBeUndefined();
    });

    it('should generate consistent URLs', () => {
      const envId = 'test-env-id';
      const result1 = generateConnectionUrls(envId);
      const result2 = generateConnectionUrls(envId);

      expect(result1.connectUrl).toBe(result2.connectUrl);
    });
  });

  // ===== ERROR CORRECTION LEVELS =====

  describe('Error Correction Levels', () => {
    it('should support all error correction levels in text generation', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toString).mockResolvedValue('QR');

      const levels: Array<'L' | 'M' | 'Q' | 'H'> = ['L', 'M', 'Q', 'H'];

      for (const level of levels) {
        vi.clearAllMocks();
        const options: QRCodeOptions = {
          url: 'https://claude.ai/code',
          errorCorrectionLevel: level,
        };

        await generateQRCodeText(options);

        expect(qrcode.toString).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({ errorCorrectionLevel: level })
        );
      }
    });

    it('should default to L for text QR codes', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toString).mockResolvedValue('QR');

      const options: QRCodeOptions = {
        url: 'https://claude.ai/code',
      };

      await generateQRCodeText(options);

      expect(qrcode.toString).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ errorCorrectionLevel: 'L' })
      );
    });

    it('should default to M for SVG QR codes', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toString).mockResolvedValue('<svg></svg>');

      const options: QRCodeOptions = {
        url: 'https://claude.ai/code',
      };

      await generateQRCodeSVG(options);

      expect(qrcode.toString).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ errorCorrectionLevel: 'M' })
      );
    });

    it('should default to M for data URL QR codes', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toDataURL).mockResolvedValue('data:image/png;base64,test');

      const options: QRCodeOptions = {
        url: 'https://claude.ai/code',
      };

      await generateQRCodeDataURL(options);

      expect(qrcode.toDataURL).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ errorCorrectionLevel: 'M' })
      );
    });
  });

  // ===== EDGE CASES =====

  describe('Edge Cases', () => {
    it('should handle very long URLs', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toString).mockResolvedValue('QR');

      const longUrl = 'https://example.com/' + 'a'.repeat(2000);
      const options: QRCodeOptions = {
        url: longUrl,
      };

      const result = await generateQRCodeText(options);

      expect(result).toBe('QR');
      expect(qrcode.toString).toHaveBeenCalledWith(longUrl, expect.any(Object));
    });

    it('should handle URLs with unicode characters', async () => {
      const qrcode = await import('qrcode');
      vi.mocked(qrcode.toString).mockResolvedValue('QR');

      const options: QRCodeOptions = {
        url: 'https://example.com/日本語',
      };

      const result = await generateQRCodeText(options);

      expect(result).toBe('QR');
    });

    it('should handle URLs with query parameters', () => {
      const options: QRCodeOptions = {
        url: 'https://claude.ai/code?env=test&foo=bar&baz=qux',
      };

      const result = generateQRCodeASCII(options);

      expect(result).toContain('https://claude.ai/code?env=test&foo=bar&baz=qux');
    });

    it('should handle protocol-relative URLs', () => {
      const options: QRCodeOptions = {
        url: '//claude.ai/code',
      };

      const result = generateQRCodeASCII(options);

      expect(result).toContain('//claude.ai/code');
    });
  });
});
