import { describe, expect, test } from 'bun:test';
import { PERSONAS } from '@aideck/shared';
import {
  DEFAULT_ANIMATED_ASSETS_BASE,
  resolveAnimatedPortraitUrls,
} from './media';

describe('resolveAnimatedPortraitUrls', () => {
  test('returns default local live paths for Gemini trial portrait', () => {
    const resolved = resolveAnimatedPortraitUrls(PERSONAS.gemini);
    expect(resolved).toEqual({
      mp4: `${DEFAULT_ANIMATED_ASSETS_BASE}/gemini.mp4`,
      webm: `${DEFAULT_ANIMATED_ASSETS_BASE}/gemini.webm`,
    });
  });

  test('resolves against custom R2/CDN base URL without double slashes', () => {
    const resolved = resolveAnimatedPortraitUrls(
      PERSONAS.gemini,
      'https://media.aideck.dev/portraits/',
    );
    expect(resolved).toEqual({
      mp4: 'https://media.aideck.dev/portraits/gemini.mp4',
      webm: 'https://media.aideck.dev/portraits/gemini.webm',
    });
  });

  test('returns null for characters without animated clips yet', () => {
    expect(resolveAnimatedPortraitUrls(PERSONAS.claude)).toBeNull();
    expect(resolveAnimatedPortraitUrls(PERSONAS.gpt)).toBeNull();
    expect(resolveAnimatedPortraitUrls(PERSONAS.grok)).toBeNull();
    expect(resolveAnimatedPortraitUrls(PERSONAS.deepseek)).toBeNull();
    expect(resolveAnimatedPortraitUrls(PERSONAS.qwen)).toBeNull();
  });
});
