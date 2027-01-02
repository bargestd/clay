// The code box as windows use it: the editor itself (./CodeBox.tsx, with CodeMirror) is fetched when the first one is shown.
import { lazy, Suspense, type ReactNode } from 'react';
import type { Fault } from './help';
import type { MenuSection } from '@sculptor/core/contextMenu';
import type { Live } from './live';

export interface CodeProps {
  /** scripts/spin.js, plugins/ama.row/main.js: by its end is known what it is written in */
  path: string; text: string;
  /** it can only be read */
  still: boolean;
  /** what went wrong as it ran */
  bad: Fault[];
  type(text: string): void;
  /** the project's other files of its kind, by path, as they stand in the editor */
  others?: Record<string, string>;
  /** to another file, or to a line of the reference (clay/script.d.ts) */
  go?(path: string, line: number): void;
  /** a line to go to, a new object each time */
  to?: { path: string; line: number } | null;
  /** another file changed from here (a name that is used there too) */
  write?(path: string, text: string): void;
  /** while it plays: what it holds, to stand beside the lines that set it */
  live?: Live | null;
  /** at the end of the line under the code */
  foot?: ReactNode;
  /** where that line is drawn, if not under the code: the window's own status bar. None yet, or another view's: nothing is */
  bar?: HTMLElement | null;
  /** which view it is, where the same file may be open in two */
  view?: string;
  /** what the window adds to the menu of a right click: of the file, not of its text */
  menu?(): MenuSection[];
}
const Box = lazy(() => import('./CodeBox'));
export const Code = (p: CodeProps) => <Suspense fallback={<div className="sc-code" />}><Box {...p} /></Suspense>;
