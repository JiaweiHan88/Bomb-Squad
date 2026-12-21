import { describe, expect, it } from '@jest/globals';
import { gameScopeId } from '../gameScope.js';
import { deriveTemplateSeed } from '../../seeding/index.js';

describe('gameScopeId', () => {
  it('is the bare sessionId for the first game, including pre-restart snapshots', () => {
    expect(gameScopeId({ sessionId: 's' })).toBe('s');
    expect(gameScopeId({ sessionId: 's', gameNumber: 1 })).toBe('s');
  });

  it('is distinct per later game, so the same round number seeds a different bomb', () => {
    const second = gameScopeId({ sessionId: 's', gameNumber: 2 });
    const third = gameScopeId({ sessionId: 's', gameNumber: 3 });
    expect(new Set(['s', second, third]).size).toBe(3);
    expect(deriveTemplateSeed(second, 1)).not.toBe(deriveTemplateSeed('s', 1));
  });
});
