// Browser stability check (headless Edge). NOT part of `npm test`: it needs the dev server.
//   1. npm run dev          (this script expects http://localhost:5173/, or set SANDBOX_URL)
//   2. npm run test:browser
// Headless Edge draws in software at ~11 fps, so timings use generous margins.
// It checks behaviour and counters only; it cannot judge how the motion looks.
import puppeteer from 'puppeteer-core';
import { fileURLToPath } from 'node:url';

const APP_URL = process.env.SANDBOX_URL ?? 'http://localhost:5173/';
const EDGE = process.env.EDGE_PATH ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROUNDS = 10;
const SETTLE_TIMEOUT = 45_000;

// Known driver noise from SwiftShader (software GL), not an app problem.
const NOISE = [/GL Driver Message/i, /GPU stall/i];

const results = [];
const problems = []; // console errors/warnings + uncaught page errors
let currentCheck = 'startup';

function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' - ' + detail : ''}`);
}

async function reachable() {
  try { return (await fetch(APP_URL)).ok; } catch { return false; }
}

if (!(await reachable())) {
  console.error(`Dev server not reachable at ${APP_URL}. Start it with "npm run dev" first.`);
  process.exit(2);
}

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: true,
  userDataDir: fileURLToPath(new URL('../node_modules/.cache/edge-profile', import.meta.url)),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--window-size=1400,900'],
  defaultViewport: { width: 1400, height: 900 },
});

const page = await browser.newPage();
page.on('console', (msg) => {
  const type = msg.type();
  if (type !== 'error' && type !== 'warn' && type !== 'warning') return;
  const text = msg.text();
  if (NOISE.some((re) => re.test(text))) return;
  problems.push({ check: currentCheck, text: `[${type}] ${text}` });
});
page.on('pageerror', (err) => problems.push({ check: currentCheck, text: `[pageerror] ${err.message}` }));

// Console problems found while a check ran count against that check.
function endCheck(name, ok, detail = '') {
  const mine = problems.filter((p) => p.check === name);
  if (mine.length) {
    record(name, false, `${detail} console problems: ${mine.map((p) => p.text).join(' | ')}`.trim());
  } else {
    record(name, ok, detail);
  }
}

// Everything below runs in the page. `S` is window.__sandbox.
const settle = () => page.evaluate((timeout) => new Promise((resolve) => {
  const S = window.__sandbox;
  const start = performance.now();
  const tick = () => {
    const idle = S.controller.animationManager.count === 0 && S.controller.diceAnimations.activeCount === 0;
    if (idle) return resolve(true);
    if (performance.now() - start > timeout) return resolve(false);
    setTimeout(tick, 100);
  };
  tick();
}), SETTLE_TIMEOUT);

// A mouse resting on the deck legitimately re-hovers the top card, so keep it away.
const parkMouse = () => page.mouse.move(5, 5);

const snapshot = () => page.evaluate(() => {
  const S = window.__sandbox;
  const c = S.controller;
  return {
    textures: S.renderer.info.memory.textures,
    geometries: S.renderer.info.memory.geometries,
    bodies: S.physics.bodyCount,
    colliders: S.physics.colliderCount,
    deckCards: c.deck.cards.length,
    totalCards: c.cards.length,
    deckValid: c.deck.isValid(),
    animations: c.animationManager.count,
    tweens: c.animationManager.tweenCount,
    dice: c.dice.length,
    sceneChildren: S.scene.children.length,
  };
});

// After a full reset the table must be back to its quiet state.
async function assertQuiet(label, base) {
  await parkMouse();
  const ok = await settle();
  const s = await snapshot();
  const errs = [];
  if (!ok) errs.push(`animations did not finish (${await page.evaluate(() => [...window.__sandbox.controller.animationManager.active.keys()].join(', '))})`);
  if (!s.deckValid) errs.push('deck invalid');
  if (s.deckCards !== s.totalCards) errs.push(`deck has ${s.deckCards}/${s.totalCards} cards`);
  if (s.animations !== 0 || s.tweens !== 0) errs.push(`orphans: animations ${s.animations}, tweens ${s.tweens}`);
  if (s.dice !== 0) errs.push(`${s.dice} dice left`);
  if (base && (s.bodies !== base.bodies || s.colliders !== base.colliders)) {
    errs.push(`physics ${s.bodies}/${s.colliders} vs baseline ${base.bodies}/${base.colliders}`);
  }
  return { s, errs: errs.map((e) => `${label}: ${e}`) };
}

try {
  // ---- 1. Load check -------------------------------------------------------
  currentCheck = '1 load';
  await page.goto(APP_URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__sandbox?.controller && window.__sandbox?.tabletop, { timeout: 60_000 });
  await parkMouse();
  await settle();
  await new Promise((r) => setTimeout(r, 1500)); // let async restores and first frames finish
  const start = await snapshot();
  endCheck('1 load', start.totalCards > 0 && start.deckValid,
    `${start.totalCards} cards, ${start.textures} textures, ${start.bodies} bodies`);

  // ---- 2. Repeated reset + 6. leak check ----------------------------------
  currentCheck = '2 repeated reset';
  const afterRounds = [];
  let errs2 = [];
  for (let i = 0; i < ROUNDS; i++) {
    await page.evaluate(async () => {
      const t = window.__sandbox.tabletop;
      await t.shuffleDeck();
      await t.drawCard();
      await t.dealCards({ count: 3 });
      await t.rollDice({ count: 3 });
      await t.reset();
    });
    const { s, errs } = await assertQuiet(`round ${i + 1}`, i === 0 ? null : afterRounds[0]);
    afterRounds.push(s);
    errs2 = errs2.concat(errs);
  }
  endCheck('2 repeated reset', errs2.length === 0,
    errs2.length ? errs2.slice(0, 4).join('; ') : `${ROUNDS} rounds, deck valid, no orphans, physics back to baseline`);

  currentCheck = '6 leak check';
  const first = afterRounds[0];
  const last = afterRounds[ROUNDS - 1];
  const leaks = [];
  if (last.textures > first.textures) leaks.push(`textures ${first.textures} -> ${last.textures}`);
  if (last.geometries > first.geometries) leaks.push(`geometries ${first.geometries} -> ${last.geometries}`);
  if (last.sceneChildren > first.sceneChildren) leaks.push(`scene children ${first.sceneChildren} -> ${last.sceneChildren}`);
  endCheck('6 leak check', leaks.length === 0,
    leaks.length ? leaks.join(', ') : `round 1 vs round ${ROUNDS}: ${last.textures} textures, ${last.geometries} geometries, ${last.sceneChildren} scene children`);
  const base = afterRounds[ROUNDS - 1];

  // ---- 3. Rapid interaction ------------------------------------------------
  currentCheck = '3 rapid interaction';
  await page.evaluate(() => {
    const t = window.__sandbox.tabletop;
    const fire = (p) => p.catch((e) => console.error('rapid action rejected:', e?.message ?? e));
    // Deliberately not awaited: actions overlap, get refused, cancel each other.
    fire(t.shuffleDeck());
    fire(t.drawCard()); fire(t.drawCard()); fire(t.drawCard());
    fire(t.dealCards({ count: 4 }));
    fire(t.rollDice({ count: 5 }));
    t.cancelAnimations();
    fire(t.rollDice({ count: 2 }));
    fire(t.shuffleDeck());
    fire(t.flipAllDealt());
    t.cancelAnimations();
    fire(t.rollDice({ count: 1 }));
    fire(t.reset());
    fire(t.drawCard());
    fire(t.rollDice({ count: 3 }));
  });
  // A second burst after a short pause, while the first is partly running.
  await new Promise((r) => setTimeout(r, 400));
  await page.evaluate(() => {
    const t = window.__sandbox.tabletop;
    const fire = (p) => p.catch((e) => console.error('rapid action rejected:', e?.message ?? e));
    fire(t.shuffleDeck()); t.cancelAnimations(); fire(t.dealCards({ count: 2 })); fire(t.reset());
  });
  await page.evaluate(() => window.__sandbox.tabletop.reset());
  const r3 = await assertQuiet('after burst', base);
  endCheck('3 rapid interaction', r3.errs.length === 0, r3.errs.join('; ') || 'settled, deck valid, no orphans');

  // ---- 4. Resize -----------------------------------------------------------
  currentCheck = '4 resize';
  const sizes = [[800, 600], [1920, 1080], [500, 900], [1400, 900]];
  const errs4 = [];
  // Start an animation so a resize happens mid-flight.
  await page.evaluate(() => { window.__sandbox.tabletop.shuffleDeck().catch(() => {}); });
  for (const [w, h] of sizes) {
    await page.setViewport({ width: w, height: h });
    // Wait for the resize to reach the camera (slow frames under software rendering), up to 3 s.
    await page.waitForFunction((a) => Math.abs(window.__sandbox.gameCamera.camera.aspect - a) < 0.02, { timeout: 3000 }, w / h).catch(() => {});
    const m = await page.evaluate(() => {
      const S = window.__sandbox;
      const cv = document.querySelector('canvas');
      return { cw: cv.clientWidth, ch: cv.clientHeight, aspect: S.gameCamera.camera.aspect };
    });
    if (Math.abs(m.cw - w) > 2 || Math.abs(m.ch - h) > 2) errs4.push(`${w}x${h}: canvas ${m.cw}x${m.ch}`);
    if (Math.abs(m.aspect - w / h) > 0.02) errs4.push(`${w}x${h}: camera aspect ${m.aspect.toFixed(3)} vs ${(w / h).toFixed(3)}`);
  }
  await page.evaluate(() => window.__sandbox.tabletop.reset());
  const r4 = await assertQuiet('after resize', base);
  errs4.push(...r4.errs);
  endCheck('4 resize', errs4.length === 0, errs4.join('; ') || `${sizes.length} sizes: canvas and camera aspect follow, still valid`);

  // ---- 5. Config changes ---------------------------------------------------
  currentCheck = '5 config changes';
  const errs5 = [];
  await page.evaluate(async () => {
    const S = window.__sandbox;
    const t = S.tabletop;
    const fire = (p) => p.catch((e) => console.error('config action rejected:', e?.message ?? e));
    // Change settings while animations and dice are running.
    fire(t.shuffleDeck());
    fire(t.rollDice({ count: 3 }));
    await new Promise((r) => setTimeout(r, 300));
    for (const name of ['Snappy', 'Cinematic', 'Realistic']) S.tools.applyPreset('animation', name);
    S.tools.applyLook('Dark Minimalist');
    S.tools.applyLook('Dark Dungeon');
    // "Restore default settings" mid-animation: every category back to defaults.
    for (const cat of ['animation', 'camera', 'lighting', 'physics', 'geometry', 'material', 'audio']) S.tools.resetCategory(cat);
    fire(t.drawCard());
    S.tools.resetCategory('physics');
  });
  const r5a = await assertQuiet('after config changes', base);
  errs5.push(...r5a.errs.filter((e) => !/dice left|physics/.test(e))); // dice from this test may still lie on the table
  await page.evaluate(() => window.__sandbox.tabletop.reset());
  const r5 = await assertQuiet('after reset', base);
  errs5.push(...r5.errs);
  // Config must still be usable: a normal action works with default settings.
  const works = await page.evaluate(async () => (await window.__sandbox.tabletop.drawCard()) !== undefined);
  if (!works) errs5.push('drawCard failed after restoring defaults');
  await page.evaluate(() => window.__sandbox.tabletop.reset());
  const r5b = await assertQuiet('final', base);
  errs5.push(...r5b.errs);
  endCheck('5 config changes', errs5.length === 0, errs5.join('; ') || 'presets, looks and category resets mid-animation: no errors, quiet afterwards');

  // ---- 7. Hotkeys Q, 1, 2, 3, 5 (real key presses) -------------------------
  currentCheck = '7 hotkeys';
  const errs7 = [];
  await page.evaluate(() => window.__sandbox.tabletop.reset());
  await parkMouse();
  await settle();
  const diceCount = () => page.evaluate(() => window.__sandbox.controller.dice.length);

  // Q: draw a card, inspect it (= select it), press Q, expect it on the discard pile.
  const discardBefore = await page.evaluate(() => window.__sandbox.controller.discard.cards.length);
  const pickedId = await page.evaluate(async () => {
    const S = window.__sandbox;
    await S.tabletop.drawCard();
    const card = S.controller.slotCards.find(Boolean);
    if (!card) return null;
    await S.tabletop.pickCard(card.id);
    return card.id;
  });
  if (pickedId == null) errs7.push('Q: no card to select');
  else {
    await page.keyboard.press('q');
    await parkMouse();
    if (!(await settle())) errs7.push('Q: animations did not finish');
    const discardAfter = await page.evaluate(() => window.__sandbox.controller.discard.cards.length);
    if (discardAfter !== discardBefore + 1) errs7.push(`Q: discard pile ${discardBefore} -> ${discardAfter}, expected +1`);
  }
  // Q with nothing selected must be harmless.
  await page.evaluate(() => window.__sandbox.tabletop.reset());
  await settle();
  await page.keyboard.press('q');
  await settle();

  // 1, 2, 3, 5: one at a time, the die count must follow the key.
  for (const n of [1, 2, 3, 5]) {
    await page.keyboard.press(String(n));
    if (!(await settle())) errs7.push(`key ${n}: roll did not finish`);
    const d = await diceCount();
    if (d !== n) errs7.push(`key ${n}: ${d} dice on the table`);
  }
  // Rapid presses mid-roll: the last key wins and nothing is left orphaned.
  for (const k of ['5', '2', '1', '3']) await page.keyboard.press(k);
  if (!(await settle())) errs7.push('rapid keys: rolls did not finish');
  const dRapid = await diceCount();
  if (dRapid !== 3) errs7.push(`rapid keys: ${dRapid} dice, expected 3`);

  await page.evaluate(() => window.__sandbox.tabletop.reset());
  const r7 = await assertQuiet('after hotkeys', base);
  errs7.push(...r7.errs);
  endCheck('7 hotkeys', errs7.length === 0, errs7.join('; ') || 'Q discards the selected card; 1/2/3/5 roll that many dice, rapid presses settle');

  // ---- 8. Active weapon zone (Add weapon button, replace, clear, reset) ----
  currentCheck = '8 active weapon';
  const errs8 = [];
  await page.evaluate(() => window.__sandbox.tabletop.reset());
  await parkMouse();
  await settle();
  const weaponInfo = () => page.evaluate(() => {
    const c = window.__sandbox.controller;
    const w = c.weaponCard;
    const z = c.config.tabletop.zones.activeWeapon;
    return {
      id: c.weapon.get(),
      faceUp: w ? w.faceUp : null,
      atZone: w ? Math.hypot(w.home.position.x - z.x, w.home.position.z - z.z) < 0.01 : null,
      inSlots: w ? c.slotCards.includes(w) : null,
      discard: c.discard.cards.map((x) => x.id),
      events: window.__weaponEvents.length,
    };
  });
  const clickAddWeapon = () => page.evaluate(() => {
    const b = [...document.querySelectorAll('#inspect-controls button')].find((x) => x.textContent === 'Add weapon');
    if (!b || b.hidden) return false;
    b.click();
    return true;
  });
  const ids = await page.evaluate(async () => {
    const S = window.__sandbox;
    window.__weaponEvents = [];
    S.tabletop.on('activeWeapon:changed', (e) => window.__weaponEvents.push(e));
    await S.tabletop.dealCards({ count: 3 });
    return S.controller.slotCards.filter(Boolean).map((c) => c.id);
  });
  const [A, B, C] = ids;
  // 1. First weapon through the real button.
  await page.evaluate((id) => window.__sandbox.tabletop.pickCard(id), A);
  if (!(await clickAddWeapon())) errs8.push('button missing for an inspected card');
  if (!(await settle())) errs8.push('first weapon: animations did not finish');
  let w = await weaponInfo();
  if (w.id !== A || !w.faceUp || !w.atZone || w.inSlots) errs8.push(`first weapon wrong: ${JSON.stringify(w)}`);
  // 2. Replace: the old weapon goes to the discard pile.
  await page.evaluate((id) => window.__sandbox.tabletop.pickCard(id), B);
  if (!(await clickAddWeapon())) errs8.push('button missing for the second card');
  if (!(await settle())) errs8.push('replace: animations did not finish');
  w = await weaponInfo();
  if (w.id !== B || w.discard.join() !== String(A) || !w.atZone) errs8.push(`replace wrong: ${JSON.stringify(w)}`);
  // 3. The weapon itself can be inspected; its button is hidden. Return puts it back.
  await page.evaluate((id) => window.__sandbox.tabletop.pickCard(id), B);
  if (await clickAddWeapon()) errs8.push('Add weapon should be hidden for the current weapon');
  await page.evaluate(() => window.__sandbox.tabletop.releaseCard());
  if (!(await settle())) errs8.push('release: animations did not finish');
  w = await weaponInfo();
  if (w.id !== B || !w.atZone) errs8.push(`weapon moved after inspect/return: ${JSON.stringify(w)}`);
  // 4. Clicking while the pick-up animation is still running.
  await page.evaluate((id) => { window.__sandbox.tabletop.pickCard(id); }, C);
  await clickAddWeapon();
  if (!(await settle())) errs8.push('mid-pickup: animations did not finish');
  w = await weaponInfo();
  if (w.id !== C || w.discard.length !== 2 || !w.atZone) errs8.push(`mid-pickup wrong: ${JSON.stringify(w)}`);
  // 5. API clear -> discard pile.
  await page.evaluate(() => window.__sandbox.tabletop.activeWeapon.clear());
  await settle();
  w = await weaponInfo();
  if (w.id !== null || w.discard.length !== 3) errs8.push(`clear wrong: ${JSON.stringify(w)}`);
  // 6. Set through the API, then reset: the zone is empty and every card is back in the deck.
  await page.evaluate((id) => window.__sandbox.tabletop.activeWeapon.set(id), A);
  await settle();
  w = await weaponInfo();
  if (w.id !== A || w.discard.includes(A)) errs8.push(`API set from the discard pile wrong: ${JSON.stringify(w)}`);
  if (w.events < 5) errs8.push(`expected at least 5 change events, got ${w.events}`);
  await page.evaluate(() => window.__sandbox.tabletop.reset());
  const r8 = await assertQuiet('after weapon', base);
  errs8.push(...r8.errs);
  if ((await weaponInfo()).id !== null) errs8.push('reset left a weapon');
  endCheck('8 active weapon', errs8.length === 0, errs8.join('; ') || 'Add weapon, replace-and-discard, inspect, clear, reset');

  // ---- 9. SlayedMonsters pile (Slay button, stacking, limit of 9, top-card only, reset) ----
  currentCheck = '9 slayed monsters';
  const errs9 = [];
  await page.evaluate(() => window.__sandbox.tabletop.reset());
  await parkMouse();
  await settle();
  const pileInfo = () => page.evaluate(() => {
    const c = window.__sandbox.controller;
    const zone = c.config.tabletop.zones.slayedMonsters;
    const cards = c.slayedCards;
    return {
      ids: c.slayed.get(),
      xs: cards.map((x) => x.home.position.x),
      ys: cards.map((x) => x.home.position.y),
      faceUp: cards.every((x) => x.faceUp),
      interactable: cards.map((x) => x.interactable),
      inZone: cards.every((x) => x.home.position.x >= zone.x - zone.width / 2 && x.home.position.x <= zone.x + zone.width / 2),
      discard: c.discard.cards.length,
      events: window.__slayEvents.length,
    };
  });
  const clickButton = (label) => page.evaluate((text) => {
    const b = [...document.querySelectorAll('#inspect-controls button')].find((x) => x.textContent === text);
    if (!b || b.hidden) return false;
    b.click();
    return true;
  }, label);
  await page.evaluate(() => {
    window.__slayEvents = [];
    window.__sandbox.tabletop.on('slayedMonsters:changed', (e) => window.__slayEvents.push(e));
  });
  const dealt = await page.evaluate(async () => {
    const S = window.__sandbox;
    await S.tabletop.dealCards({ count: 4 });
    return S.controller.slotCards.filter(Boolean).map((c) => c.id);
  });
  // Slay three cards: the dealt through the real button, the rest through the button too.
  for (const id of dealt.slice(0, 3)) {
    await page.evaluate((cid) => window.__sandbox.tabletop.pickCard(cid), id);
    if (!(await clickButton('Slay'))) errs9.push('Slay button missing for an inspected card');
    if (!(await settle())) errs9.push('slay: animations did not finish');
  }
  let pile = await pileInfo();
  if (pile.ids.join() !== dealt.slice(0, 3).join()) errs9.push(`order wrong: ${pile.ids}`);
  if (!pile.faceUp || !pile.inZone) errs9.push('cards must be face up and inside the zone');
  if (!(pile.xs[0] < pile.xs[1] && pile.xs[1] < pile.xs[2])) errs9.push(`each card must be shifted right: ${pile.xs}`);
  if (!(pile.ys[0] < pile.ys[1] && pile.ys[1] < pile.ys[2])) errs9.push('each card must be on top of the previous one');
  if (pile.interactable.join() !== 'true,true,true') errs9.push(`every slayed card must be interactable (8.1d): ${pile.interactable}`);
  // A slayed card cannot be slayed again (button hidden for the top card of the pile).
  await page.evaluate((id) => window.__sandbox.tabletop.pickCard(id), dealt[2]);
  if (await clickButton('Slay')) errs9.push('Slay must be hidden for a card already in the pile');
  await page.evaluate(() => window.__sandbox.tabletop.releaseCard());
  await settle();
  // Fill to 9 through the API (dealing more cards from the deck), then the 10th must be refused.
  const more = await page.evaluate(async () => {
    const S = window.__sandbox;
    const ids = [];
    for (let i = 0; i < 7; i++) {
      await S.tabletop.drawCard();
      const target = S.controller.slotCards.filter(Boolean).find((c) => c.interactable && !S.controller.slayed.has(c.id));
      if (!target) break;
      const ok = await S.tabletop.slayedMonsters.add(target.id);
      ids.push(ok ? target.id : null);
    }
    return { count: S.tabletop.slayedMonsters.count, ids };
  });
  if (more.count !== 9) errs9.push(`pile has ${more.count} cards, expected 9`);
  const refused = await page.evaluate(async () => {
    const S = window.__sandbox;
    const spare = S.controller.deck.cards.at(-1);
    return { result: await S.tabletop.slayedMonsters.add(spare.id), count: S.tabletop.slayedMonsters.count };
  });
  if (refused.result !== false || refused.count !== 9) errs9.push(`10th card not refused: ${JSON.stringify(refused)}`);
  pile = await pileInfo();
  if (!pile.inZone) errs9.push('9 cards must stay inside the zone');
  // Q discards the top card (pile shrinks, new top becomes interactable).
  await page.evaluate((id) => window.__sandbox.tabletop.pickCard(id), pile.ids.at(-1));
  await page.keyboard.press('q');
  await parkMouse();
  if (!(await settle())) errs9.push('Q on top card: animations did not finish');
  const after = await pileInfo();
  if (after.ids.length !== 8 || after.discard !== pile.discard + 1 || !after.interactable.at(-1)) errs9.push(`Q on the top card wrong: ${JSON.stringify(after)}`);
  if (after.events < 10) errs9.push(`expected at least 10 change events, got ${after.events}`);
  await page.evaluate(() => window.__sandbox.tabletop.reset());
  const r9 = await assertQuiet('after slayed', base);
  errs9.push(...r9.errs);
  if ((await pileInfo()).ids.length !== 0) errs9.push('reset left cards in the pile');
  endCheck('9 slayed monsters', errs9.length === 0, errs9.join('; ') || 'Slay button, stacking, limit of 9, top card only, Q, reset');
} catch (err) {
  record(`${currentCheck} (script error)`, false, err.message);
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
