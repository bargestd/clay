import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    __hair: {
      styles: string[];
      selectStyle(id: string): Promise<void>;
      setCamera(name: string): void;
      setLod(lod: number | null): void;
      stats(): { lod: number; hairTriangles: number; shellTriangles: number; cards: number };
      edits(): Array<{ kind: string }>;
      scalp(): { hairline: { forehead: number; knots: number[][] }; sideburns: { length: number } };
      face(): { beard: { length: number; coil: boolean; outline?: { lines: Record<string, number[][]> } }; moustache: { length: number; curl: number } };
      hair: { shown: { hair: boolean; sideburns: boolean; beard: boolean; moustache: boolean; brows: boolean }; overlay: number };
      camera: { position: { x: number; y: number; z: number } };
      editing: { part(): string };
      settings(): { fade?: { height: number } | null; texture?: { curl?: number } };
    };
  }
}

test('every hairstyle generates and renders without errors', async ({ page }) => {
  test.setTimeout(480_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 120_000 });
  const styles = await page.evaluate(() => window.__hair.styles);
  expect(styles.length).toBeGreaterThanOrEqual(50);
  for (const id of styles) {
    await page.evaluate((s) => window.__hair.selectStyle(s), id);
    const stats = await page.evaluate(() => window.__hair.stats());
    expect(stats.hairTriangles + stats.shellTriangles, id).toBeGreaterThan(0);
  }
  // LOD override switches geometry.
  await page.evaluate(() => window.__hair.selectStyle('swept-back-taper'));
  const tris = [];
  for (const lod of [0, 1, 2, 3]) {
    await page.evaluate((l) => window.__hair.setLod(l), lod);
    await page.waitForTimeout(150);
    tris.push(await page.evaluate(() => window.__hair.stats().hairTriangles));
  }
  expect(tris[0]).toBeGreaterThan(tris[3]);
  expect(errors).toEqual([]);
});

test('edits the hairline and grooms the hair with the mouse, with undo', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?fresh&style=messy-medium');
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 90_000 });
  const settle = () => page.waitForFunction(() => document.getElementById('busy')!.hidden).then(() => page.waitForTimeout(400));

  // Hairline preset: fewer cards grow on a receding hairline.
  const before = await page.evaluate(() => window.__hair.stats().cards);
  await page.click('.tabs button[data-tab=head]');
  await page.selectOption('#hlPreset', 'receding');
  await settle();
  expect(await page.evaluate(() => window.__hair.scalp().hairline.forehead)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__hair.stats().cards)).toBeLessThan(before);

  // Comb across the top of the head (front camera), then undo the stroke. The toolbox works from any tab.
  await page.evaluate(() => window.__hair.setCamera('front'));
  await page.click('#tools button[data-tool=comb]');
  const box = (await page.locator('#view').boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height * 0.22;
  await page.mouse.move(x - 40, y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x - 40 + i * 8, y + i * 2);
  await page.mouse.up();
  await settle();
  expect((await page.evaluate(() => window.__hair.edits())).length).toBeGreaterThan(0);
  await expect(page.locator('#styles button[data-id=messy-medium] .edited')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');
  await settle();
  expect(await page.evaluate(() => window.__hair.edits())).toHaveLength(0);
  expect(errors).toEqual([]);
});

