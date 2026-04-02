/**
 * mRoute CLI - Output Formatting
 * Handles colored output, tables, progress bars, and JSON formatting
 */

import type { TableOptions, TableColumn } from './types.js';

export type VerbosityLevel = 'quiet' | 'normal' | 'verbose' | 'debug';

export class OutputFormatter {
  private colorEnabled = true;
  private verbosity: VerbosityLevel = 'normal';

  setColorEnabled(enabled: boolean): void {
    this.colorEnabled = enabled;
  }

  setVerbosity(level: VerbosityLevel): void {
    this.verbosity = level;
  }

  isVerbose(): boolean {
    return this.verbosity === 'verbose' || this.verbosity === 'debug';
  }

  isDebug(): boolean {
    return this.verbosity === 'debug';
  }

  // ANSI color codes
  private colors = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    italic: '\x1b[3m',
    underline: '\x1b[4m',

    // Foreground colors
    black: '\x1b[30m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',

    // Bright colors
    brightRed: '\x1b[91m',
    brightGreen: '\x1b[92m',
    brightYellow: '\x1b[93m',
    brightBlue: '\x1b[94m',
    brightMagenta: '\x1b[95m',
    brightCyan: '\x1b[96m',
    brightWhite: '\x1b[97m',
  };

  private colorize(text: string, color: keyof typeof this.colors): string {
    if (!this.colorEnabled) return text;
    return `${this.colors[color]}${text}${this.colors.reset}`;
  }

  // Public formatting methods
  bold(text: string): string {
    return this.colorize(text, 'bold');
  }

  dim(text: string): string {
    return this.colorize(text, 'dim');
  }

  highlight(text: string): string {
    return this.colorize(text, 'cyan');
  }

  success(text: string): string {
    return this.colorize(text, 'green');
  }

  yellow(text: string): string {
    return this.colorize(text, 'yellow');
  }

  blue(text: string): string {
    return this.colorize(text, 'blue');
  }

  purple(text: string): string {
    return this.colorize(text, 'magenta');
  }

  gray(text: string): string {
    return this.colorize(text, 'dim');
  }

  green(text: string): string {
    return this.colorize(text, 'green');
  }

  red(text: string): string {
    return this.colorize(text, 'red');
  }

  warning(text: string): string {
    return this.colorize(text, 'yellow');
  }

  error(text: string): string {
    return this.colorize(text, 'red');
  }

  info(text: string): string {
    return this.colorize(text, 'blue');
  }

  // Hyperlink formatting (ANSI escape sequence)
  link(text: string, url?: string): string {
    if (!url) {
      // If no URL provided, return text formatted as a link color
      return this.colorize(text, 'blue');
    }
    if (!this.colorEnabled) {
      return `${text} (${url})`;
    }
    // OSC 8 hyperlink escape sequence
    return `\x1b]8;;${url}\x1b\\${text}\x1b]8;;\x1b\\`;
  }

  // Output methods
  writeln(text = ''): void {
    if (this.verbosity !== 'quiet') {
      console.log(text);
    }
  }

  write(text: string): void {
    if (this.verbosity !== 'quiet') {
      process.stdout.write(text);
    }
  }

  printError(message: string): void {
    console.error(this.error(`✗ ${message}`));
  }

  printWarning(message: string): void {
    if (this.verbosity !== 'quiet') {
      console.warn(this.warning(`⚠ ${message}`));
    }
  }

  printSuccess(message: string): void {
    if (this.verbosity !== 'quiet') {
      console.log(this.success(`✓ ${message}`));
    }
  }

  printInfo(message: string): void {
    if (this.verbosity !== 'quiet') {
      console.log(this.info(`ℹ ${message}`));
    }
  }

  printDebug(message: string): void {
    if (this.isDebug()) {
      console.log(this.dim(`[debug] ${message}`));
    }
  }

  printJson(data: unknown): void {
    console.log(JSON.stringify(data, null, 2));
  }

  // JSON output (alias for printJson)
  writeJson(data: unknown): void {
    console.log(JSON.stringify(data, null, 2));
  }

  // List formatting
  printList(items: string[]): void {
    for (const item of items) {
      if (item) {
        this.writeln(`  ${this.dim('•')} ${item}`);
      }
    }
  }

  // Box formatting
  printBox(content: string, title?: string): void {
    const lines = content.split('\n');
    const maxLength = Math.max(...lines.map(l => l.length), title ? title.length : 0);
    const width = Math.min(maxLength + 4, 80);

    const top = title
      ? `┌─${this.bold(title)}${'─'.repeat(width - title.length - 3)}┐`
      : `┌${'─'.repeat(width - 2)}┐`;

    this.writeln(top);

    for (const line of lines) {
      const padded = line.padEnd(width - 4);
      this.writeln(`│ ${padded} │`);
    }

    this.writeln(`└${'─'.repeat(width - 2)}┘`);
  }

  // Table formatting - accepts TableOptions or array of records for backward compatibility
  printTable(options: TableOptions | Record<string, unknown>[]): void {
    // Handle backward compatibility: if array is passed, convert to TableOptions
    let columns: TableColumn[];
    let data: Record<string, unknown>[];
    let border: boolean;
    let header: boolean;

    if (Array.isArray(options)) {
      // Infer columns from first row
      if (options.length === 0) {
        return;
      }
      const firstRow = options[0]!;
      const keys = Object.keys(firstRow);
      columns = keys.map(key => ({ key, header: key.charAt(0).toUpperCase() + key.slice(1) }));
      data = options;
      border = true;
      header = true;
    } else {
      ({ columns, data, border = true, header = true } = options);
    }

    // Calculate column widths
    const widths = columns.map(col => {
      const headerLen = col.header.length;
      const maxDataLen = Math.max(...data.map(row => {
        const value = row[col.key];
        const str = col.format ? col.format(value) : String(value ?? '');
        return str.length;
      }));
      return Math.max(headerLen, maxDataLen, col.width || 0) + 2;
    });

    // Print header
    if (header) {
      if (border) {
        this.write('┌');
        widths.forEach((w, i) => {
          const width = w ?? 0;
          this.write('─'.repeat(width));
          if (i < widths.length - 1) this.write('┬');
        });
        this.writeln('┐');
      }

      this.write('│');
      columns.forEach((col, i) => {
        const padded = this.bold(col.header).padEnd(widths[i] ?? 0);
        this.write(padded);
        this.write('│');
      });
      this.writeln();

      if (border) {
        this.write('├');
        widths.forEach((w, i) => {
          const width = w ?? 0;
          this.write('─'.repeat(width));
          if (i < widths.length - 1) this.write('┼');
        });
        this.writeln('┤');
      }
    }

    // Print data rows
    data.forEach(row => {
      this.write('│');
      columns.forEach((col, i) => {
        const value = row[col.key];
        const str = col.format ? col.format(value) : String(value ?? '');
        const align = col.align || 'left';
        const colWidth = widths[i] ?? 0;
        let padded: string;

        if (align === 'right') {
          padded = str.padStart(colWidth - 2).padEnd(colWidth);
        } else if (align === 'center') {
          const left = Math.floor((colWidth - str.length) / 2);
          const right = colWidth - str.length - left;
          padded = ' '.repeat(left) + str + ' '.repeat(right);
        } else {
          padded = str.padEnd(colWidth - 2).padEnd(colWidth);
        }

        this.write(padded);
        this.write('│');
      });
      this.writeln();
    });

    if (border) {
      this.write('└');
      widths.forEach((w, i) => {
        const width = w ?? 0;
        this.write('─'.repeat(width));
        if (i < widths.length - 1) this.write('┴');
      });
      this.writeln('┘');
    }
  }

  // Create spinner
  createSpinner(options: { text: string } | string): Spinner {
    let text: string;
    if (typeof options === 'string') {
      text = options;
    } else {
      text = options.text;
    }
    return new Spinner(text, this);
  }

  // Convenience accessor for spinner
  get spinner(): { start: (text: string) => Spinner } {
    return {
      start: (text: string) => this.createSpinner(text),
    };
  }

  // Aliases for backward compatibility
  json(data: unknown): void {
    this.writeJson(data);
  }

  cyan(text: string): string {
    return this.highlight(text);
  }
}

