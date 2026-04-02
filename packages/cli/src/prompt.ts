/**
 * mRoute CLI - Interactive Prompts
 * Handles user input with interactive prompts
 */

import readline from 'node:readline';
import { stdin, stdout } from 'node:process';
import type { SelectOption, ConfirmPromptOptions, InputPromptOptions } from './types.js';
import { output } from './output.js';

// Helper to create readline interface
function createInterface() {
  return readline.createInterface({
    input: stdin,
    output: stdout,
  });
}

// Select prompt with arrow key navigation
export async function select<T = string>(options: {
  message: string;
  options: SelectOption<T>[];
  default?: T;
}): Promise<T> {
  const { message, options: choices } = options;

  // Filter out disabled options
  const validChoices = choices.filter(c => !c.disabled);
  let selectedIndex = 0;

  // Find default index
  if (options.default) {
    const defaultIndex = validChoices.findIndex(c => c.value === options.default);
    if (defaultIndex >= 0) {
      selectedIndex = defaultIndex;
    }
  }

  const render = () => {
    // Clear previous lines
    process.stdout.write('\x1b[2K\r');
    for (let i = 0; i < validChoices.length + 1; i++) {
      process.stdout.write('\x1b[2K\x1b[1A\r');
    }

    // Render question
    console.log(`${output['info']('?')} ${output.bold(message)}`);

    // Render options
    validChoices.forEach((choice, index) => {
      const isSelected = index === selectedIndex;
      const prefix = isSelected ? output['highlight']('>') : ' ';
      const label = isSelected ? output.highlight(choice.label) : choice.label;
      const hint = choice.hint ? output.dim(` ${choice.hint}`) : '';
      console.log(`  ${prefix} ${label}${hint}`);
    });
  };

  // Enable raw mode for key handling
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');

  return new Promise((resolve) => {
    // Initial render
    console.log(`${output['info']('?')} ${output.bold(message)}`);
    validChoices.forEach((choice, index) => {
      const isSelected = index === selectedIndex;
      const prefix = isSelected ? output['highlight']('>') : ' ';
      const label = isSelected ? output.highlight(choice.label) : choice.label;
      const hint = choice.hint ? output.dim(` ${choice.hint}`) : '';
      console.log(`  ${prefix} ${label}${hint}`);
    });

    const onKeyPress = (str: string, key: { name?: string; ctrl?: boolean }) => {
      // Handle Ctrl+C
      if (key.ctrl && key.name === 'c') {
        process.exit(0);
      }

      // Handle navigation
      if (key.name === 'up') {
        selectedIndex = (selectedIndex - 1 + validChoices.length) % validChoices.length;
        render();
      } else if (key.name === 'down') {
        selectedIndex = (selectedIndex + 1) % validChoices.length;
        render();
      } else if (key.name === 'return') {
        // Cleanup
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('keypress', onKeyPress);

        // Clear and show result
        process.stdout.write('\x1b[2K\r');
        for (let i = 0; i < validChoices.length + 1; i++) {
          process.stdout.write('\x1b[2K\x1b[1A\r');
        }
        const selected = validChoices[selectedIndex]!;
        console.log(`${output['success']('✔')} ${output.bold(message)} ${output.dim('›')} ${selected!.label}`);

        resolve(selected!.value);
      }
    };

    stdin.on('keypress', onKeyPress);
  });
}