test('fades, textures, facial hair, hairline points and razor lines from the panels', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?fresh&style=buzz-cut');
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 90_000 });
  const settle = () => page.waitForFunction(() => document.getElementById('busy')!.hidden).then(() => page.waitForTimeout(400));
  const stats = () => page.evaluate(() => window.__hair.stats());

  // Hair tab: a skin fade on a buzz cut removes shells low on the head; curl is a setting.
  await page.click('.tabs button[data-tab=hair]');
  const plain = (await stats()).shellTriangles;
  await page.selectOption('#fadePreset', 'skinHigh');
  await settle();
  expect((await page.evaluate(() => window.__hair.settings())).fade!.height).toBeGreaterThan(0.05);
  expect((await stats()).shellTriangles).toBeLessThan(plain);
  await page.selectOption('#fadePreset', 'default');
  await settle();
  expect((await page.evaluate(() => window.__hair.settings())).fade).toBeUndefined();

  // Beard tab: a beard adds strands on the face. Head tab: a hairline preset changes the points.
  await page.click('.tabs button[data-tab=beard]');
  const clean = (await stats()).shellTriangles;
  await page.selectOption('#beardPreset', 'full');
  await page.waitForTimeout(600);
  expect((await page.evaluate(() => window.__hair.face())).beard.length).toBeGreaterThan(0.005);
  expect((await stats()).shellTriangles).toBeGreaterThan(clean);
  await page.selectOption('#beardPreset', 'none');
  await page.click('.tabs button[data-tab=head]');
  const knots = (await page.evaluate(() => window.__hair.scalp())).hairline.knots.length;
  await page.selectOption('#hlPreset', 'wave-mid');
  await settle();
  expect((await page.evaluate(() => window.__hair.scalp())).hairline.knots.length).toBeGreaterThan(knots);
  await page.selectOption('#hlPreset', 'natural');
  await settle();

  // Toolbox: draw a razor line on the side of the head; it is one undoable edit, mirrored.
  await page.evaluate(() => window.__hair.setCamera('side'));
  await page.click('#tools button[data-tool=razor]');
  const box = (await page.locator('#view').boundingBox())!;
  const x = box.x + box.width * 0.52, y = box.y + box.height * 0.3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x + i * 6, y + i * 3);
  await page.mouse.up();
  await settle();
  const edits = await page.evaluate(() => window.__hair.edits());
  expect(edits.map((e) => e.kind)).toEqual(['razor', 'razor']);
  await page.click('#undo');
  await settle();
  expect(await page.evaluate(() => window.__hair.edits())).toHaveLength(0);
  expect(errors).toEqual([]);
});

