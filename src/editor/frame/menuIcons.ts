// What stands before the rows of the list's and the view's right-click menus that had nothing there, drawn as the editor's other icons are.
import { registerIcon } from '@sculptor/ui/icons';
import { drawn } from './drawn';

const SET: Record<string, string[]> = {
  ungroup: ['M3.500 6.500h6l2 2.500h9v10h-17z', 'M9.500 12l5 4.500M14.500 12l-5 4.500'],
  merge: ['M4.500 5v3a4 4 0 0 0 4 4h11M4.500 19v-3a4 4 0 0 1 4-4', 'M16.500 9l3 3l-3 3'],
  rename: ['M10 6H4v12h6M14 6h6v12h-6', 'M12 4v16M10.500 4h3M10.500 20h3'],
  frame: ['M4 8.500V4h4.500M15.500 4H20v4.500M20 15.500V20h-4.500M8.500 20H4v-4.500', 'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z'],
  add: ['M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z', 'M12 8.500v7M8.500 12h7'],
  take: ['M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z', 'M8.500 12h7'],
  clear: ['M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z', 'M9.200 9.200l5.600 5.600M14.800 9.200l-5.600 5.600'],
  all: ['M4.500 4.500h15v15h-15z', 'M8.500 8.500h.100M15.500 8.500h.100M8.500 15.500h.100M15.500 15.500h.100M12 12h.100'],
  round: ['M4.500 19.500v-5a10 10 0 0 1 10-10h5'],
  apart: ['M4 12h5.500M14.500 12H20', 'M10.500 7l-1 2.500M14.500 14.500l-1 2.500'],
};
for (const [k, d] of Object.entries(SET)) registerIcon(`mn.${k}`, drawn(d));