// Multi-select prompt
export async function multiSelect<T = string>(options: {
  message: string;
  options: SelectOption<T>[];
  default?: T[];
}): Promise<T[]> {
  const { message, options: choices, default: defaultValues = [] } = options;

  const validChoices = choices.map(c => ({
    ...c,
    selected: defaultValues.includes(c.value) || (c as { selected?: boolean }).selected || false,
  }));

  let cursorIndex = 0;

  const render = () => {
    // Clear lines
    process.stdout.write('\x1b[2K\r');
    for (let i = 0; i < validChoices.length + 2; i++) {
      process.stdout.write('\x1b[2K\x1b[1A\r');
    }

    console.log(`${output['info']('?')} ${output.bold(message)} ${output.dim('(Press <space> to select, <a> to toggle all, <i> to invert)')}`);

    validChoices.forEach((choice, index) => {
      const isCursor = index === cursorIndex;
      const prefix = choice.selected
        ? output['success']('◉')
        : output.dim('◯');
      const cursor = isCursor ? output['highlight']('>') : ' ';
      const label = isCursor ? output.highlight(choice.label) : choice.label;
      const hint = choice.hint ? output.dim(` ${choice.hint}`) : '';
      console.log(`  ${cursor} ${prefix} ${label}${hint}`);
    });

    console.log(output.dim('  Press <enter> to submit'));
  };

  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');

  return new Promise((resolve) => {
    // Initial render
    console.log(`${output['info']('?')} ${output.bold(message)} ${output.dim('(Press <space> to select, <a> to toggle all, <i> to invert)')}`);
    validChoices.forEach((choice, index) => {
      const isCursor = index === cursorIndex;
      const prefix = choice.selected
        ? output['success']('◉')
        : output.dim('◯');
      const cursor = isCursor ? output['highlight']('>') : ' ';
      const label = isCursor ? output.highlight(choice.label) : choice.label;
      const hint = choice.hint ? output.dim(` ${choice.hint}`) : '';
      console.log(`  ${cursor} ${prefix} ${label}${hint}`);
    });
    console.log(output.dim('  Press <enter> to submit'));

    const onKeyPress = (str: string, key: { name?: string; ctrl?: boolean; sequence?: string }) => {
      if (key.ctrl && key.name === 'c') {
        process.exit(0);
      }

      if (key.name === 'up') {
        cursorIndex = (cursorIndex - 1 + validChoices.length) % validChoices.length;
        render();
      } else if (key.name === 'down') {
        cursorIndex = (cursorIndex + 1) % validChoices.length;
        render();
      } else if (key.name === 'space') {
        const currentChoice = validChoices[cursorIndex];
        if (currentChoice) {
          currentChoice.selected = !currentChoice.selected;
        }
        render();
      } else if (str === 'a' || str === 'A') {
        const allSelected = validChoices.every(c => c.selected);
        validChoices.forEach(c => c.selected = !allSelected);
        render();
      } else if (str === 'i' || str === 'I') {
        validChoices.forEach(c => c.selected = !c.selected);
        render();
      } else if (key.name === 'return') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('keypress', onKeyPress);

        // Clear and show result
        process.stdout.write('\x1b[2K\r');
        for (let i = 0; i < validChoices.length + 2; i++) {
          process.stdout.write('\x1b[2K\x1b[1A\r');
        }
        const selected = validChoices.filter(c => c.selected).map(c => c.label).join(', ');
        console.log(`${output['success']('✔')} ${output.bold(message)} ${output.dim('›')} ${selected || output.dim('none')}`);

        resolve(validChoices.filter(c => c.selected).map(c => c.value));
      }
    };

    stdin.on('keypress', onKeyPress);
  });
}

// Confirm prompt
export async function confirm(options: ConfirmPromptOptions): Promise<boolean> {
  const { message, default: defaultValue = false } = options;

  const rl = createInterface();

  return new Promise((resolve) => {
    const prompt = `${output['info']('?')} ${output.bold(message)} ${defaultValue ? '(Y/n)' : '(y/N)'} `;
    rl.question(prompt, (answer) => {
      rl.close();

      const normalized = answer.trim().toLowerCase();
      if (normalized === '') {
        resolve(defaultValue);
      } else if (normalized === 'y' || normalized === 'yes') {
        console.log(`${output['success']('✔')} ${output.bold(message)} ${output.dim('›')} yes`);
        resolve(true);
      } else {
        console.log(`${output['success']('✔')} ${output.bold(message)} ${output.dim('›')} no`);
        resolve(false);
      }
    });
  });
}

