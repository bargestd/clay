export interface Face { clay: object; run(id: string, args: unknown[]): Promise<unknown> }
export function makeClay(ask: (name: string, args: unknown[]) => Promise<unknown>, about: { id: string; version: string }, bad: (e: unknown) => void): Face;