// Spinner class for async operations
export class Spinner {
  text: string;
  private output: OutputFormatter;
  private interval?: NodeJS.Timeout | undefined;
  private frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
  private frameIndex = 0;
  private isSpinning = false;

  constructor(text: string, output: OutputFormatter) {
    this.text = text;
    this.output = output;
  }

  start(): void {
    if (this.isSpinning) return;
    this.isSpinning = true;
    this.interval = setInterval(() => {
      const frame = this.frames[this.frameIndex]!;
      const coloredFrame = this.output.highlight(frame);
      this.output.write(`\r${coloredFrame} ${this.text}`);
      this.frameIndex = (this.frameIndex + 1) % this.frames.length;
    }, 80);
  }

  // Update the spinner text
  setText(text: string): void {
    this.text = text;
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = undefined;
    }
    this.isSpinning = false;
    this.output.write('\r' + ' '.repeat(this.text.length + 5) + '\r');
  }

  succeed(text?: string): void {
    this.stop();
    this.output.printSuccess(text || this.text);
  }

  fail(text?: string): void {
    this.stop();
    this.output.printError(text || this.text);
  }

  warn(text?: string): void {
    this.stop();
    this.output.printWarning(text || this.text);
  }
}

// Progress bar class
export class Progress {
  private total: number;
  private current = 0;
  private width: number;
  private output: OutputFormatter;

  constructor(total: number, output: OutputFormatter, width = 40) {
    this.total = total;
    this.width = width;
    this.output = output;
  }

  update(current: number): void {
    this.current = current;
    const percentage = Math.floor((current / this.total) * 100);
    const filled = Math.floor((current / this.total) * this.width);
    const empty = this.width - filled;

    const bar = '█'.repeat(filled) + '░'.repeat(empty);
    const coloredMarker = this.output.highlight('▶');
    this.output.write(`\r${coloredMarker} [${bar}] ${percentage}%`);

    if (current >= this.total) {
      this.output.writeln();
    }
  }

  increment(): void {
    this.update(this.current + 1);
  }
}

// Global output instance
export const output = new OutputFormatter();
