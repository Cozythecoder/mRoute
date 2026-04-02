/**
 * Speech Recognition Tests
 * Tests for Web Speech API integration with voice mode
 * - Browser SpeechRecognition API integration
 * - Webkit prefix support
 * - Event handling (start, result, error, end)
 * - Language configuration
 * - Continuous mode behavior
 * - Interim results handling
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  MockSpeechRecognition,
  MockWebkitSpeechRecognition,
  setupVoiceTestEnvironment,
  teardownVoiceTestEnvironment,
} from './shared-voice-mocks';

describe('Speech Recognition', () => {
  let env: ReturnType<typeof setupVoiceTestEnvironment>;

  beforeEach(() => {
    env = setupVoiceTestEnvironment();
  });

  afterEach(() => {
    teardownVoiceTestEnvironment();
  });

  // ============================================================================
  // Browser SpeechRecognition API Integration
  // ============================================================================

  describe('Browser SpeechRecognition API Integration', () => {
    it('should have SpeechRecognition available', () => {
      expect(window.SpeechRecognition).toBeDefined();
      expect(typeof window.SpeechRecognition).toBe('function');
    });

    it('should have webkitSpeechRecognition available', () => {
      expect(window.webkitSpeechRecognition).toBeDefined();
      expect(typeof window.webkitSpeechRecognition).toBe('function');
    });

    it('should create SpeechRecognition instance', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition).toBeDefined();
      expect(recognition instanceof MockSpeechRecognition).toBe(true);
    });

    it('should create webkitSpeechRecognition instance', () => {
      const recognition = new window.webkitSpeechRecognition();
      expect(recognition).toBeDefined();
      expect(recognition instanceof MockWebkitSpeechRecognition).toBe(true);
    });

    it('should set default properties', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      expect(recognition.lang).toBe('en-US');
      expect(recognition.continuous).toBe(false);
      expect(recognition.interimResults).toBe(false);
      expect(recognition.maxAlternatives).toBe(1);
    });

    it('should allow property configuration', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.lang = 'es-ES';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;

      expect(recognition.lang).toBe('es-ES');
      expect(recognition.continuous).toBe(true);
      expect(recognition.interimResults).toBe(true);
      expect(recognition.maxAlternatives).toBe(3);
    });
  });

  // ============================================================================
  // Webkit Prefix Support
  // ============================================================================

  describe('Webkit Prefix Support', () => {
    it('should support webkit prefixed API', () => {
      expect(window.webkitSpeechRecognition).toBe(MockWebkitSpeechRecognition);
    });

    it('should work with either prefix', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition1 = new SpeechRecognition();
      const recognition2 = new window.webkitSpeechRecognition();

      expect(recognition1).toBeDefined();
      expect(recognition2).toBeDefined();
    });

    it('should handle browsers with only webkit prefix', () => {
      // Simulate browser with only webkit prefix
      delete (window as unknown as Record<string, unknown>).SpeechRecognition;
      expect(window.SpeechRecognition).toBeUndefined();
      expect(window.webkitSpeechRecognition).toBeDefined();

      // Should still work with webkit prefix
      const SpeechRecognition = window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition).toBeDefined();

      // Restore for other tests
      (window as unknown as Record<string, unknown>).SpeechRecognition = MockSpeechRecognition;
    });
  });

  // ============================================================================
  // Event Handling - Start
  // ============================================================================

  describe('Event Handling - Start', () => {
    it('should trigger onstart event', async () => {
      const onStart = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onstart = onStart;
      recognition.start();

      await new Promise(resolve => setTimeout(resolve, 10));

      expect(onStart).toHaveBeenCalled();
      expect(onStart.mock.calls[0][0]).toBeInstanceOf(Event);
      expect(onStart.mock.calls[0][0].type).toBe('start');
    });

    it('should support multiple start calls', async () => {
      const onStart = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onstart = onStart;
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(onStart).toHaveBeenCalledTimes(1);

      // Restart
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(onStart).toHaveBeenCalledTimes(2);
    });

    it('should have started state after start', async () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      expect((recognition as unknown as MockSpeechRecognition).isStarted).toBe(false);
      recognition.start();
      expect((recognition as unknown as MockSpeechRecognition).isStarted).toBe(true);
    });
  });

  // ============================================================================
  // Event Handling - Result
  // ============================================================================

  describe('Event Handling - Result', () => {
    it('should trigger onresult event', async () => {
      const onResult = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onresult = onResult;
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      (recognition as unknown as MockSpeechRecognition).simulateResult('Hello world', true, 0.95);
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(onResult).toHaveBeenCalled();
    });

    it('should provide result with transcript', async () => {
      const onResult = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onresult = onResult;
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      (recognition as unknown as MockSpeechRecognition).simulateResult('Hello world', true, 0.95);
      await new Promise(resolve => setTimeout(resolve, 10));

      const event = onResult.mock.calls[0][0] as SpeechRecognitionEvent;
      expect(event.results).toBeDefined();
      expect(event.results[0]).toBeDefined();
      expect(event.results[0][0]).toBeDefined();
      expect(event.results[0][0].transcript).toBe('Hello world');
    });

    it('should provide confidence in result', async () => {
      const onResult = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onresult = onResult;
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      (recognition as unknown as MockSpeechRecognition).simulateResult('Test', true, 0.87);
      await new Promise(resolve => setTimeout(resolve, 10));

      const event = onResult.mock.calls[0][0] as SpeechRecognitionEvent;
      expect(event.results[0][0].confidence).toBe(0.87);
    });

    it('should handle interim results', async () => {
      const onResult = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.interimResults = true;

      recognition.onresult = onResult;
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      // Simulate interim result
      (recognition as unknown as MockSpeechRecognition).simulateResult('Hello', false, 0.8);
      await new Promise(resolve => setTimeout(resolve, 10));

      const event = onResult.mock.calls[0][0] as SpeechRecognitionEvent;
      expect(event.results[0].isFinal).toBe(false);
      expect(event.results[0][0].transcript).toBe('Hello');
    });

    it('should handle final results', async () => {
      const onResult = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onresult = onResult;
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      (recognition as unknown as MockSpeechRecognition).simulateResult('Final result', true, 0.95);
      await new Promise(resolve => setTimeout(resolve, 10));

      const event = onResult.mock.calls[0][0] as SpeechRecognitionEvent;
      expect(event.results[0].isFinal).toBe(true);
    });

    it('should handle multiple results', async () => {
      const onResult = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onresult = onResult;
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      (recognition as unknown as MockSpeechRecognition).simulateResult('First', true, 0.95);
      await new Promise(resolve => setTimeout(resolve, 10));

      (recognition as unknown as MockSpeechRecognition).simulateResult('Second', true, 0.92);
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(onResult).toHaveBeenCalledTimes(2);
    });

    it('should not trigger result when not started', async () => {
      const onResult = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onresult = onResult;
      // Don't start

      (recognition as unknown as MockSpeechRecognition).simulateResult('Hello', true);
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(onResult).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Event Handling - Error
  // ============================================================================

  describe('Event Handling - Error', () => {
    it('should trigger onerror event', async () => {
      const onError = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onerror = onError;
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      (recognition as unknown as MockSpeechRecognition).simulateError('network');
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(onError).toHaveBeenCalled();
    });

    it('should provide error details', async () => {
      const onError = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onerror = onError;
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      (recognition as unknown as MockSpeechRecognition).simulateError('no-speech');
      await new Promise(resolve => setTimeout(resolve, 10));

      const event = onError.mock.calls[0][0] as SpeechRecognitionErrorEvent;
      expect(event.error).toBe('no-speech');
    });

    it('should handle all error types', async () => {
      const errorTypes: SpeechRecognitionErrorCode[] = [
        'no-speech',
        'aborted',
        'audio-capture',
        'network',
        'not-allowed',
        'service-not-allowed',
        'bad-grammar',
        'language-not-supported',
      ];

      for (const errorType of errorTypes) {
        const onError = vi.fn();
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        const recognition = new SpeechRecognition();

        recognition.onerror = onError;
        recognition.start();
        await new Promise(resolve => setTimeout(resolve, 10));

        (recognition as unknown as MockSpeechRecognition).simulateError(errorType);
        await new Promise(resolve => setTimeout(resolve, 10));

        const event = onError.mock.calls[0][0] as SpeechRecognitionErrorEvent;
        expect(event.error).toBe(errorType);
      }
    });

    it('should not trigger error when not started', async () => {
      const onError = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onerror = onError;
      // Don't start

      (recognition as unknown as MockSpeechRecognition).simulateError('network');
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(onError).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Event Handling - End
  // ============================================================================

  describe('Event Handling - End', () => {
    it('should trigger onend on stop', async () => {
      const onEnd = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onend = onEnd;
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      recognition.stop();
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(onEnd).toHaveBeenCalled();
    });

    it('should trigger onend on abort', async () => {
      const onEnd = vi.fn();
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.onend = onEnd;
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      recognition.abort();
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(onEnd).toHaveBeenCalled();
    });

    it('should mark as not started after end', async () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));
      expect((recognition as unknown as MockSpeechRecognition).isStarted).toBe(true);

      recognition.stop();
      await new Promise(resolve => setTimeout(resolve, 10));
      expect((recognition as unknown as MockSpeechRecognition).isStarted).toBe(false);
    });

    it('should mark as aborted after abort', async () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      recognition.abort();
      await new Promise(resolve => setTimeout(resolve, 10));

      expect((recognition as unknown as MockSpeechRecognition).isAborted).toBe(true);
    });
  });

  // ============================================================================
  // Language Configuration
  // ============================================================================

  describe('Language Configuration', () => {
    it('should default to en-US', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition.lang).toBe('en-US');
    });

    it('should support Spanish', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.lang = 'es-ES';
      expect(recognition.lang).toBe('es-ES');
    });

    it('should support French', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.lang = 'fr-FR';
      expect(recognition.lang).toBe('fr-FR');
    });

    it('should support German', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.lang = 'de-DE';
      expect(recognition.lang).toBe('de-DE');
    });

    it('should support Japanese', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.lang = 'ja-JP';
      expect(recognition.lang).toBe('ja-JP');
    });

    it('should support Chinese', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.lang = 'zh-CN';
      expect(recognition.lang).toBe('zh-CN');
    });

    it('should maintain language through session', async () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.lang = 'es-ES';
      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(recognition.lang).toBe('es-ES');

      recognition.stop();
      await new Promise(resolve => setTimeout(resolve, 10));

      // Language should persist
      expect(recognition.lang).toBe('es-ES');
    });
  });

  // ============================================================================
  // Continuous Mode Behavior
  // ============================================================================

  describe('Continuous Mode Behavior', () => {
    it('should not be continuous by default', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition.continuous).toBe(false);
    });

    it('should enable continuous mode', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      expect(recognition.continuous).toBe(true);
    });

    it('should disable continuous mode', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      expect(recognition.continuous).toBe(true);

      recognition.continuous = false;
      expect(recognition.continuous).toBe(false);
    });

    it('should allow restarting in continuous mode', async () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.continuous = true;

      const onStart = vi.fn();
      recognition.onstart = onStart;

      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(onStart).toHaveBeenCalledTimes(1);

      // Stop and restart (simulating continuous behavior)
      recognition.stop();
      await new Promise(resolve => setTimeout(resolve, 10));

      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(onStart).toHaveBeenCalledTimes(2);
    });
  });

  // ============================================================================
  // Interim Results Handling
  // ============================================================================

  describe('Interim Results Handling', () => {
    it('should not enable interim results by default', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition.interimResults).toBe(false);
    });

    it('should enable interim results', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.interimResults = true;
      expect(recognition.interimResults).toBe(true);
    });

    it('should receive interim and final results', async () => {
      const results: Array<{ text: string; isFinal: boolean }> = [];
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.interimResults = true;

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          results.push({
            text: result[0].transcript,
            isFinal: result.isFinal,
          });
        }
      };

      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      // Interim
      (recognition as unknown as MockSpeechRecognition).simulateResult('Hello worl', false, 0.7);
      await new Promise(resolve => setTimeout(resolve, 10));

      // Final
      (recognition as unknown as MockSpeechRecognition).simulateResult('Hello world', true, 0.95);
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(results).toHaveLength(2);
      expect(results[0].isFinal).toBe(false);
      expect(results[0].text).toBe('Hello worl');
      expect(results[1].isFinal).toBe(true);
      expect(results[1].text).toBe('Hello world');
    });

    it('should update interim results before final', async () => {
      const results: Array<{ text: string; isFinal: boolean }> = [];
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.interimResults = true;

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          results.push({
            text: result[0].transcript,
            isFinal: result.isFinal,
          });
        }
      };

      recognition.start();
      await new Promise(resolve => setTimeout(resolve, 10));

      // Multiple interim results
      (recognition as unknown as MockSpeechRecognition).simulateResult('He', false, 0.5);
      await new Promise(resolve => setTimeout(resolve, 10));

      (recognition as unknown as MockSpeechRecognition).simulateResult('Hello', false, 0.7);
      await new Promise(resolve => setTimeout(resolve, 10));

      (recognition as unknown as MockSpeechRecognition).simulateResult('Hello', true, 0.95);
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(results.length).toBeGreaterThanOrEqual(2);
    });
  });

  // ============================================================================
  // Max Alternatives
  // ============================================================================

  describe('Max Alternatives', () => {
    it('should default to 1 alternative', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition.maxAlternatives).toBe(1);
    });

    it('should allow setting max alternatives', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.maxAlternatives = 5;
      expect(recognition.maxAlternatives).toBe(5);
    });
  });

  // ============================================================================
  // Grammar Support
  // ============================================================================

  describe('Grammar Support', () => {
    it('should have grammars property', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition.grammars).toBeDefined();
    });
  });

  // ============================================================================
  // Audio Events
  // ============================================================================

  describe('Audio Events', () => {
    it('should have onaudiostart callback', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition.onaudiostart).toBeNull();

      const callback = vi.fn();
      recognition.onaudiostart = callback;
      expect(recognition.onaudiostart).toBe(callback);
    });

    it('should have onaudioend callback', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition.onaudioend).toBeNull();

      const callback = vi.fn();
      recognition.onaudioend = callback;
      expect(recognition.onaudioend).toBe(callback);
    });

    it('should have onsoundstart callback', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition.onsoundstart).toBeNull();
    });

    it('should have onsoundend callback', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition.onsoundend).toBeNull();
    });

    it('should have onspeechstart callback', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition.onspeechstart).toBeNull();
    });

    it('should have onspeechend callback', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition.onspeechend).toBeNull();
    });
  });

  // ============================================================================
  // No Match Event
  // ============================================================================

  describe('No Match Event', () => {
    it('should have onnomatch callback', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      expect(recognition.onnomatch).toBeNull();

      const callback = vi.fn();
      recognition.onnomatch = callback;
      expect(recognition.onnomatch).toBe(callback);
    });
  });
});
