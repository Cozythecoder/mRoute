/**
 * QR Code generation for bridge connections
 */

/** QR code generation options */
export interface QRCodeOptions {
  /** URL to encode in QR code */
  url: string;
  /** Error correction level */
  errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
  /** Use small QR code format */
  small?: boolean;
  /** Terminal width (for terminal display) */
  terminalWidth?: number;
}

/** Generate a QR code as ASCII art for terminal display */
export function generateQRCodeASCII(options: QRCodeOptions): string {
  // Simple QR-like pattern for terminal (not a real QR, but serves as visual indicator)
  // For real QR codes, the qrcode library would be used
  const { url, terminalWidth = 80 } = options;

  const border = '█'.repeat(Math.min(url.length + 4, terminalWidth));
  const line = `█ ${url} █`;

  return [
    border,
    line,
    border,
    '',
    'Scan with your mobile device to connect',
  ].join('\n');
}

/** Generate a QR code as UTF8 text (requires qrcode library) */
export async function generateQRCodeText(options: QRCodeOptions): Promise<string> {
  try {
    // Dynamic import to avoid hard dependency
    // @ts-expect-error qrcode is an optional dependency
    const { toString } = await import('qrcode');
    return toString(options.url, {
      type: 'utf8',
      errorCorrectionLevel: options.errorCorrectionLevel ?? 'L',
      small: options.small ?? true,
    });
  } catch {
    // Fallback to simple pattern if qrcode library not available
    return generateQRCodeASCII(options);
  }
}

/** Generate a QR code as SVG (requires qrcode library) */
export async function generateQRCodeSVG(options: QRCodeOptions): Promise<string> {
  try {
    // @ts-expect-error qrcode is an optional dependency
    const { toString } = await import('qrcode');
    return toString(options.url, {
      type: 'svg',
      errorCorrectionLevel: options.errorCorrectionLevel ?? 'M',
    });
  } catch {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">
      <rect width="200" height="200" fill="white"/>
      <text x="100" y="100" text-anchor="middle" font-family="monospace">${options.url}</text>
    </svg>`;
  }
}

/** Generate a QR code as data URL (requires qrcode library) */
export async function generateQRCodeDataURL(options: QRCodeOptions & { width?: number }): Promise<string> {
  try {
    // @ts-expect-error qrcode is an optional dependency
    const { toDataURL } = await import('qrcode');
    return toDataURL(options.url, {
      width: options.width ?? 256,
      errorCorrectionLevel: options.errorCorrectionLevel ?? 'M',
    });
  } catch {
    // Return a placeholder if qrcode library not available
    return '';
  }
}

/** Generate connection URLs for the bridge */
export function generateConnectionUrls(
  environmentId: string,
  baseUrl: string = 'https://claude.ai'
): {
  connectUrl: string;
  sessionUrl?: string;
} {
  const connectUrl = `${baseUrl}/code?env=${encodeURIComponent(environmentId)}`;
  return { connectUrl };
}
