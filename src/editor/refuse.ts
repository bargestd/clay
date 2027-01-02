// What cannot be done here: why, in the bar along the bottom, and two short taps under the finger that asked for it.
import { useEditor } from '@sculptor/state/store';
import { feelNo } from '../platform/haptics';

export const refuse = (why: string): void => { useEditor.getState().setStatus(why); feelNo(); };
