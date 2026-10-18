// ACCRA: the shape of spec.js's SPEC (gpuocean's panel table)
export interface SpecItem { id: string; label?: string; type?: 'select' | 'check'; options?: string[]; min?: number; max?: number; step?: number; value?: number | string | boolean; skipParam?: boolean;
  /** ACCRA: what it does, the editor's tooltip */
  hint?: string; inland?: boolean }
export interface SpecGroup { group: string; open?: boolean; items: SpecItem[] }
export declare const SPEC: SpecGroup[];
