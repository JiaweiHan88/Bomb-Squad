import { describe, expect, it } from '@jest/globals';
import { formatTimerDisplay, timerDisplayDigits } from '../display.js';

describe('formatTimerDisplay / timerDisplayDigits', () => {
  it('formats M:SS with floored seconds', () => {
    expect(formatTimerDisplay(103_999)).toBe('1:43');
    expect(formatTimerDisplay(59_000)).toBe('0:59');
    expect(formatTimerDisplay(999)).toBe('0:00');
    expect(formatTimerDisplay(-5)).toBe('0:00');
    expect(formatTimerDisplay(600_000)).toBe('10:00');
  });

  it('extracts the displayed digits in order', () => {
    expect(timerDisplayDigits(103_000)).toEqual([1, 4, 3]);
    expect(timerDisplayDigits(4_000)).toEqual([0, 0, 4]);
    expect(timerDisplayDigits(754_000)).toEqual([1, 2, 3, 4]);
  });
});
