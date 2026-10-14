/**
 * The zoom tool's glyph, registered through `icons.tsx`'s public extension
 * point rather than added to its table.
 *
 * Importing this module is what installs it, so anything that renders
 * `<Icon name="zoom" />` — the toolbox button, and `cursors.ts` when it bakes
 * the tool's cursor — has to import it. Both do.
 */
import { ZoomIn } from 'lucide-react';
import { registerIcon } from './icons';

export const ZOOM_ICON = 'zoom';

registerIcon(ZOOM_ICON, ZoomIn);