test('shows one kind of hair alone, and styles the beard and the moustache each in its own pane', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?fresh&style=afro-taper');
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 90_000 });
  const pause = () => page.waitForTimeout(700);
  const stats = () => page.evaluate(() => window.__hair.stats());
  const shown = () => page.evaluate(() => ({ ...window.__hair.hair.shown }));
  const camera = () => page.evaluate(() => {
    const p = window.__hair.camera.position;
    return [p.x, p.y, p.z];
  });

  // The beard alone: the head's hair goes, the Beard pane and the library's Beard tab open, the camera moves in.
  const whole = await stats(), home = await camera();
  expect(whole.hairTriangles + whole.shellTriangles).toBeGreaterThan(0);
  await page.dblclick('#parts label:has(input[data-part=beard])');
  await pause();
  expect(await shown()).toEqual({ hair: false, sideburns: false, beard: true, moustache: false, brows: false });
  await expect(page.locator('.tabs button[data-tab=beard]')).toHaveClass(/on/);
  await expect(page.locator('#libTabs button[data-lib=beard]')).toHaveClass(/on/);
  await expect(page.locator('#beardPane')).toBeVisible();
  expect(await camera()).not.toEqual(home);
  expect((await stats()).shellTriangles).toBe(0); // clean shaven, and nothing else is shown

  // A style from the pane, then its own settings: straight strands to start with, coiling is a toggle.
  await page.selectOption('#beardPreset', 'full');
  await pause();
  const straight = (await stats()).shellTriangles;
  expect(straight).toBeGreaterThan(0);
  expect((await page.evaluate(() => window.__hair.face())).beard.coil).toBe(false);
  await page.check('#beardCoil');
  await pause();
  expect((await page.evaluate(() => window.__hair.face())).beard.coil).toBe(true);
  expect((await stats()).shellTriangles).toBeGreaterThan(straight); // coils take more segments a strand
  await expect(page.locator('#beardPreset')).toHaveValue('full'); // still the same style

  // Shape it on the face: drag the middle point of the neckline up.
  await page.click('#beardEdit');
  await pause();
  expect(await page.evaluate(() => window.__hair.hair.overlay)).toBe(1);
  const at = await page.evaluate(() => {
    const H = window.__hair as unknown as { hair: { group: { parent: { getObjectByName(n: string): { children: Array<{ userData: { line: { id: string }; knot: number }; position: { clone(): { project(c: unknown): { x: number; y: number } } } }> } } } }; camera: unknown };
    const handle = H.hair.group.parent.getObjectByName('face-editor').children.find((h) => h.userData.line.id === 'neck' && h.userData.knot === 0)!;
    const p = handle.position.clone().project(H.camera);
    const r = document.getElementById('view')!.getBoundingClientRect();
    return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height];
  });
  await page.mouse.move(at[0], at[1]);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(at[0], at[1] - i * 4);
  await page.mouse.up();
  await pause();
  const outline = (await page.evaluate(() => window.__hair.face())).beard.outline!;
  expect(outline.lines.neck[0][1]).toBeGreaterThan(0.002);
  await expect(page.locator('#beardPreset')).toHaveValue('custom');
  // Undo takes the point's move back, redo puts it back: the history covers points and panes, not only brushes.
  await page.click('#undo');
  await pause();
  expect((await page.evaluate(() => window.__hair.face())).beard.outline).toBeUndefined();
  await expect(page.locator('#beardPreset')).toHaveValue('full');
  await page.click('#redo');
  await pause();
  expect((await page.evaluate(() => window.__hair.face())).beard.outline!.lines.neck[0][1]).toBeGreaterThan(0.002);

  // Keep it as a style of one's own: it joins the library under "Yours", with a thumbnail, and comes back with a click.
  await page.click('#beardEdit');
  await page.fill('#beardStyleName', 'Mine');
  await page.click('#beardStyleSave');
  await pause();
  const mine = page.locator('.lib-pane[data-lib=beard] .own .card');
  await expect(mine).toHaveCount(1);
  await expect(mine).toHaveClass(/on/);
  await expect(mine.locator('img')).toHaveAttribute('src', /^data:image\/png/);
  await page.click('#beardOutlineReset');
  await pause();
  expect((await page.evaluate(() => window.__hair.face())).beard.outline).toBeUndefined();
  await mine.click();
  await pause();
  expect((await page.evaluate(() => window.__hair.face())).beard.outline!.lines.neck[0][1]).toBeGreaterThan(0.002);
  expect((await page.evaluate(() => window.__hair.face())).beard.coil).toBe(true); // coiling is the hair's, kept through a change of style

  // The razor works on the beard: a line drawn across the cheek is the face's edit, not the hairstyle's.
  await page.click('#tools button[data-tool=razor]');
  const box = (await page.locator('#view').boundingBox())!;
  const rx = box.x + box.width * 0.56, ry = box.y + box.height * 0.5;
  await page.mouse.move(rx, ry);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(rx + i * 5, ry + i * 3);
  await page.mouse.up();
  await pause();
  const groomed = await page.evaluate(() => (window.__hair.face() as unknown as { groom?: Array<{ kind: string }> }).groom ?? []);
  expect(groomed.map((op) => op.kind)).toEqual(['razor', 'razor']);
  expect(await page.evaluate(() => window.__hair.edits())).toHaveLength(0);
  await page.click('#tools button[data-tool=orbit]');

  // Turning to the moustache's pane while the beard is shown alone shows the moustache instead.
  await page.click('.tabs button[data-tab=moustache]');
  await pause();
  expect(await page.evaluate(() => window.__hair.editing.part())).toBe('moustache');
  expect((await shown()).moustache).toBe(true);
  expect((await shown()).beard).toBe(false);
  await page.click('.lib-pane[data-lib=moustache] .card[data-id=handlebar]');
  await pause();
  expect((await page.evaluate(() => window.__hair.face())).moustache.curl).toBeGreaterThan(0);
  expect((await stats()).shellTriangles).toBeGreaterThan(0);

  // The sideburns have a view and a pane too; a skin tone is one more undoable step.
  await page.dblclick('#parts label:has(input[data-part=sideburns])');
  await pause();
  expect(await shown()).toEqual({ hair: false, sideburns: true, beard: false, moustache: false, brows: false });
  await expect(page.locator('#sideburnsPane')).toBeVisible();
  await page.click('.tabs button[data-tab=look]');
  await page.click('#skins button[data-skin="#614437"]');
  expect(await page.evaluate(() => (window.__hair as unknown as { skin(): string | null }).skin())).toBe('#614437');
  await page.click('#undo');
  expect(await page.evaluate(() => (window.__hair as unknown as { skin(): string | null }).skin())).toBeNull();

  // Everything again: the camera returns to where it was.
  await page.click('#parts button[data-part=all]');
  await pause();
  expect(await shown()).toEqual({ hair: true, sideburns: true, beard: true, moustache: true, brows: true });
  const back = await camera();
  for (let i = 0; i < 3; i++) expect(back[i]).toBeCloseTo(home[i], 4);

  // Any combination: each kind of hair has a tick of its own, and All ticks them all again.
  await page.uncheck('#parts input[data-part=moustache]');
  await page.uncheck('#parts input[data-part=sideburns]');
  await pause();
  expect(await shown()).toEqual({ hair: true, sideburns: false, beard: true, moustache: false, brows: true });
  await expect(page.locator('#parts button[data-part=all]')).not.toHaveClass(/on/);
  // (A combination is not one kind alone: the camera and the panes stay where they are.)
  expect(await page.evaluate(() => window.__hair.editing.part())).toBe('all');
  const still = await camera();
  for (let i = 0; i < 3; i++) expect(still[i]).toBeCloseTo(home[i], 4);
  await page.click('#parts button[data-part=all]');
  await pause();
  expect(await shown()).toEqual({ hair: true, sideburns: true, beard: true, moustache: true, brows: true });
  await expect(page.locator('#parts input[data-part=moustache]')).toBeChecked();
  await expect(page.locator('#parts button[data-part=all]')).toHaveClass(/on/);
  expect(errors).toEqual([]);
});

