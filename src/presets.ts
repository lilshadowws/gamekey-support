import gaming from './presets/gaming.json';
import standard from './presets/standard.json';
import { joinLayouts, newSaved, type SavedSetup, type Setup } from './setup';

/**
 * The key in the ↑ position, pressed while holding right Space (Fn). It stays
 * AltGr on its own, and both Fn layers leave it empty.
 */
export const SWITCH_KEY = 31;

export interface Preset extends SavedSetup {
  hint: string;
}

const preset = (name: string, hint: string, savedAt: string, setup: Setup): Preset => ({ ...newSaved(name, setup), id: `preset-${name}`, savedAt, hint });

/** Setups that come with the app. The files are ordinary setup downloads. */
export const PRESETS: Preset[] = [
  preset('Standard + Gaming', 'Both on the keyboard. Hold right Space and press AltGr (the ↑ key) to switch.', standard.savedAt, joinLayouts(standard.setup as Setup, gaming.setup as Setup, SWITCH_KEY)),
  preset('Standard', 'On its own', standard.savedAt, standard.setup as Setup),
  preset('Gaming', 'On its own', gaming.savedAt, gaming.setup as Setup),
];
