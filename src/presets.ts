import gaming from './presets/gaming.json';
import standard from './presets/standard.json';
import { joinLayouts, newSaved, type SavedSetup, type Setup } from './setup';

/**
 * The key marked ↓. Both layouts leave it empty, so switching costs no key, and
 * it is out of reach of the left hand while gaming.
 */
export const SWITCH_KEY = 42;

export interface Preset extends SavedSetup {
  hint: string;
}

const preset = (name: string, hint: string, savedAt: string, setup: Setup): Preset => ({ ...newSaved(name, setup), id: `preset-${name}`, savedAt, hint });

/** Setups that come with the app. The files are ordinary setup downloads. */
export const PRESETS: Preset[] = [
  preset('Standard + Gaming', 'Both on the keyboard. The ↓ key switches between them.', standard.savedAt, joinLayouts(standard.setup as Setup, gaming.setup as Setup, SWITCH_KEY)),
  preset('Standard', 'On its own', standard.savedAt, standard.setup as Setup),
  preset('Gaming', 'On its own', gaming.savedAt, gaming.setup as Setup),
];
