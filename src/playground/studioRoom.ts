// The rules for claimed blocks as docs/research/studio proposes them (D4), small enough to try on a page: nothing is
// sent anywhere and there is no server. The real ones would be the Rust crate `clay-doc`; this is not a start on it.
export type Role = 'viewer' | 'builder' | 'admin' | 'owner';
export interface Claim { holder: string; no: number }
export interface Edit { by: string; what: string; blocks: string[]; no: Record<string, number> }

export class Room {
  readonly claims = new Map<string, Claim>();
  readonly log: string[] = [];
  /** late or refused edits, kept for whoever made them */
  readonly drafts: Edit[] = [];
  private next = 1;
  constructor(readonly roles: Record<string, Role>) {}

  private say(t: string): string { this.log.unshift(t); this.log.length = Math.min(this.log.length, 40); return t; }
  private may(who: string, need: Role): boolean { const o: Role[] = ['viewer', 'builder', 'admin', 'owner']; return o.indexOf(this.roles[who]) >= o.indexOf(need); }
  private others(who: string, blocks: readonly string[]): string[] { return [...new Set(blocks.map((b) => this.claims.get(b)?.holder).filter((h): h is string => !!h && h !== who))]; }

  /** all of them, or none */
  claim(who: string, blocks: readonly string[]): string {
    if (!blocks.length) return this.say('Pick a block first.');
    if (!this.may(who, 'builder')) return this.say(`${who} can only look.`);
    const o = this.others(who, blocks);
    if (o.length) return this.say(`Not claimed: ${o.join(' and ')} holds part of that.`);
    for (const b of blocks) if (!this.claims.has(b)) this.claims.set(b, { holder: who, no: this.next++ });
    return this.say(`${who} claimed ${blocks.join(', ')}.`);
  }
  release(who: string, blocks: readonly string[]): string {
    const mine = blocks.filter((b) => this.claims.get(b)?.holder === who);
    for (const b of mine) this.claims.delete(b);
    return this.say(mine.length ? `${who} released ${mine.join(', ')}.` : `None of those are ${who}'s to release.`);
  }
  /** an admin or the owner: taken off, or handed `to` another */
  force(who: string, blocks: readonly string[], to?: string): string {
    if (!this.may(who, 'admin')) return this.say(`Only an admin or the owner can do that. ${who} is a ${this.roles[who]}.`);
    if (to && !this.may(to, 'builder')) return this.say(`${to} can only look, so cannot hold a block.`);
    const held = to ? [...blocks] : blocks.filter((b) => this.claims.has(b));
    if (!held.length) return this.say('Nobody holds those.');
    const from = [...new Set(held.map((b) => this.claims.get(b)?.holder).filter(Boolean))].join(' and ') || 'nobody';
    for (const b of held) if (to) this.claims.set(b, { holder: to, no: this.next++ }); else this.claims.delete(b);
    return this.say(`${who} ${to ? `gave ${held.join(', ')} to ${to}` : `released ${held.join(', ')}`} (held by ${from}).`);
  }
  /** what an edit is made under: the numbers of the claims its maker sees */
  begin(by: string, what: string, blocks: string[]): Edit { return { by, what, blocks, no: Object.fromEntries(blocks.map((b) => [b, this.claims.get(b)?.no ?? 0])) }; }
  /** the server's one check: role, claim and number together. False: kept as a draft */
  send(e: Edit): boolean {
    let no = '';
    const o = this.others(e.by, e.blocks), late = e.blocks.some((b) => e.no[b] !== (this.claims.get(b)?.no ?? 0));
    if (!this.may(e.by, 'builder')) no = `${e.by} can only look`;
    else if (o.length) no = `${o.join(' and ')} holds ${e.blocks.filter((b) => { const h = this.claims.get(b)?.holder; return h && h !== e.by; }).join(', ')}`;
    else if (late) no = 'the claim changed since';
    if (!no) { this.say(`${e.by}: ${e.what}.`); return true; }
    this.drafts.unshift(e);
    this.say(`Refused, kept as a draft for ${e.by}: ${e.what}. ${no[0].toUpperCase()}${no.slice(1)}.`);
    return false;
  }
}
