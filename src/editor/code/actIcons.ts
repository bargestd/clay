// What stands before the rows of the code's own menu, a script's menu and a tab's (./CodeBox.tsx, ../scripts/acts.ts): drawn as the editor's other icons are.
import { registerIcon } from '@sculptor/ui/icons';
import { drawn } from '../frame/drawn';

const SET: Record<string, string[]> = {
  cut: ['M6.500 15.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5z', 'M17.500 15.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5z', 'M8 16L16.500 4M16 16L7.500 4'],
  copy: ['M8.500 8.500h11v11h-11z', 'M15.500 8.500v-4h-11v11h4'],
  paste: ['M9 5H5.500v15h13V5H15', 'M9 3.500h6v3H9z', 'M9 11.500h6M9 15h4'],
  made: ['M4 5h7M4 9.500h4M4 14h3', 'M10.500 17.500h6a3 3 0 0 0 3-3V9', 'M16.500 12l3-3l3 3'],
  usages: ['M4 5.500h16M4 10h6M4 14.500h5M4 19h6', 'M15.500 11a3 3 0 1 0 0 6a3 3 0 0 0 0-6z', 'M17.700 16.200l3 3'],
  about: ['M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z', 'M12 11v5M12 8v.100'],
  fixes: ['M12 3.500a5.500 5.500 0 0 0-3 10.100c.600.500 1 1.200 1 2.400h4c0-1.200.400-1.900 1-2.400a5.500 5.500 0 0 0-3-10.100z', 'M10 18.500h4M10.800 21h2.400'],
  rename: ['M10 6H4v12h6M14 6h6v12h-6', 'M12 4v16M10.500 4h3M10.500 20h3'],
  tidy: ['M4 5.500h16M8 10h12M8 14.500h9M4 19h16'],
  surround: ['M8.500 4.500H7a2 2 0 0 0-2 2V10l-1.500 2L5 14v3.500a2 2 0 0 0 2 2h1.500M15.500 4.500H17a2 2 0 0 1 2 2V10l1.500 2L19 14v3.500a2 2 0 0 1-2 2h-1.500', 'M9.500 12h5'],
  comment: ['M9 5L5 19M15 5l-4 14', 'M16.500 12H20'],
  text: ['M3.500 18L8 6l4.500 12M5 14h6', 'M17.500 11.500a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM20.500 11.500v6.500'],
  find: ['M10.500 5a5.500 5.500 0 1 0 0 11a5.500 5.500 0 0 0 0-11z', 'M14.500 14.500l5 5'],
  action: ['M4.500 6l5 5l-5 5', 'M12 17.500h7.500'],
  move: ['M4 5h16v14H4zM12 5v14', 'M14 12h4M16.500 10.500L18 12l-1.500 1.500'],
  away: ['M11 5H5v14h14v-6', 'M14 4.500h5.500V10M19.500 4.500L11 13'],
  folder: ['M3.500 6.500h6l2 2.500h9v10h-17z'],
  on: ['M9.500 14.500l5-5', 'M11 7.500l2-2a3.900 3.900 0 0 1 5.500 5.500l-2 2M13 16.500l-2 2A3.900 3.900 0 0 1 5.500 13l2-2'],
  delete: ['M4.500 6.500h15M9 6.500V4h6v2.500M6.500 6.500l1 13.500h9l1-13.500', 'M10.500 10.500v6M13.500 10.500v6'],
};
for (const [k, d] of Object.entries(SET)) registerIcon(`ed.${k}`, drawn(d));
/** the icon of a row by its id; none: it has none */
export const actIcon = (id: string): string | undefined => (id in SET ? `ed.${id}` : undefined);