test('shows the hair as cards, draws less at coarser levels of detail, and rests when nothing changes', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  type Hook = {
    lodStats(): Array<{ cards: number; strands: number; cardTriangles: number; strandTriangles: number; coatTriangles: number }>;
    stats(): { strands: number; cards: number; lod: number };
    frame(): number;
    hair: Record<string, { visible: boolean; geometry: { getIndex(): { count: number } | null } }> & { debug: number };
    editing: { applyEdits(ops: unknown[]): void };
    face(): { groom?: unknown[] };
  };
  const hook = <T>(f: (h: Hook) => T) => page.evaluate(`(${f})(window.__hair)`) as Promise<T>;
  const pause = () => page.waitForTimeout(700);
  await page.goto('/?fresh&style=textured-quiff');
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 120_000 });

  // The cards view: every card a plain polygon with its quads outlined, the head a mesh, in place of the finished picture.
  await page.click('#cardsView');
  await pause();
  const view = await hook((h) => ({
    debug: h.hair.debug, cards: h.hair.cardFill.visible, outlines: h.hair.cardWire.geometry.getIndex()?.count ?? 0, beauty: h.hair.hairOpaque.visible || h.hair.hairBlend.visible,
    head: h.hair.head.visible, mesh: h.hair.headClay.visible && h.hair.headWire.visible, strands: h.hair.strands.visible, standIn: h.hair.standFill.visible,
  }));
  // (The short hair under the quiff and the brows show as the cards that stand in for their strands, not as ribbons.)
  expect(view).toMatchObject({ debug: 8, cards: true, beauty: false, head: false, mesh: true, strands: false, standIn: true });
  expect(view.outlines).toBeGreaterThan(1000);
  await expect(page.locator('#cardsView')).toHaveClass(/on/);
  expect(await page.locator('#debug').inputValue()).toBe('8');
  // Each level of detail shows its own cards.
  const outlines = [];
  for (const lod of [0, 3]) {
    await page.evaluate((l) => window.__hair.setLod(l), lod);
    outlines.push(await hook((h) => h.hair.cardWire.geometry.getIndex()?.count ?? 0));
  }
  expect(outlines[1]).toBeLessThan(outlines[0]);
  await page.evaluate(() => window.__hair.setLod(null));
  // An afro has cards of its own to show too: coil cards over its body's mesh, and cards for the short hair of its taper
  // (the ones that stand in for its coat layers and its strands), in place of the strands' ribbons.
  await page.evaluate(() => window.__hair.selectStyle('afro-taper'));
  expect(await hook((h) => ({ own: h.hair.cardFill.visible, standIn: h.hair.standFill.visible && h.hair.standWire.visible, body: h.hair.massClay.visible && h.hair.massWire.visible, coat: h.hair.shells.visible, strands: h.hair.strands.visible })))
    .toEqual({ own: false, standIn: true, body: true, coat: false, strands: false });
  expect((await hook((h) => h.stats())).cards).toBeGreaterThan(1000);
  await page.click('#cardsView');
  expect(await hook((h) => ({ debug: h.hair.debug, head: h.hair.head.visible, coat: h.hair.shells.visible, mesh: h.hair.headClay.visible }))).toEqual({ debug: 0, head: true, coat: true, mesh: false });

  // Levels of detail: each coarser one draws fewer strands and fewer triangles; the coarsest none.
  await page.evaluate(() => window.__hair.selectStyle('buzz-cut'));
  const lods = await hook((h) => h.lodStats());
  expect(lods).toHaveLength(4);
  const total = (l: (typeof lods)[number]) => l.cardTriangles + l.strandTriangles + l.coatTriangles;
  expect(lods[0].strands).toBeGreaterThan(50_000);
  expect(lods[1].strands).toBeLessThan(lods[0].strands * 0.6);
  expect(lods[2].strands).toBeLessThan(lods[1].strands * 0.6);
  expect(lods[3].strands).toBe(0);
  expect(total(lods[1])).toBeLessThan(total(lods[0]) * 0.5);
  expect(total(lods[2])).toBeLessThan(total(lods[1]) * 0.5);
  for (const lod of [0, 1, 2, 3]) {
    await page.evaluate((l) => window.__hair.setLod(l), lod);
    expect((await hook((h) => h.stats())).strands).toBe(lods[lod].strands);
  }
  // At the coarsest level cards stand in for the strands (none were drawn there before); drawn as cards, they do at every level.
  expect((await hook((h) => h.stats())).cards).toBeGreaterThan(100);
  await page.evaluate(() => (window.__hair as unknown as { setHairAs(v: string): void }).setHairAs('cards'));
  await page.evaluate(() => window.__hair.setLod(0));
  const asCards = await hook((h) => ({ ...h.stats(), strandsShown: h.hair.strands.visible, cardsShown: h.hair.standBlend.visible }));
  expect(asCards.strands).toBe(0);
  expect(asCards.cards).toBeGreaterThan(3000);
  expect(asCards).toMatchObject({ strandsShown: false, cardsShown: true });
  await expect(page.locator('#hairAs')).toHaveValue('cards');
  await page.evaluate(() => (window.__hair as unknown as { setHairAs(v: string): void }).setHairAs('auto'));
  expect((await hook((h) => h.stats())).strands).toBe(lods[0].strands);
  await page.evaluate(() => window.__hair.setLod(3));
  await pause();
  await page.waitForTimeout(800);
  await expect(page.locator('#lodRows tr')).toHaveCount(4);
  await expect(page.locator('#lodRows tr.on td').first()).toHaveText('LOD 3');
  await page.evaluate(() => window.__hair.setLod(null));

  // Nothing changing, nothing is drawn (but for a frame twice a second); a change is drawn at once.
  await page.mouse.move(5, 5);
  await page.waitForTimeout(2500);
  const f0 = await hook((h) => h.frame());
  await page.waitForTimeout(3000);
  const f1 = await hook((h) => h.frame());
  expect(f1 - f0).toBeLessThanOrEqual(8);
  await expect(page.locator('#stats')).toContainText('idle');
  await page.evaluate(() => window.__hair.setCamera('side'));
  await expect.poll(() => hook((h) => h.frame()), { timeout: 10_000 }).toBeGreaterThan(f1);

  // A brush over the beard works on the beard; with the beard hidden, the same stroke is the hairstyle's.
  await page.evaluate(() => window.__hair.selectStyle('afro'));
  await page.evaluate(() => document.querySelector<HTMLElement>('.lib-pane[data-lib=beard] .card[data-id=full]')!.click());
  await pause();
  const dab = { kind: 'brush', stroke: 901, tool: 'length', c: [0.045, -0.075, 0.062], a: [0, 0, -1], r: 0.012, depth: 0.03, s: -0.5 };
  await page.evaluate((op) => (window.__hair.editing as unknown as { applyEdits(ops: unknown[]): void }).applyEdits([op]), dab);
  expect((await hook((h) => h.face())).groom ?? []).toHaveLength(1);
  expect(await page.evaluate(() => window.__hair.edits())).toHaveLength(0);
  await page.dblclick('#parts label:has(input[data-part=hair])');
  await pause();
  await page.evaluate((op) => (window.__hair.editing as unknown as { applyEdits(ops: unknown[]): void }).applyEdits([{ ...op, stroke: 902 }]), dab);
  expect((await hook((h) => h.face())).groom ?? []).toHaveLength(1);
  expect(await page.evaluate(() => window.__hair.edits())).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('hair hangs towards the ground when the head is posed, stays on the shoulders when it turns, swings and settles, and is groomed upright', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  type Hook = {
    pose(): { nod: number; tilt: number; turn: number };
    moving(): boolean;
    frame(): number;
    setPose(nod: number, tilt?: number, swing?: boolean): void;
    setTurn(turn: number, swing?: boolean): void;
    selectStyle(id: string): Promise<void>;
    hair: {
      swing: { uSwing: { value: { w: number } }; uSwingFree: { value: number }; uHang: { value: { x: number; y: number; z: number } }; uTurn: { value: { x: number; y: number } } };
      hairOpaque: { geometry: { getAttribute(name: string): { array: ArrayLike<number>; count: number } } };
    };
    editing: { setTool(id: string): void; setSettings(s: unknown): void };
  };
  const hook = <T>(f: (h: Hook) => T) => page.evaluate(`(${f})(window.__hair)`) as Promise<T>;
  const turn = () => hook((h) => (h.hair.swing.uSwing.value.w * 180) / Math.PI);
  const resting = () => expect.poll(() => hook((h) => h.moving()), { timeout: 30_000 }).toBe(false);
  await page.goto('/?fresh&style=box-braids');
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 120_000 });

  // Upright, the hair is exactly as it was grown.
  expect(await turn()).toBe(0);
  expect(await hook((h) => h.moving())).toBe(false);
  const upright = await page.locator('#view').screenshot();

  // Chin down: the hair swings forward to hang towards the ground, and settles there.
  await page.click('#poses button[data-pose="50,0"]');
  expect(await hook((h) => h.pose())).toEqual({ nod: 50, tilt: 0, turn: 0 });
  await expect(page.locator('#poseNod')).toHaveValue('50');
  await expect(page.locator('#poseNodOut')).toHaveText('50°');
  expect(await hook((h) => h.moving())).toBe(true);
  await resting();
  expect(await turn()).toBeCloseTo(50, 1);
  // "Down" is forward of the head's own down now (its chin is down).
  const hang = await hook((h) => ({ ...h.hair.swing.uHang.value }));
  expect(hang.z).toBeGreaterThan(0.7);
  expect(hang.y).toBeLessThan(-0.6);
  const down = await page.locator('#view').screenshot();
  expect(down.equals(upright)).toBe(false);
  // Nothing more is drawn once it has settled.
  await page.mouse.move(5, 5);
  await page.waitForTimeout(1500);
  const f0 = await hook((h) => h.frame());
  await page.waitForTimeout(2500);
  expect((await hook((h) => h.frame())) - f0).toBeLessThanOrEqual(8);

  // Hair that does not answer to gravity keeps its shape in the same pose.
  await page.uncheck('#gravity');
  await resting();
  expect(await turn()).toBe(0);
  expect(await hook((h) => h.pose())).toEqual({ nod: 50, tilt: 0, turn: 0 });
  await page.check('#gravity');
  await resting();
  expect(await turn()).toBeCloseTo(50, 1);

  // Upside down, the head holds none of it up.
  await page.click('#poses button[data-pose="180,0"]');
  await resting();
  expect(await turn()).toBeCloseTo(180, 0);
  expect(await hook((h) => h.hair.swing.uSwingFree.value)).toBe(1);

  // Looking over a shoulder: the head turns on the shoulders, which stay where they are.
  // Gravity is where it was; the loose hair trails the turn, comes round and settles.
  await page.click('#poses button[data-pose="0,0,65"]');
  expect(await hook((h) => h.pose())).toEqual({ nod: 0, tilt: 0, turn: 65 });
  await expect(page.locator('#poseTurn')).toHaveValue('65');
  await expect(page.locator('#poseTurnOut')).toHaveText('65°');
  await expect(page.locator('#poses button.on')).toHaveText('Over the shoulder');
  expect(await hook((h) => h.moving())).toBe(true);
  await resting();
  expect(await turn()).toBe(0);
  const neck = await hook((h) => ({ x: h.hair.swing.uTurn.value.x, y: h.hair.swing.uTurn.value.y }));
  expect(neck.x).toBeCloseTo((65 * Math.PI) / 180, 5);
  expect(neck.y).toBe(0);
  expect((await page.locator('#view').screenshot()).equals(upright)).toBe(false);
  // The braids that lie on the shoulders say so, vertex by vertex: that is what keeps them there.
  expect(await hook((h) => {
    const a = h.hair.hairOpaque.geometry.getAttribute('hRest').array;
    let n = 0;
    for (let i = 0; i < a.length; i++) if (a[i] > 230) n++;
    return n / a.length;
  })).toBeGreaterThan(0.15);
  // The turn has a slider of its own, and the other way is the other shoulder.
  await page.locator('#poseTurn').evaluate((el: HTMLInputElement) => {
    el.value = '-40';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(await hook((h) => h.pose())).toEqual({ nod: 0, tilt: 0, turn: -40 });
  expect(await hook((h) => h.moving())).toBe(true);
  await resting();
  expect(await hook((h) => h.hair.swing.uTurn.value.y)).toBe(0);
  expect(await hook((h) => h.hair.swing.uTurn.value.x)).toBeCloseTo((-40 * Math.PI) / 180, 5);

  // Picking a tool brings the head upright: hair is groomed as it was grown.
  await hook((h) => h.editing.setTool('comb'));
  expect(await hook((h) => h.pose())).toEqual({ nod: 0, tilt: 0, turn: 0 });
  expect(await hook((h) => h.hair.swing.uTurn.value.x)).toBe(0);
  expect(await turn()).toBe(0);
  expect(await hook((h) => h.moving())).toBe(false);
  await expect(page.locator('#poses button.on')).toHaveText('Upright');
  // And posing the head puts the tool away.
  await page.locator('#poseTilt').evaluate((el: HTMLInputElement) => {
    el.value = '30';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#tools button.on, .tool-group button.on').first()).toHaveAttribute('data-tool', 'orbit');
  await resting();
  expect(await turn()).toBeCloseTo(30, 1);

  // Rocking the head keeps the hair moving; stopping it lets the hair settle in the pose.
  await page.check('#sway');
  await expect.poll(() => hook((h) => h.moving()), { timeout: 20_000 }).toBe(true);
  await page.uncheck('#sway');
  await resting();
  expect(await turn()).toBeCloseTo(30, 1);

  // Hold: a style's hair gives way less the more firmly it is held.
  const most = () => hook((h) => {
    const a = h.hair.hairOpaque.geometry.getAttribute('hSwing').array;
    let m = 0;
    for (let i = 3; i < a.length; i += 4) m = Math.max(m, a[i]);
    return m / 32767;
  });
  await page.evaluate(() => window.__hair.selectStyle('curtains'));
  await page.waitForFunction(() => (document.getElementById('busy') as HTMLElement).hidden);
  const loose = await most();
  expect(loose).toBeGreaterThan(0.3);
  await hook((h) => h.editing.setSettings({ shape: { hold: 3 } }));
  await expect.poll(most, { timeout: 30_000 }).toBeLessThan(loose * 0.3);

  // Wind: its speed has a slider of its own.
  await page.check('#wind');
  await page.locator('#windSpeed').evaluate((el: HTMLInputElement) => {
    el.value = '2';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#windSpeedOut')).toHaveText('×2.00');
  expect(await page.evaluate(() => (window.__hair.hair as unknown as { windSpeed: number; windEnabled: boolean }).windSpeed)).toBe(2);
  await page.uncheck('#wind');
  expect(errors).toEqual([]);
});