// Input prompt
export async function input(options: InputPromptOptions): Promise<string> {
  const { message, default: defaultValue, placeholder, validate, mask } = options;

  const rl = createInterface();

  // Handle masked input (passwords)
  if (mask) {
    return new Promise((resolve) => {
      const prompt = `${output['info']('?')} ${output.bold(message)}${defaultValue ? output.dim(` (${defaultValue})`) : ''} `;
      process.stdout.write(prompt);

      let input = '';

      const onKeyPress = (str: string, key: { name?: string; ctrl?: boolean; sequence?: string }) => {
        if (key.ctrl && key.name === 'c') {
          process.exit(0);
        }

        if (key.name === 'return') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener('keypress', onKeyPress);
          process.stdout.write('\n');

          const value = input || defaultValue || '';
          const masked = '*'.repeat(value.length);
          console.log(`${output['success']('✔')} ${output.bold(message)} ${output.dim('›')} ${masked}`);
          resolve(value);
        } else if (key.name === 'backspace') {
          input = input.slice(0, -1);
          process.stdout.write('\b \b');
        } else if (str && str.length === 1 && mask) {
          input += str;
          const maskChar = typeof mask === 'string' ? mask : '*';
          process.stdout.write(maskChar);
        }
      };

      stdin.setRawMode(true);
      stdin.resume();
      stdin.setEncoding('utf8');
      stdin.on('keypress', onKeyPress);
    });
  }

  return new Promise((resolve) => {
    const hint = placeholder ? output.dim(` (${placeholder})`) : '';
    const defaultHint = defaultValue ? output.dim(` (${defaultValue})`) : '';
    const prompt = `${output['info']('?')} ${output.bold(message)}${hint}${defaultHint} `;

    rl.question(prompt, (answer) => {
      rl.close();

      let value = answer.trim();
      if (value === '' && defaultValue) {
        value = defaultValue;
      }

      // Validate
      if (validate) {
        const result = validate(value);
        if (result !== true) {
          output.printError(typeof result === 'string' ? result : 'Invalid input');
          // Re-prompt
          resolve(input(options));
          return;
        }
      }

      console.log(`${output['success']('✔')} ${output.bold(message)} ${output.dim('›')} ${value}`);
      resolve(value);
    });
  });
}

// Number prompt
export async function number(options: {
  message: string;
  default?: number;
  min?: number;
  max?: number;
}): Promise<number> {
  const { message, default: defaultValue, min, max } = options;

  const result = await input({
    message,
    default: defaultValue?.toString(),
    validate: (value) => {
      const num = parseFloat(value);
      if (isNaN(num)) return 'Please enter a valid number';
      if (min !== undefined && num < min) return `Must be at least ${min}`;
      if (max !== undefined && num > max) return `Must be at most ${max}`;
      return true;
    },
  });

  return parseFloat(result);
}

// Password prompt (masked input)
export async function password(options: {
  message: string;
  validate?: (value: string) => boolean | string;
}): Promise<string> {
  return input({
    message: options.message,
    mask: '*',
    validate: options.validate,
  });
}

// Spinner for async operations
export async function spinner<T>(
  message: string,
  action: () => Promise<T>
): Promise<T> {
  const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
  let frameIndex = 0;
  let running = true;

  const animate = () => {
    if (!running) return;
    process.stdout.write(`\r${output.info(frames[frameIndex]!)} ${output.dim(message)}`);
    frameIndex = (frameIndex + 1) % frames.length;
    setTimeout(animate, 80);
  };

  // Start animation
  animate();

  try {
    const result = await action();
    running = false;
    // Clear the spinner line
    process.stdout.write('\r\x1b[2K\r');
    console.log(`${output.success('✔')} ${message}`);
    return result;
  } catch (error) {
    running = false;
    process.stdout.write('\r\x1b[2K\r');
    console.log(`${output.error('✖')} ${message}`);
    throw error;
  }
}
