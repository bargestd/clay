import { registerMenuProvider } from './contextMenu';
import type { EditorModule } from './EditorModule';

/** Global ordered registry of editor modules. Order = dock/render order. */
class ModuleRegistry {
  private modules: EditorModule[] = [];

  register(mod: EditorModule) {
    if (this.modules.some((m) => m.id === mod.id)) {
      console.warn(`[registry] module "${mod.id}" already registered`);
      return;
    }
    mod.init?.();
    // Registration order is menu order: a module's sections land in the same
    // sequence its panels and scene content do, unless it asks for an explicit
    // `order`. See `MENU_ORDER` in `core/contextMenu.ts`.
    if (mod.contextMenu) registerMenuProvider({ id: mod.id, ...mod.contextMenu });
    this.modules.push(mod);
  }

  all() {
    return this.modules;
  }

  byKind(kind: string) {
    return this.modules.find((m) => m.kind === kind);
  }

  /** Accra Flight: the module that draws the properties of an entity of this kind (its `kind`, or one of `kinds`) */
  propertiesFor(kind: string, id?: string) {
    // Accra Flight: a singleton row's own module first (the sea and the inland water are both `water`)
    return (id !== undefined ? this.modules.find((m) => m.PropertiesComponent && m.id === id) : undefined)
      ?? this.modules.find((m) => m.PropertiesComponent && (m.kind === kind || m.kinds?.includes(kind as never)));
  }

  panels() {
    return this.modules.filter((m) => m.PanelComponent);
  }

  sceneComponents() {
    return this.modules.filter((m) => m.SceneComponent);
  }

  tools() {
    return this.modules.flatMap((m) => m.tools ?? []);
  }
}

export const registry = new ModuleRegistry();
