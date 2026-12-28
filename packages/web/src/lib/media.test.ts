import { describe, expect, test } from 'vitest';
import { MAIN_MODELS, PERSONAS } from '@aideck/shared';
import {
  DEFAULT_ANIMATED_ASSETS_BASE,
  resolveAnimatedPortraitUrls,
} from './media';

describe('resolveAnimatedPortraitUrls', () => {
  test('resolves default Workers static asset MP4 paths for all 6 characters', () => {
    for (const id of MAIN_MODELS) {
      expect(resolveAnimatedPortraitUrls(PERSONAS[id])).toEqual({
        mp4: `${DEFAULT_ANIMATED_ASSETS_BASE}/${id}.mp4`,
        poster: `${DEFAULT_ANIMATED_ASSETS_BASE}/${id}-poster.jpg`,
        webm: undefined,
      });
    }
  });

  test('resolves against custom base URL without double slashes', () => {
    const resolved = resolveAnimatedPortraitUrls(
      PERSONAS.gemini,
      'https://aideck.dev/assets/live/',
    );
    expect(resolved).toEqual({
      mp4: 'https://aideck.dev/assets/live/gemini.mp4',
      poster: 'https://aideck.dev/assets/live/gemini-poster.jpg',
      webm: undefined,
    });
  });

  test('returns null when a persona has no animatedPortrait configured', () => {
    expect(
      resolveAnimatedPortraitUrls({
        ...PERSONAS.claude,
        animatedPortrait: undefined,
      }),
    ).toBeNull();
  });
});
