/**
 * EditorModule is the plugin contract. Every major subsystem (terrain, water,
 * vegetation, roads, …) ships as one module. A module can contribute:
 *   - a 3D scene component rendered inside the R3F viewport
 *   - a tool-panel rendered in the right dock
 *   - editor tools (toolbar buttons / brushes)
 *   - factory + (de)serialization for its entity kind
 *   - a right-click menu for whatever it puts under the cursor
 *
 * The registry composes them, so adding a subsystem never touches core code.
 */
import type { ComponentType } from 'react';
import type { ModuleMenuContribution } from './contextMenu';
import type { EntityBase, EntityKind, ToolId } from './types';

export interface ToolDescriptor {
  id: ToolId;
  label: string;
  /** A name in the `ui/icons.tsx` registry. Unregistered names render a ◆. */
  icon: string;
  group: 'transform' | 'terrain' | 'paint' | 'place';
}

export interface EditorModule {
  id: string;
  title: string;
  /** Entity kind this module owns, if any. */
  kind?: EntityKind;
  /** Tools this module registers into the toolbar. */
  tools?: ToolDescriptor[];
  /** R3F component (rendered inside <Canvas>) for this module's scene content. */
  SceneComponent?: ComponentType;
  /** React component rendered as a dock panel (plain DOM, not R3F). */
  PanelComponent?: ComponentType;
  /** Create a default entity of this module's kind at a world position. */
  createEntity?: (pos: [number, number, number]) => EntityBase;
  /**
   * This module's right-click menu: a hit-test that says what of its own is
   * under the cursor, and a provider that says what can be done to it. One per
   * module, not one per subject — a module that owns three kinds of handle
   * returns the most specific one from a single hit-test and switches on it in
   * a single provider, which is what keeps "most specific wins" a rule the core
   * can apply rather than a race between contributions.
   *
   * Registered under the module's own id, in registration order, by
   * `moduleRegistry`. See `core/contextMenu.ts`.
   */
  contextMenu?: ModuleMenuContribution;
  /** Called once on registration for any side-effect setup. */
  init?: () => void;
  /**
   * Accra Flight (src/editor): the properties of one selected entity of this module's kind, drawn by the Inspector
   * under its Object section. Clay's own modules have none and keep their dock panels.
   */
  PropertiesComponent?: ComponentType<{ entity: EntityBase }>;
  /** Accra Flight: kinds besides `kind` whose properties this module draws (a module owning blocks draws plants too) */
  kinds?: EntityKind[];
}
