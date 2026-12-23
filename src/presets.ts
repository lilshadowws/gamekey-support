import gaming from './presets/gaming.json';
import standard from './presets/standard.json';
import type { SavedSetup } from './setup';

/** Setups that come with the app. The files are ordinary setup downloads. */
export const PRESETS: SavedSetup[] = [standard, gaming].map(({ name, savedAt, setup }) => ({
  id: `preset-${name}`,
  name,
  savedAt,
  setup: setup as SavedSetup['setup'],
}));
