// Accra Flight: the dock's model is the game's own since 26 Dec 2026 (src/editor/frame/dock.ts: one side, one to five
// groups); what stays here is Clay's entry point for the parts that bring a tab on screen by its id.
import { showTab } from '../../../editor/ui/dockFloat';

/** bring a panel on screen: its tab in the dock, its window, or Assets and Sounds where they open */
export function revealDockTab(tabId: string): void { showTab(tabId); }
