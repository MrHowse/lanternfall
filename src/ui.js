// Browser UI: input, panels, modals, saving, sound. Talks to the Game through
// its public commands and redraws after every one.
import { Game, MAX_DEPTH, INV_MAX, SAVE_VERSION, xpNeed, ATTRS, ATTR_NAMES, ATTR_BASE, ATTR_MAX, attrCost, buildCost, attrPool, recommendedAttr, validateBuild, attrEffects, applyAncestry, NAMES } from './game.js';
import { TOWN_NAME, STASH_MAX } from './data/shops.js';
import { Renderer } from './render.js';
import { TILE, T, walkable } from './tiles.js';
import { idx, inside, tileAt } from './mapgen.js';
import { diceRange } from './rng.js';
import { installLanternUi } from './ui-lantern.js';
import { AMMO_NAMES } from './archery.js';

// Keys for commands (directions are handled separately).
const KEYMAP = { '.': 'wait', ' ': 'wait', Numpad5: 'wait', '5': 'wait', x: 'explore', o: 'explore', r: 'rest', z: 'zap', '>': 'stairs', '<': 'upstairs', g: 'pickup', ',': 'pickup', i: 'inv', t: 'throw', v: 'fire', f: 'lantern', c: 'char', '?': 'help', m: 'sound', '+': 'zoomin', '=': 'zoomin', '-': 'zoomout', Escape: 'menu' };
Object.assign(KEYMAP, { '[': 'dialdown', ']': 'dialup', d: 'setdown' }); // w1-lantern
Object.assign(KEYMAP, { ';': 'chronicle' }); // w1-chronicle
Object.assign(KEYMAP, { q: 'knock' }); // w2-umbral
import { installDistrictsUi } from './ui-districts.js';
import { installChronicleUi } from './ui-chronicle.js';
import { installUmbralUi } from './ui-umbral.js';
import { installLoreUi, mergeLog } from './ui-lore.js';
import { installWaterglassUi } from './ui-waterglass.js';
import { installLampsUi } from './ui-lamps.js';
import { installLandmarksUi } from './ui-landmarks.js';
import { Audio as Sfx, installSoundUi } from './audio.js';

const SAVE_KEY = 'lanternfall.save.v1';
const META_KEY = 'lanternfall.meta.v1';
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  // Returns false when the write failed (storage full, or unavailable).
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  raw(k) { try { return localStorage.getItem(k); } catch { return null; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
// Can this page keep a save at all? (Not in some sandboxed frames.)
const storageWorks = (() => { try { const k = 'lanternfall.probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch { return false; } })();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
// "a deep ogre", "an ogre", but "the Hollow Warden", "Grubnak", "poison".
const randomName = () => NAMES[Math.floor(Math.random() * NAMES.length)];
const signed = (n) => (n > 0 ? '+' + n : n < 0 ? '\u2212' + -n : '\u00b10');
const pctOf = (f) => Math.round(f * 100);
// What each attribute is for, in a few words.
const ATTR_HINT = { might: 'melee damage, throws', agility: 'accuracy, dodge', wits: 'oil, traps, wands, experience', grit: 'health, healing, poison' };
const withArticle = (n) => (/^(the|an?) /i.test(n) || /^[A-Z]/.test(n) ? n : (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n);

const DIRS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  Home: [-1, -1], PageUp: [1, -1], End: [-1, 1], PageDown: [1, 1],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0], y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
  Numpad8: [0, -1], Numpad2: [0, 1], Numpad4: [-1, 0], Numpad6: [1, 0], Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
};

export class UI {
  // Side-panel extras: { id, order, html(game) }, shown in order under the vitals (src/ui-lantern.js).
  static sideBlocks = [];
  constructor(reg) {
    this.reg = reg;
    this.sideBlocks = UI.sideBlocks;
    this.meta = store.get(META_KEY, { sound: true, zoom: 26 }); // settings only; lifetime data is in the Chronicle
    this.sfx = new Sfx(this.meta.sound !== false, this.meta);
    this.r = new Renderer($('map'));
    this.r.zoom = this.meta.zoom || 26;
    this.game = null;
    this.auto = null;
    this.targeting = null;
    this.modalKey = null;
    this.actions = 0;
    this.bind();
    this.soundLabel();
    this.installLegendUi();
    this.installSound();
    const loop = () => { this.r.frame(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  boot(save) {
    const s = save || store.get(SAVE_KEY, null);
    // A save that isn't even JSON can never load: clear it out.
    if (!save && !s && store.raw(SAVE_KEY)) { store.del(SAVE_KEY); this.loadFailed = true; }
    if (s && !s.over) {
      try {
        const g = new Game(this.reg, s);
        g.endRest(); // a save made mid-rest has the lantern shuttered for the rest
        this.setGame(g); g.msg('Welcome back. Your descent continues.', 'story'); this.after(); return;
      }
      catch (e) {
        // A save from an older version can't be continued.
        console.warn('Could not load save', e); store.del(SAVE_KEY);
        // Don't leave a half-loaded game behind for 'Continue' to pick up.
        this.game = null; this.r.setGame(null); this.targeting = null;
        this.oldSave = (s.v ?? 1) !== SAVE_VERSION;
        this.loadFailed = !this.oldSave;
      }
    }
    this.showTitle();
  }

  setGame(g) {
    this.game = g;
    this.r.setGame(g);
    this.r.target = null; this.r.hoverPath = null;
    this.targeting = null;
    this.srLast = null; this.logStick = true;
    this.after();
  }

  // Lifetime totals that unlock callings and ancestries.
  totals() { return this.chronicle().totals; } // src/ui-chronicle.js
  unlocked(def) { return !def.unlock || (this.totals()[def.unlock.stat] || 0) >= def.unlock.n; }
  kitUnlocked(k) { return this.unlocked(k); }
  chosenKit() { return this.lastBuild().calling; }

  // The character made last time (kept in meta), checked against what is unlocked now.
  lastBuild() {
    const reg = this.reg, b = this.meta.build || {};
    const anc = reg.ancestries.find((a) => a.id === b.ancestry && this.unlocked(a)) || reg.ancestries.find((a) => this.unlocked(a));
    const cal = reg.callings.find((c) => c.id === (b.calling || this.meta.kit) && this.unlocked(c)) || reg.callings.find((c) => this.unlocked(c));
    const v = b.attr && validateBuild(reg, { ancestry: anc?.id, calling: cal?.id, attr: b.attr });
    const attr = v && !v.errors.length ? v.base : recommendedAttr(reg, cal?.id, anc?.id);
    return { ancestry: anc?.id, calling: cal?.id, attr: { ...attr }, name: b.name || randomName() };
  }
  buildLabel(b) {
    const a = this.reg.ancestry[b.ancestry], c = this.reg.calling[b.calling];
    return [a?.name, c?.name].filter(Boolean).join(' ');
  }

  newRun(seed, build = this.lastBuild()) {
    this.closeModal();
    this.meta.build = { ancestry: build.ancestry, calling: build.calling, attr: { ...build.attr }, name: build.name };
    this.meta.kit = build.calling;
    this.persist(META_KEY, this.meta);
    this.setGame(new Game(this.reg).newRun(seed, build, { chronicle: this.chronicle() }));
    this.save(true);
  }

  // ---------- input ----------
  bind() {
    addEventListener('keydown', (e) => this.onKey(e));
    const map = $('map');
    map.addEventListener('pointermove', (e) => this.onHover(e));
    map.addEventListener('pointerleave', () => { this.r.hover = null; this.r.hoverPath = null; $('tip').hidden = true; });
    map.addEventListener('click', (e) => this.onClick(e));
    map.addEventListener('contextmenu', (e) => e.preventDefault());
    map.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.zoomBy(e.deltaY < 0 ? 2 : -2); } }, { passive: false });
    new ResizeObserver(() => this.r.resize()).observe($('stage'));
    $('actions').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { this.sfx.ensure(); this.command(b.dataset.act); } });
    $('b-help').onclick = () => this.showHelp();
    $('b-menu').onclick = () => this.showTitle();
    $('b-sound').onclick = () => this.toggleSound();
    $('modal').addEventListener('click', (e) => { if (e.target.id === 'modal' && this.modalClosable) this.closeModal(); });
    $('side').addEventListener('click', (e) => {
      const b = e.target.closest('[data-item]');
      if (b) this.showInventory('use', Number(b.dataset.item));
      const m = e.target.closest('[data-mon]');
      if (m) this.clickMonster(Number(m.dataset.mon));
      if (e.target.closest('#v-attrs')) this.showCharacter();
    });
    $('side').addEventListener('pointerover', (e) => { const m = e.target.closest('[data-mon]'); this.r.highlight = m ? Number(m.dataset.mon) : null; });
    $('side').addEventListener('pointerleave', () => { this.r.highlight = null; });
    const persist = () => this.save(true);
    addEventListener('pagehide', persist);
    document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
  }

  onKey(e) {
    if (e.target.tagName === 'INPUT') { if ((e.key === 'Enter' || e.key === 'Escape') && this.modalKey) this.modalKey(e); return; }
    this.sfx.ensure();
    if (this.modalKey) {
      if (e.key === 'Tab') { this.trapTab(e); return; }
      // Enter or space on a focused button presses that button (and nothing else).
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('#sheet button')) return;
      this.modalKey(e);
      return;
    }
    // Any key stops automatic movement. A held-down key's repeats don't, so
    // holding x doesn't start and stop exploring over and over.
    if (this.auto) { e.preventDefault(); if (!e.repeat) this.stopAuto(); return; }
    const g = this.game; if (!g || g.s.over) return;
    if (this.targeting) { this.targetKey(e); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Numpad keys go by position (so they work with NumLock on or off); letters by character.
    const dir = DIRS[e.code?.startsWith('Numpad') ? e.code : e.key] || DIRS[e.key.toLowerCase?.()];
    const isVi = 'hjklyubnHJKLYUBN'.includes(e.key) && e.key.length === 1;
    if (dir && (e.key.startsWith('Arrow') || e.code?.startsWith('Numpad') || isVi || ['Home', 'End', 'PageUp', 'PageDown'].includes(e.key))) {
      e.preventDefault();
      if (e.shiftKey) this.run(dir);
      else this.do(() => g.move(dir[0], dir[1]));
      return;
    }
    if (e.repeat && !['.', ' ', '5', 'Clear', '+', '=', '-'].includes(e.key)) return;
    const k = e.key;
    const act = KEYMAP[e.code === 'Numpad5' ? 'Numpad5' : k];
    if (act) { e.preventDefault(); this.command(act); }
  }

  command(act) {
    const g = this.game; if (!g) return;
    if (this.auto) this.stopAuto();
    // Doing something else puts away a wand or throw you were aiming.
    if (this.targeting && !['help', 'sound', 'zoomin', 'zoomout', 'menu', 'char'].includes(act)) this.endTarget();
    if (g.s.over && !['help', 'sound', 'menu', 'char'].includes(act)) return;
    switch (act) {
      case 'wait': this.do(() => g.wait()); break;
      case 'explore': this.runAuto(() => g.exploreStep(), 'Exploring'); break;
      case 'rest': {
        const p = g.player;
        if (p.hp >= p.maxHp && !p.status.poison) { g.msg('You are already rested.', 'dim'); this.after(); break; }
        this.runAuto(() => g.restStep(), 'Resting', () => g.endRest(), ['poison', 'burning']);
        break;
      }
      case 'stairs': this.goStairs(); break;
      case 'upstairs': this.goUpstairs(); break;
      case 'pickup': this.do(() => g.pickup()); break;
      case 'inv': this.showInventory('use'); break;
      case 'throw': this.showInventory('throw'); break;
      case 'zap': this.showInventory('zap'); break;
      case 'fire': this.startFire(); break;
      case 'lantern': if (g.player.lantern) this.do(() => g.lanternKey()); else { g.toggleShutter(); this.after(); } break;
      case 'dialdown': g.dialDown(); this.after(); break;
      case 'dialup': g.dialUp(); this.after(); break;
      case 'setdown': this.do(() => g.lanternKey()); break;
      case 'char': this.showCharacter(); break;
      case 'chronicle': this.showChronicle(); break;
      case 'knock': this.do(() => g.knock()); break; // w2-umbral
      case 'help': this.showHelp(); break;
      case 'sound': this.toggleSound(); break;
      case 'zoomin': this.zoomBy(2); break;
      case 'zoomout': this.zoomBy(-2); break;
      case 'menu': if (this.targeting) this.endTarget(); else this.showTitle(); break;
    }
  }

  zoomBy(d) {
    this.r.zoom = Math.max(14, Math.min(44, this.r.zoom + d));
    this.meta.zoom = this.r.zoom; this.persist(META_KEY, this.meta);
  }

  soundLabel() {
    const b = $('b-sound');
    b.textContent = this.sfx.on ? 'Sound on' : 'Sound off';
    b.setAttribute('aria-pressed', String(this.sfx.on));
  }

  toggleSound() {
    this.sfx.on = !this.sfx.on;
    this.meta.sound = this.sfx.on; this.persist(META_KEY, this.meta);
    this.soundLabel();
    if (this.sfx.on) this.sfx.play('pickup');
  }

  do(fn) { fn(); this.after(); }

  goStairs() {
    const g = this.game, p = g.player, lv = g.level;
    if (g.umbralStairHere?.()) { g.takeUmbralStair(); this.after(); return; } // w2-umbral: the lightless stair
    if (tileAt(lv, p.x, p.y) === T.STAIRS) { g.descend(); this.after(); return; }
    if (!lv.stairs || !lv.seen[idx(lv, lv.stairs.x, lv.stairs.y)]) {
      g.msg(lv.stairs ? 'You haven’t found the stairs down yet.' : 'There is no way further down. The Dawnstone is here somewhere.', 'dim');
      this.after(); return;
    }
    const { x, y } = lv.stairs;
    this.runAuto(() => { const r = g.travelStep(x, y); if (r === 'arrived') { g.descend(); return 'done'; } return r; }, 'Heading for the stairs');
  }

  // '<': climb, or walk to the stairs up (every depth has them where you arrived).
  goUpstairs() {
    const g = this.game, p = g.player, lv = g.level;
    if (tileAt(lv, p.x, p.y) === T.UPSTAIRS) { g.ascend(); this.after(); return; }
    if (g.s.depth === 0) { g.msg(`This is as high as anyone goes. Above ${TOWN_NAME} there is only rock.`, 'dim'); this.after(); return; }
    const up = lv.start;
    if (!up || tileAt(lv, up.x, up.y) !== T.UPSTAIRS) { g.msg('There is no way up from here.', 'dim'); this.after(); return; }
    this.runAuto(() => { const r = g.travelStep(up.x, up.y); if (r === 'arrived') { g.ascend(); return 'done'; } return r; }, 'Heading for the stairs up');
  }

  run(dir) {
    const g = this.game;
    const open = () => { const p = g.player; let n = 0; for (const [dx, dy] of Object.values(DIRS).slice(0, 8)) if (g.walkableAt(p.x + dx, p.y + dy)) n++; return n; };
    let first = true, shape = open(), steps = 0;
    this.runAuto(() => {
      const p = g.player, nx = p.x + dir[0], ny = p.y + dir[1];
      // Stop for an awake monster you can actually see (not ones a potion of clarity lets you sense).
      if (!first && g.threats().some((m) => g.vis[idx(g.level, m.x, m.y)])) return 'stop';
      if (!g.walkableAt(nx, ny) || g.monsterAt(nx, ny) || tileAt(g.level, nx, ny) === T.DOOR) return first ? (g.move(dir[0], dir[1]), 'stop') : 'stop';
      g.move(dir[0], dir[1]);
      if (++steps > 60) return 'stop';
      const now = open();
      if (!first && now !== shape) return 'stop';
      if (g.itemsAt(p.x, p.y).length || [T.STAIRS, T.UPSTAIRS, T.SHOP].includes(tileAt(g.level, p.x, p.y))) return 'stop';
      first = false; shape = now;
      return null;
    }, null);
  }

  // Repeats a step function until it returns a value, or something happens.
  // `ignore` lists interrupts that don't stop it: poison ticking away doesn't
  // stop you exploring, and neither poison nor flames stop a rest.
  runAuto(step, label, onEnd, ignore = ['poison']) {
    const g = this.game;
    this.auto = { label, onEnd };
    if (label) this.banner(`${label}... press any key to stop`);
    const tick = () => {
      if (!this.auto) return;
      g.interrupt = null;
      const r = step();
      this.after();
      if (r !== null || (g.interrupt && !ignore.includes(g.interrupt)) || g.s.over || g.s.pendingPerks) {
        if (typeof r === 'string' && !['arrived', 'rested', 'over', 'blocked', 'done', 'stop'].includes(r)) { g.msg(r, g.blocker && r === g.lastBlock ? 'warn' : 'info'); }
        if (r === 'rested') g.msg('You feel rested.', 'good');
        this.stopAuto();
        return;
      }
      this.auto.timer = setTimeout(tick, this.r.reduced ? 10 : 45);
    };
    tick();
  }

  stopAuto() {
    if (!this.auto) return;
    clearTimeout(this.auto.timer);
    const end = this.auto.onEnd;
    this.auto = null;
    if (end) end();
    this.banner(null);
    this.after();
  }

  banner(text) { const b = $('banner'); b.hidden = !text; if (text) b.textContent = text; }

  // ---------- mouse ----------
  cellFromEvent(e) {
    const rect = $('map').getBoundingClientRect();
    return this.r.cellAt(e.clientX - rect.left, e.clientY - rect.top);
  }

  onHover(e) {
    const g = this.game; if (!g || !g.level) return;
    this.pointer = { clientX: e.clientX, clientY: e.clientY, px: g.player.x, py: g.player.y };
    const c = this.cellFromEvent(e); if (!c) return;
    const same = this.r.hover && this.r.hover.x === c.x && this.r.hover.y === c.y;
    this.r.hover = c;
    if (this.targeting) { this.setTarget(c.x, c.y); }
    else if (!same) {
      const lv = g.level;
      const ok = inside(lv, c.x, c.y) && lv.seen[idx(lv, c.x, c.y)] && g.walkableAt(c.x, c.y) && !(c.x === g.player.x && c.y === g.player.y);
      const path = ok ? g.pathTo((x, y) => x === c.x && y === c.y) : null;
      this.r.hoverPath = path && path.length > 1 && path.length < 80 ? path.slice(0, -1) : null;
    }
    this.tooltip(c, e);
  }

  onClick(e) {
    const g = this.game; if (!g || g.s.over || this.modalKey) return;
    this.sfx.ensure();
    if (this.auto) { this.stopAuto(); return; }
    const c = this.cellFromEvent(e); if (!c) return;
    if (this.targeting) { this.setTarget(c.x, c.y); this.fire(); return; }
    const p = g.player, lv = g.level;
    if (c.x === p.x && c.y === p.y) {
      if (g.itemsAt(p.x, p.y).length) this.do(() => g.pickup());
      else if (tileAt(lv, p.x, p.y) === T.STAIRS) this.command('stairs');
      else if (tileAt(lv, p.x, p.y) === T.UPSTAIRS) this.command('upstairs');
      else if (tileAt(lv, p.x, p.y) === T.SHOP) { g.interact(); this.after(); }
      else if (tileAt(lv, p.x, p.y) === T.ALTAR) this.do(() => g.pickup());
      else this.do(() => g.wait());
      return;
    }
    const m = g.monsterAt(c.x, c.y);
    if (m && g.canSee(m)) { this.clickMonster(m.id); return; }
    if (cheb(c.x, c.y, p.x, p.y) === 1) { this.do(() => g.move(c.x - p.x, c.y - p.y)); return; }
    if (!inside(lv, c.x, c.y) || !lv.seen[idx(lv, c.x, c.y)]) return;
    this.runAuto(() => g.travelStep(c.x, c.y), 'Travelling');
  }

  // After an action: keep the tooltip up to date (a monster's health, say). Once
  // you have moved, the map has scrolled under the pointer, so hide it until the
  // pointer moves again.
  refreshHover() {
    const g = this.game, c = this.r.hover, at = this.pointer;
    if (!c || !at || $('tip').hidden || this.modalKey) return;
    if (at.px !== g.player.x || at.py !== g.player.y) {
      $('tip').hidden = true; this.r.hover = null; this.r.hoverPath = null;
      return;
    }
    this.tooltip(c, at);
  }

  clickMonster(id) {
    const g = this.game, p = g.player;
    const m = g.s.monsters.find((q) => q.id === id); if (!m) return;
    if (this.targeting) { this.setTarget(m.x, m.y); return; }
    if (cheb(m.x, m.y, p.x, p.y) === 1) { this.do(() => g.move(m.x - p.x, m.y - p.y)); return; }
    this.runAuto(() => {
      if (m.hp <= 0) return 'done';
      if (cheb(m.x, m.y, p.x, p.y) === 1) { g.move(m.x - p.x, m.y - p.y); return 'done'; }
      const path = g.pathTo((x, y) => cheb(x, y, m.x, m.y) === 1);
      if (!path) return 'You can’t reach it.';
      g.stepAlong(path);
      return null;
    }, null);
  }

  tooltip(c, e) {
    const g = this.game, lv = g.level, tip = $('tip');
    if (!inside(lv, c.x, c.y) || !lv.seen[idx(lv, c.x, c.y)]) { tip.hidden = true; return; }
    const i = idx(lv, c.x, c.y), vis = g.vis[i];
    let html = '';
    const m = g.monsterAt(c.x, c.y);
    if (c.x === g.player.x && c.y === g.player.y) {
      const st = g.stats();
      html = `<h4><span class="g" style="color:#fff1d6">@</span> You</h4><p>${g.player.hp} of ${g.player.maxHp} health. Your lantern lights ${st.light > 2 ? st.light + ' tiles' : 'almost nothing'}.</p>`;
    } else if (m && g.canSee(m) && !m.disguised) {
      const d = g.describeMonster(m);
      html = `<h4><span class="g" style="color:${d.colour}">${esc(d.glyph)}</span> ${esc(d.name)}</h4>
        <p class="k">${esc(d.stateLong || d.state)} · ${d.hp}/${d.maxHp} health · hits ${d.dmg} · armour ${d.armour}</p>
        ${d.traits.length ? `<p class="k">${esc(d.traits.join(', '))}</p>` : ''}
        ${d.habits ? `<p class="k">${d.photicIcon ? `<span title="${esc(d.photicLabel)}" style="color:${d.photicColour};font:800 15px var(--glyph);margin-right:5px">${esc(d.photicIcon)}</span>` : ''}${esc(d.habits)}</p>` : ''}
        <p>${esc(d.desc)}</p><p class="k">Your chance to hit: ${d.hit}%</p>`;
    }
    const items = g.itemsAt(c.x, c.y).filter((it) => vis || it.seen);
    if (m && m.disguised && g.canSee(m)) items.unshift(null);
    if (!html && items.length) {
      html = items.map((it) => {
        if (!it) { const d = g.mdef(m).mimic; return `<h4><span class="g" style="color:${d.colour}">${esc(d.glyph)}</span> ${esc(d.name)}</h4>`; }
        const d = g.idef(it);
        return `<h4><span class="g" style="color:${g.itemColour(it)}">${esc(d.glyph)}</span> ${esc(g.itemName(it))}</h4><p>${esc(g.isKnown(it) ? d.desc : 'You don’t know what this does yet.')}</p>`;
      }).join('');
    }
    const shop = !html && lv.tiles[i] === T.SHOP && g.shopDef((lv.shops || []).find((q) => q.x === c.x && q.y === c.y)?.id);
    if (shop) {
      html = `<h4><span class="g" style="color:${shop.colour}">${esc(shop.glyph)}</span> ${esc(shop.name)}</h4>
        ${shop.keeper ? `<p class="k">Kept by ${esc(shop.keeper)}</p>` : ''}<p>${esc(shop.stash ? 'Your room, and the chest where you can leave things between trips. Step in to open it.' : shop.board ? 'The bounty board. Step into the doorway to read the contracts posted this trip.' : 'Step into the doorway to trade.')}</p>`;
    } else if (!html) {
      const t = g.tileLook?.(c.x, c.y) || TILE[lv.tiles[i]]; // w2-umbral: unfound umbral ground looks like what is under it
      const lit = lv.lit[i] && lv.tiles[i] !== T.WALL ? (lv.warm ? '<p class="k">Lit by the town’s lamps.</p>' : '<p class="k">Lit by glowing moss.</p>') : '';
      html = `<h4>${esc(t.name[0].toUpperCase() + t.name.slice(1))}</h4><p>${esc(t.desc)}</p>${lit}${vis ? '' : '<p class="k">Remembered, not currently seen.</p>'}`;
    }
    html += this.tellTip?.(c) || ''; // a telegraphed blow here (src/ui-lore.js)
    tip.innerHTML = html;
    tip.hidden = false;
    // Beside the pointer, flipped to the other side near the stage's right or bottom edge.
    const st = $('stage').getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    let x = e.clientX - st.left + 16, y = e.clientY - st.top + 16;
    if (x + w > st.width - 4) x = e.clientX - st.left - w - 12;
    if (y + h > st.height - 4) y = e.clientY - st.top - h - 10;
    tip.style.left = Math.max(4, Math.min(x, st.width - w - 4)) + 'px';
    tip.style.top = Math.max(4, Math.min(y, st.height - h - 4)) + 'px';
  }

  // ---------- throwing and zapping: one targeting mode ----------
  startThrow(itemId) { this.startTarget(itemId, 'throw'); }
  // Shoot the wielded launcher (v): aims with the ammunition it will use.
  startFire() {
    const g = this.game;
    const w = g.launcher();
    if (!w) { g.msg('You need to wield a sling, bow or crossbow to shoot (v). Arrows and stones are no use by hand.', 'dim'); this.after(); return; }
    const ammo = g.ammoFor(w)[0];
    if (!ammo) { g.msg(g.nothingToShoot(w), 'dim'); this.after(); return; }
    this.startTarget(ammo.id, 'fire');
  }
  startZap(itemId) { this.startTarget(itemId, 'zap'); }

  startTarget(itemId, mode) {
    const g = this.game, p = g.player;
    const it = p.inv.find((x) => x.id === itemId); if (!it) return;
    const d = g.idef(it), kind = d.kind;
    if (mode === 'zap' && g.isKnown(it) && !(it.charges > 0)) { g.msg(`Your ${g.itemName(it, false)} is out of charges.`, 'dim'); this.after(); return; }
    const reach = mode === 'zap' ? d.range ?? 8 : mode === 'fire' ? g.shotRange() : g.throwRange();
    const list = g.visibleMonsters().filter((m) => cheb(m.x, m.y, p.x, p.y) <= reach && !m.disguised && !g.mdef(m).townsfolk)
      .sort((a, b) => (a.asleep - b.asleep) || cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y));
    const shape = mode === 'zap' ? g.zapShape(it) : null;
    this.targeting = { mode, itemId, shape, list, i: 0, radius: mode === 'throw' && (kind === 'potion' || kind === 'oil') ? 1 : 0 };
    const verb = mode === 'zap' ? 'Zap' : mode === 'fire' ? 'Shoot' : 'Throw';
    this.targeting.label = `${verb} ${mode === 'fire' ? `your ${g.itemName(it)}` : g.itemName({ ...it, qty: 1 })}: aim with mouse or arrows, Tab cycles targets, Enter ${verb.toLowerCase()}s, Esc cancels`;
    const first = list[0];
    this.setTarget(first ? first.x : p.x + 1, first ? first.y : p.y);
  }

  setTarget(x, y) {
    const g = this.game, t = this.targeting; if (!t) return;
    const lv = g.level, p = g.player;
    x = Math.max(0, Math.min(lv.w - 1, x)); y = Math.max(0, Math.min(lv.h - 1, y));
    t.x = x; t.y = y;
    const m = g.monsterAt(x, y);
    // (A mimic still pretending to be an item doesn't get a target box.)
    const id = m && g.canSee(m) && !m.disguised ? m.id : null;
    // Warn when a blast or splash would reach you.
    const hurtsYou = (end, r) => !!(r && end && cheb(end[0], end[1], p.x, p.y) <= r && g.blastReaches(end[0], end[1], p.x, p.y));
    if (t.mode === 'zap') {
      const it = p.inv.find((q) => q.id === t.itemId), d = it && g.idef(it);
      const z = g.zapPath(x, y, t.shape, d?.range ?? 8, d?.radius ?? 1);
      const danger = hurtsYou(z.end, z.radius);
      this.r.target = { path: z.path, radius: z.radius, id, danger };
      this.banner(danger ? 'Careful: the blast will reach you! Enter to zap anyway, Esc cancels' : t.label);
    } else if (t.mode === 'fire') {
      this.r.target = { path: g.shotPath(x, y), radius: 0, id, danger: false };
      this.banner(t.label);
    } else {
      const path = g.throwPath(x, y);
      const danger = hurtsYou(path[path.length - 1], t.radius);
      this.r.target = { path, radius: t.radius, id, danger };
      this.banner(danger ? 'Careful: the splash will reach you! Enter to throw anyway, Esc cancels' : t.label);
    }
  }

  targetKey(e) {
    const t = this.targeting;
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (e.key === 'Escape') { this.endTarget(); return; }
    if (e.key === 'Enter' || e.key === ({ zap: 'z', fire: 'v' }[t.mode] || 't')) { this.fire(); return; }
    if (e.key === 'Tab' || e.key === ' ') {
      if (!t.list.length) return;
      t.i = (t.i + (e.shiftKey ? -1 : 1) + t.list.length) % t.list.length;
      const m = t.list[t.i]; this.setTarget(m.x, m.y); return;
    }
    const dir = DIRS[e.code?.startsWith('Numpad') ? e.code : e.key] || DIRS[e.key.toLowerCase?.()];
    // Shift moves the aim five tiles at a time.
    if (dir) { const k = e.shiftKey ? 5 : 1; this.setTarget(t.x + dir[0] * k, t.y + dir[1] * k); return; }
    // Any other command key: help, sound, zoom and the character sheet keep the
    // aim; anything else puts it away and does that instead (see command()).
    if (e.altKey || e.repeat && !['+', '=', '-'].includes(e.key)) return;
    const act = KEYMAP[e.key];
    if (act) this.command(act);
  }

  fire() {
    const g = this.game, t = this.targeting; if (!t) return;
    const ok = t.mode === 'zap' ? g.zapWand(t.itemId, t.x, t.y) : t.mode === 'fire' ? g.fireAt(t.x, t.y) : g.throwItem(t.itemId, t.x, t.y);
    if (ok) this.endTarget();
    this.after();
  }

  endTarget() { this.targeting = null; this.r.target = null; this.banner(null); }

  // ---------- after every action ----------
  after() {
    const g = this.game; if (!g) return;
    this.legendHook();
    if (g.fx.some((e) => e.t === 'level')) this.save(true);
    this.sfx.forward(g); // sounds for this action's effects (src/audio.js)
    this.r.consume(g.fx);
    this.renderSide();
    this.renderLog();
    this.refreshHover();
    if (++this.actions % 12 === 0) this.save();
    if (g.s.over && !this.overShown) {
      this.overShown = true;
      this.recordRun();
      store.del(SAVE_KEY);
      if (this.auto) this.stopAuto();
      // (Unless a new descent has been started in the meantime.) A win gets time for the dawn.
      setTimeout(() => { if (this.game === g) this.showGameOver(); }, g.s.won ? 2800 : 1300);
    } else if (!g.s.over) this.overShown = false;
    if (g.s.pendingPerks && !g.s.over && !this.modalKey && !this.auto) this.showPerks();
    else if (g.s.pendingChoice && !g.s.over && !this.modalKey && !this.auto) this.showChoice();
    else if (g.s.shop && !g.s.over && !this.modalKey && !this.auto) this.showShop();
  }

  save(force) {
    const g = this.game;
    if (!g || g.s.over) return;
    if (force || this.actions % 12 === 0) this.persist(SAVE_KEY, g.toJSON());
  }

  // Write to localStorage, and say so (once) when it fails, rather than letting
  // the game quietly resume from an older save next time.
  persist(key, value) {
    const ok = store.set(key, value);
    if (ok) { this.saveWarned = false; return true; }
    if (storageWorks && !this.saveWarned) {
      this.saveWarned = true;
      const text = 'Your save would not fit. Free some browser storage, or you will lose progress.';
      this.game?.msg(text, 'bad');
      this.banner(text);
      setTimeout(() => { if ($('banner').textContent === text && !this.targeting && !this.auto) this.banner(''); }, 6000);
    }
    return false;
  }

  recordRun() {
    const unlockable = [...this.reg.callings, ...this.reg.ancestries];
    const before = unlockable.filter((k) => this.unlocked(k));
    this.advanceChronicle(this.game); // src/ui-chronicle.js: folds the run into the Chronicle and stores it
    this.newlyUnlocked = unlockable.filter((k) => this.unlocked(k) && !before.includes(k));
  }

  // ---------- panels ----------
  renderSide() {
    const g = this.game, p = g.player, st = g.stats();
    const [lo, hi] = diceRange(st.dice);
    const pct = (a, b) => Math.max(0, Math.min(100, (a / b) * 100)).toFixed(1);
    const prevNeed = p.level > 1 ? xpNeed(p.level - 1) : 0, need = xpNeed(p.level);
    const place = g.s.depth === 0 ? TOWN_NAME : `${g.depthName()} · ${g.s.depth}`;
    $('where').textContent = `${p.name ? p.name + ' · ' : ''}${place} · turn ${g.s.turn} · ${p.gold || 0} gold`;
    const kin = this.buildLabel({ ancestry: g.s.ancestry, calling: g.s.kit });
    const at = p.attr || {};
    $('vitals').innerHTML = `
      <div class="who"><h3>${esc(p.name || 'You')}</h3><span>Level ${p.level} · ${g.s.depth === 0 ? TOWN_NAME : `${esc(g.depthName())} · ${g.s.depth}`} · <b class="gold">${p.gold || 0} gold</b></span></div>
      ${kin ? `<div class="kin">${esc(kin)}</div>` : ''}
      <div class="bar hp"><i style="width:${pct(p.hp, p.maxHp)}%"></i><b><span>Health</span><span>${Math.max(0, p.hp)} / ${p.maxHp}</span></b></div>
      <div class="bar xp"><i style="width:${pct(p.xp - prevNeed, need - prevNeed)}%"></i><b><span>Experience</span><span>${p.xp} / ${need}</span></b></div>
      <div class="nums">
        <div><b>${lo + st.dmgBonus}-${hi + st.dmgBonus}</b><small>damage</small></div>
        <div><b>${st.acc}</b><small>accuracy</small></div>
        <div><b>${st.dodge}</b><small>dodge</small></div>
        <div><b>${st.ac}</b><small>armour</small></div>
      </div>
      <button class="attrs-mini" id="v-attrs" title="Character sheet (c)" aria-label="Attributes: ${ATTRS.map((k) => `${ATTR_NAMES[k]} ${at[k] ?? 10}`).join(', ')}. Open the character sheet.">${ATTRS.map((k) => `<span><b>${at[k] ?? 10}</b><small>${ATTR_NAMES[k]}</small></span>`).join('')}</button>`;
    const chips = [];
    const S = p.status;
    const lab = { haste: ['Hasted', 'good'], mind: ['Sensing life', 'good'], confused: ['Confused', 'bad'], poison: ['Poisoned', 'bad'], burning: ['Burning', 'bad'], asleep: ['Asleep', 'bad'], slow: ['Slowed', 'bad'], invisible: ['Unseen', 'good'] };
    for (const k of Object.keys(S)) if (lab[k]) chips.push(`<span class="chip ${lab[k][1]}">${lab[k][0]} ${S[k]}</span>`);
    if (st.fury) chips.push('<span class="chip good">Last stand</span>');
    if (g.s.recall) chips.push(`<span class="chip magic">Recall in ${g.s.recall}</span>`);
    if (p.oil <= 0) chips.push('<span class="chip bad">No light</span>');
    else if (p.oil < 200) chips.push('<span class="chip bad">Oil low</span>');
    $('statuses').innerHTML = chips.join('');
    $('lantern-label').textContent = st.lantern === 'set' ? (g.player.lantern.x === g.player.x && g.player.lantern.y === g.player.y && g.player.lantern.depth === g.s.depth ? 'Pick up lantern' : 'Lantern set down') : st.lantern === 'none' ? 'No lantern' : st.dial > 0 ? 'Shutter lantern' : 'Open lantern';
    this.renderSideBlocks(); // the lantern gauge and other side-panel extras

    const vm = g.visibleMonsters().sort((a, b) => cheb(a.x, a.y, p.x, p.y) - cheb(b.x, b.y, p.x, p.y));
    $('sight').innerHTML = vm.length ? vm.slice(0, 8).map((m) => {
      const d = g.describeMonster(m), f = m.hp / m.maxHp;
      return `<button class="row" data-mon="${m.id}"><span class="g" style="color:${d.colour}">${esc(d.glyph)}</span>
        <span class="nm">${esc(d.name)}<div class="mhp"><i style="width:${(f * 100).toFixed(0)}%;background:${f > 0.5 ? '#7ddf6a' : f > 0.25 ? '#ffc24d' : '#ff5a4a'}"></i></div></span>
        <span class="r">${esc(d.state)}</span></button>`;
    }).join('') + (vm.length > 8 ? `<div class="empty">and ${vm.length - 8} more</div>` : '') : '<div class="empty">Nothing you can see.</div>';

    const gear = ['weapon', 'armour', 'charm'].map((slot) => {
      const it = g.equipped(slot);
      if (!it) return `<div class="row"><span class="g" style="color:#555">-</span><span class="nm" style="color:var(--dim)">no ${slot}</span><span></span></div>`;
      const d = g.idef(it);
      const info = d.kind === 'weapon' ? diceRange(d.dmg).join('-') : d.kind === 'armour' ? `armour ${d.ac + (it.ench || 0)}` : '';
      return `<button class="row" data-item="${it.id}"><span class="g" style="color:${g.itemColour(it)}">${esc(d.glyph)}</span><span class="nm">${esc(g.itemName(it))}</span><span class="r">${info}</span></button>`;
    });
    $('gear').innerHTML = gear.join('');
    const pack = p.inv.filter((it) => !g.isEquipped(it));
    $('pack-count').textContent = `${p.inv.length} / ${INV_MAX}`;
    $('pack').innerHTML = pack.length ? pack.map((it) => {
      const d = g.idef(it);
      return `<button class="row" data-item="${it.id}"><span class="g" style="color:${g.itemColour(it)}">${esc(d.glyph)}</span><span class="nm">${esc(g.itemName(it))}</span><span class="r">${LETTERS[p.inv.indexOf(it)]}</span></button>`;
    }).join('') : '<div class="empty">Empty.</div>';
    this.r.minimap($('mini'));
  }

  renderLog() {
    const g = this.game, el = $('log'), log = g.s.log;
    const lines = log.slice(-80);
    const t = g.s.turn;
    // Stay at the newest message, unless you have scrolled up to read older ones.
    const stick = this.logStick || el.scrollHeight - el.scrollTop - el.clientHeight < 30;
    el.innerHTML = mergeLog(lines).map((l) => `<p class="c-${l.cls || 'info'}${t - l.turn > 2 ? ' old' : ''}">${esc(l.text)}${l.n > 1 ? `<span class="n">×${l.n}</span>` : ''}</p>`).join('');
    if (stick) el.scrollTop = el.scrollHeight;
    this.logStick = false;
    // Screen readers hear only what is new since last time.
    const last = log[log.length - 1];
    if (last && (last !== this.srLast || last.n !== this.srN)) {
      const from = this.srLast ? log.indexOf(this.srLast) : -1;
      const fresh = from < 0 ? [last] : log.slice(this.srN === this.srLast.n ? from + 1 : from);
      $('sr-log').textContent = fresh.slice(-6).map((l) => l.text).join(' ');
      this.srLast = last; this.srN = last.n;
    }
  }

  // ---------- modals ----------
  openModal(html, onKey, closable = true) {
    const sheet = $('sheet');
    sheet.className = '';
    this.onModalClose = null;
    sheet.innerHTML = html;
    $('modal').hidden = false;
    sheet.scrollTop = 0; // #sheet is reused; don't inherit the last dialog's scroll
    // The page behind can't be clicked or tabbed to while a dialog is open.
    $('app').inert = true;
    this.modalKey = onKey;
    this.modalClosable = closable;
    $('tip').hidden = true;
    this.labelSheet();
    this.focusSheet();
  }
  // Name the dialog after its heading, for screen readers.
  labelSheet() {
    const sheet = $('sheet'), h = sheet.querySelector('h2');
    if (h) { h.id = 'sheet-title'; sheet.setAttribute('aria-labelledby', 'sheet-title'); } else sheet.removeAttribute('aria-labelledby');
  }
  focusSheet() {
    const first = $('sheet').querySelector('.main') || $('sheet').querySelector('button:not([disabled]), input');
    if (first && navigator.userActivation?.hasBeenActive !== false) first.focus({ preventScroll: true });
  }
  // Keep Tab inside the open dialog.
  trapTab(e) {
    const els = [...$('sheet').querySelectorAll('button:not([disabled]), input, [tabindex="0"]')];
    if (!els.length) { e.preventDefault(); return; }
    const i = els.indexOf(document.activeElement);
    if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === els.length - 1)) {
      e.preventDefault();
      els[e.shiftKey ? els.length - 1 : 0].focus();
    }
  }
  closeModal() {
    const onClose = this.onModalClose;
    this.onModalClose = null;
    if (onClose) onClose();
    $('sheet').classList.remove('wide');
    $('modal').hidden = true;
    $('app').inert = false;
    this.modalKey = null;
    if (this.game) this.after();
  }

  showTitle() {
    const save = store.get(SAVE_KEY, null);
    const hasSave = this.game && !this.game.s.over ? true : !!(save && !save.over && save.v === SAVE_VERSION);
    const runs = this.chronicle().records;
    const best = runs.reduce((b, r) => (r.score > (b?.score ?? -1) ? r : b), null);
    const wins = runs.filter((r) => r.won).length;
    const today = new Date();
    const daily = `daily-${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const art = `<span>##########</span>          <span>#########</span>
<span>#</span>········<span>#</span>##########<span>#</span>·······<span>#</span>
<span>#</span>··<b>@</b>·····<i>+</i>··········<i>'</i>···<u>g</u>···<span>#</span>
<span>#</span>······<b>¡</b>·<span>#</span>##########<span>#</span>···<i>&gt;</i>···<span>#</span>
<span>##########</span>          <span>#########</span>`;
    const live = !!(this.game && !this.game.s.over);
    const cont = () => {
      if (live) { this.closeModal(); return; }
      this.modalKey = null; $('modal').hidden = true; $('app').inert = false; this.boot();
    };
    // Starting over abandons the descent in progress: ask first (no confirm() in a sandboxed frame).
    const at = live ? this.game.s : save;
    const start = (seed, build) => (hasSave && at ? this.confirmAbandon(() => this.newRun(seed, build), at.depth, at.player?.level) : this.newRun(seed, build));
    const who = (r) => { const kin = this.buildLabel({ ancestry: r.ancestry, calling: r.calling || r.kit }); return `${esc(r.name || '-')}${kin ? `<small>${esc(kin)}</small>` : ''}`; };
    const rows = runs.slice(0, 6).map((r) => `<tr><td class="char">${who(r)}</td><td>${r.won ? 'Won' : 'Died'}${r.deathBy ? ' to ' + esc(r.deathBy) : ''}</td><td class="n"${r.deepestName ? ` title="${esc(r.deepestName)}"` : ''}>${r.deepest}</td><td class="n">${r.level ?? ''}</td><td class="n">${r.score ?? ''}</td><td>${esc(r.seed ?? '')}</td></tr>`).join('');
    const last = this.meta.build ? this.lastBuild() : null;
    const create = (seed, label) => this.showCreate({ seed, label, begin: (b) => start(seed, b) });
    this.openModal(`
      <h2>Lanternfall</h2>
      <div class="title-art">${art}</div>
      <p>The city above sank into the earth long ago, and took its light with it. Only ${TOWN_NAME}, at the top of the Undercroft, still keeps its lamps burning. Fifteen depths down, the Hollow Warden guards the Dawnstone. Your lantern has oil for now.</p>
      ${this.oldSave ? '<p class="unlock">Your last descent was saved by an older version of Lanternfall and can’t be continued. Start a new one: some of the city now exists only in the dark, the monsters have opinions about your light, Bellwater has flooded, and the old city lamps are waiting for oil.</p>' : ''}
      ${this.loadFailed ? '<p class="unlock">Your last descent could not be loaded. Something in the save was broken beyond mending. Start a new one.</p>' : ''}
      <div class="btns">
        ${hasSave ? '<button class="btn main" id="t-cont">Continue descent</button>' : ''}
        <button class="btn ${hasSave ? '' : 'main'}" id="t-new">New descent</button>
        ${last ? `<button class="btn" id="t-again" title="Start at once with the character you made last time">Again as ${esc(last.name)}</button>` : ''}
        <button class="btn" id="t-daily">Today’s descent</button>
        <button class="btn" id="t-help">How to play</button>
        <button class="btn" id="t-chron" title="The Shaft, the Wall of Names and the Line of the Flame (;)">The Chronicle</button>
      </div>
      ${last ? `<p class="lastchar">Last character: <b>${esc(last.name)}</b>, ${esc(this.buildLabel(last))} · ${ATTRS.map((k) => `${ATTR_NAMES[k]} ${applyAncestry(last.attr, this.reg.ancestry[last.ancestry])[k]}`).join(' · ')}</p>` : ''}
      <div class="field"><label for="t-seed">Seed</label><input id="t-seed" maxlength="40" placeholder="random" autocomplete="off"><button class="btn" id="t-seedgo">Start with this seed</button></div>
      ${runs.length ? `<h3 style="margin-top:18px;color:var(--dim)">Past descents</h3>
      <p class="k" style="color:var(--dim)">${runs.length} played · ${wins} won${best ? ` · best score ${best.score} (depth ${best.deepest})` : ''}</p>
      <div class="scroll"><table class="runs"><thead><tr><th>Character</th><th>Result</th><th>Depth</th><th>Level</th><th>Score</th><th>Seed</th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}
      ${this.reg.modNames.length ? `<p style="color:var(--dim);font-size:14px;margin-top:12px">Mods loaded: ${esc(this.reg.modNames.join(', '))}</p>` : ''}
      ${storageWorks ? '' : '<p style="color:var(--dim);font-size:14px;margin-top:12px">This page can’t save here, so your descent lasts until you close or reload it.</p>'}`,
    (e) => {
      if (e.target.id === 't-seed') {
        if (e.key === 'Enter') { const v = $('t-seed').value.trim() || undefined; create(v, v ? `Seed ${v}` : null); }
        if (e.key === 'Escape') { e.target.blur(); if (live) this.closeModal(); }
        return;
      }
      if (e.key === 'Escape' && live) this.closeModal();
      if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') (hasSave ? cont() : create());
      // n starts a new descent only when there is none to lose (n is also a movement key).
      if (e.key === 'n' && !hasSave) create();
    }, live);
    if ($('t-cont')) $('t-cont').onclick = cont;
    $('t-new').onclick = () => create();
    if ($('t-again')) $('t-again').onclick = () => start(undefined, last);
    $('t-daily').onclick = () => create(daily, 'Today’s descent');
    $('t-help').onclick = () => this.showHelp(() => this.showTitle());
    $('t-chron').onclick = () => this.showChronicle(() => this.showTitle());
    $('t-seedgo').onclick = () => { const v = $('t-seed').value.trim() || undefined; create(v, v ? `Seed ${v}` : null); };
  }

  confirmAbandon(go, depth, level) {
    const back = () => this.showTitle();
    this.openModal(`
      <h2>Abandon this descent?</h2>
      <p>Your current descent is ${Number(depth) ? `on depth ${Number(depth)}` : `in ${TOWN_NAME}`}${level ? ` at level ${Number(level)}` : ''}. Starting again throws it away for good.</p>
      <div class="btns">
        <button class="btn main" id="a-back"><kbd>Esc</kbd> Go back</button>
        <button class="btn" id="a-yes">Abandon it and start again</button>
      </div>`,
    (e) => { if (e.key === 'Escape') { e.preventDefault(); back(); } }, false);
    $('a-back').onclick = back;
    $('a-yes').onclick = go;
  }

  // ---------- making a character ----------
  // One sheet: name, ancestry, calling, attribute point-buy with a live preview.
  // opts: { seed, label, begin(build), back() }. Starts from the last character.
  showCreate(opts = {}) {
    const reg = this.reg;
    const d = this.lastBuild();
    if (!this.meta.build?.name) d.name = randomName();
    let touched = !!this.meta.build; // a spread the player chose themselves isn't replaced when the calling changes
    const back = opts.back || (() => this.showTitle());
    const begin = () => {
      const b = { ...d, attr: { ...d.attr }, name: d.name.trim() || randomName() };
      if (validateBuild(reg, b).errors.length) return;
      (opts.begin || ((x) => this.newRun(opts.seed, x)))(b);
    };
    const pool = () => attrPool(reg, d.ancestry);
    const left = () => pool() - buildCost(d.attr);
    const canUp = (k) => d.attr[k] < ATTR_MAX && attrCost(d.attr[k] + 1) - attrCost(d.attr[k]) <= left();
    const canDown = (k) => d.attr[k] > ATTR_BASE;
    const recommend = () => { d.attr = recommendedAttr(reg, d.calling, d.ancestry); touched = false; };
    const modsText = (a) => ATTRS.filter((k) => a.mods?.[k]).sort((x, y) => a.mods[y] - a.mods[x]).map((k) => `${signed(a.mods[k])}\u00a0${ATTR_NAMES[k]}`).join(' · ') || 'No attribute changes';
    const prog = (k) => (k.unlock ? `${Math.min(this.totals()[k.unlock.stat] || 0, k.unlock.n)} / ${k.unlock.n}` : '');
    const card = (k, kind, body) => {
      const open = this.unlocked(k), sel = d[kind] === k.id;
      return `<button class="kit card${sel ? ' sel' : ''}" id="${kind}-${esc(k.id)}" data-${kind}="${esc(k.id)}" aria-pressed="${sel}" ${open ? '' : 'disabled'}>
        <b>${esc(k.name)}</b>${open ? body : `<span>Locked. ${esc(k.unlock.text)}.</span><small>${prog(k)}</small>`}</button>`;
    };
    const preview = () => {
      const g = new Game(reg).newRun('preview', d, { preview: true }), st = g.stats(), A = attrEffects(g.player.attr);
      const [lo, hi] = diceRange(st.dice);
      const extra = [];
      if (A.oilSave) extra.push(`Your lantern burns ${Math.abs(pctOf(A.oilSave))}% ${A.oilSave > 0 ? 'less' : 'more'} oil`);
      if (A.xp !== 1) extra.push(`${Math.abs(pctOf(A.xp - 1))}% ${A.xp > 1 ? 'more' : 'less'} experience from kills`);
      if (A.trapSense > 0) extra.push(`Senses traps within ${1 + Math.trunc(A.trapSense / 2)} tiles, even in the dark`);
      if (A.trapSense < 0) extra.push('Spots traps only in your own lantern light');
      if (A.wandSave) extra.push(`${pctOf(A.wandSave)}% chance a zap spends no charge`);
      if (A.identify) extra.push(`${pctOf(A.identify)}% chance to recognise a potion or scroll`);
      if (A.throwRange || A.throwDmg) extra.push(`Throws: range ${g.throwRange()}${A.throwDmg ? `, ${signed(A.throwDmg)} damage` : ''}`);
      if (A.regen !== 1) extra.push(`Heals ${Math.abs(pctOf(A.regen - 1))}% ${A.regen > 1 ? 'faster' : 'slower'}`);
      if (A.poison !== 1) extra.push(`Poison wears off ${Math.abs(pctOf(A.poison - 1))}% ${A.poison < 1 ? 'sooner' : 'later'}`);
      if (A.levelHp) extra.push(`${signed(A.levelHp)} health each level`);
      return `<div class="nums prev">
          <div><b>${g.player.maxHp}</b><small>health</small></div>
          <div><b>${lo + st.dmgBonus}-${hi + st.dmgBonus}</b><small>damage</small></div>
          <div><b>${st.acc}</b><small>accuracy</small></div>
          <div><b>${st.dodge}</b><small>dodge</small></div>
          <div><b>${st.ac}</b><small>armour</small></div>
          <div><b>${st.light}</b><small>light</small></div>
        </div>
        <ul class="effects">${extra.length ? extra.map((x) => `<li>${esc(x)}</li>`).join('') : '<li>Average in everything: no bonuses, no weaknesses.</li>'}</ul>`;
    };
    const draw = () => {
      const focus = document.activeElement?.id;
      const anc = reg.ancestry[d.ancestry], cal = reg.calling[d.calling];
      const fin = applyAncestry(d.attr, anc);
      $('sheet').innerHTML = `
        <h2>${esc(opts.label || 'A new descent')}</h2>
        <p class="sub">Who goes down with the lantern this time?${opts.seed ? ` <span class="k">Seed: ${esc(opts.seed)}</span>` : ''}</p>
        <div class="field namefield"><label for="c-name">Name</label><input id="c-name" maxlength="24" autocomplete="off" spellcheck="false" value="${esc(d.name)}"><button class="btn" id="c-rname" title="Pick a random name">Another name</button></div>
        <h3 class="sect">Ancestry</h3>
        <div class="cards anc" role="group" aria-label="Ancestry">${reg.ancestries.map((a) => card(a, 'ancestry',
          `<em>${esc(modsText(a))}</em><span class="trait"><i>${esc(a.trait?.name || '')}.</i> ${esc(a.trait?.desc || '')}</span>`)).join('')}</div>
        <h3 class="sect">Calling</h3>
        <div class="cards cal" role="group" aria-label="Calling">${reg.callings.map((c) => card(c, 'calling',
          `<span>${esc(c.desc || '')}</span>${c.lean ? `<small>${esc(c.lean)}</small>` : ''}`)).join('')}</div>
        <h3 class="sect">Attributes <span class="pool${left() ? '' : ' spent'}">${left()} of ${pool()} points left</span></h3>
        <div class="create-attrs">
          <div class="attrs">${ATTRS.map((k) => {
            const m = anc?.mods?.[k] || 0;
            return `<div class="attr"><span class="an"><b>${ATTR_NAMES[k]}</b><small>${ATTR_HINT[k]}</small></span>
              <button class="pm" id="c-dn-${k}" data-dn="${k}" aria-label="Lower ${ATTR_NAMES[k]}" ${canDown(k) ? '' : 'disabled'}>−</button>
              <b class="av" aria-live="polite">${d.attr[k]}</b>
              <button class="pm" id="c-up-${k}" data-up="${k}" aria-label="Raise ${ATTR_NAMES[k]}" ${canUp(k) ? '' : 'disabled'}>+</button>
              <span class="fin">${m ? `<span title="${esc(anc.name)}">${signed(m)}</span> = <b>${fin[k]}</b>` : ''}</span></div>`;
          }).join('')}
            <p class="hint">Every attribute starts at ${ATTR_BASE}. Raising one costs 1 point a step up to 14, then 2 for 15. Lowering gives the points back. 10 is average; ten in everything plays like the plain Wanderer. Your ancestry adds its changes on top.</p>
          </div>
          <div class="preview"><h4>${esc(d.name.trim() || 'Your character')}, ${esc(withArticle(this.buildLabel(d)))}</h4>${anc?.desc ? `<p class="flav">${esc(anc.desc)}</p>` : ''}${preview()}</div>
        </div>
        <div class="btns sticky">
          <button class="btn main" id="c-go"><kbd>Enter</kbd> Begin the descent</button>
          <button class="btn" id="c-rec" title="The spread this calling suggests">Recommended</button>
          <button class="btn" id="c-rand">Randomise</button>
          <button class="btn" id="c-back"><kbd>Esc</kbd> Back</button>
        </div>`;
      $('sheet').classList.add('wide');
      this.labelSheet();
      for (const b of document.querySelectorAll('#sheet [data-ancestry]')) b.onclick = () => {
        d.ancestry = b.dataset.ancestry;
        if (!touched || buildCost(d.attr) > pool()) recommend();
        draw();
      };
      for (const b of document.querySelectorAll('#sheet [data-calling]')) b.onclick = () => { d.calling = b.dataset.calling; if (!touched) recommend(); draw(); };
      for (const b of document.querySelectorAll('#sheet [data-up]')) b.onclick = () => { const k = b.dataset.up; if (canUp(k)) { d.attr[k]++; touched = true; draw(); } };
      for (const b of document.querySelectorAll('#sheet [data-dn]')) b.onclick = () => { const k = b.dataset.dn; if (canDown(k)) { d.attr[k]--; touched = true; draw(); } };
      const nm = $('c-name');
      nm.oninput = () => { d.name = nm.value; const h = $('sheet').querySelector('.preview h4'); if (h) h.textContent = `${d.name.trim() || 'Your character'}, ${withArticle(this.buildLabel(d))}`; };
      $('c-rname').onclick = () => { d.name = randomName(); draw(); };
      $('c-rec').onclick = () => { recommend(); draw(); };
      $('c-rand').onclick = () => {
        const pick = (list) => { const ok = list.filter((x) => this.unlocked(x)); return ok[Math.floor(Math.random() * ok.length)].id; };
        d.ancestry = pick(reg.ancestries); d.calling = pick(reg.callings); d.name = randomName();
        d.attr = { might: ATTR_BASE, agility: ATTR_BASE, wits: ATTR_BASE, grit: ATTR_BASE };
        for (let guard = 0; guard < 100 && left() > 0; guard++) { const k = ATTRS[Math.floor(Math.random() * 4)]; if (canUp(k)) d.attr[k]++; else if (!ATTRS.some(canUp)) break; }
        touched = true;
        draw();
      };
      $('c-go').onclick = begin;
      $('c-back').onclick = back;
      // A disabled button can't keep focus; fall back to its pair, then Begin.
      const f = focus && ($(focus) && !$(focus).disabled ? $(focus) : $(focus?.replace('-up-', '-dn-')) && !$(focus.replace('-up-', '-dn-')).disabled ? $(focus.replace('-up-', '-dn-')) : $(focus?.replace('-dn-', '-up-')));
      if (f && !f.disabled) f.focus({ preventScroll: true });
      else if (focus) $('c-go').focus({ preventScroll: true });
    };
    this.openModal('', (e) => {
      if (e.target.id === 'c-name') {
        if (e.key === 'Enter') { e.preventDefault(); begin(); }
        if (e.key === 'Escape') { e.preventDefault(); e.target.blur(); }
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); back(); return; }
      if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); begin(); }
    }, false);
    draw();
    $('c-go').focus({ preventScroll: true });
  }

  // The character sheet (c): who you are, what your attributes do, what you have learned.
  showCharacter() {
    const g = this.game; if (!g) return;
    if (this.targeting) this.endTarget();
    const p = g.player, st = g.stats(), A = g.attrEffects(), at = p.attr || {};
    const anc = this.reg.ancestry[g.s.ancestry], cal = this.reg.calling[g.s.kit];
    const kin = this.buildLabel({ ancestry: g.s.ancestry, calling: g.s.kit });
    const [lo, hi] = diceRange(st.dice);
    const what = {
      might: `${signed(A.dmg)} melee damage · throws reach ${g.throwRange()}${A.throwDmg ? `, ${signed(A.throwDmg)} damage` : ''}`,
      agility: `${signed(A.acc)} accuracy · ${signed(A.dodge)} dodge`,
      wits: `oil burnt ${signed(-pctOf(A.oilSave))}% · experience ${signed(pctOf(A.xp - 1))}%${A.wandSave ? ` · ${pctOf(A.wandSave)}% free zaps` : ''}${A.trapSense > 0 ? ` · senses traps within ${1 + Math.trunc(A.trapSense / 2)}` : A.trapSense < 0 ? ' · misses distant traps' : ''}`,
      grit: `${signed(A.hp)} health · healing ${signed(pctOf(A.regen - 1))}% · poison lasts ${signed(pctOf(A.poison - 1))}%`,
    };
    const perks = Object.entries(g.s.perksTaken).map(([id, n]) => { const k = this.reg.perks.find((x) => x.id === id); return k ? `<li><b>${esc(k.name)}</b>${n > 1 ? ` ×${n}` : ''}: ${esc(k.desc)}</li>` : ''; }).join('');
    this.openModal(`
      <h2>${esc(p.name || 'You')}</h2>
      <p>${kin ? esc(withArticle(kin)) + ', ' : ''}level ${p.level}, in ${esc(g.placeName())}. ${p.hp} of ${p.maxHp} health.</p>
      <div class="cols">
        <div>
          <table class="attrtab"><tbody>${ATTRS.map((k) => `<tr><td><b>${ATTR_NAMES[k]}</b></td><td class="n big">${at[k] ?? 10}</td><td class="k">${what[k]}</td></tr>`).join('')}</tbody></table>
          <div class="nums" style="margin-top:12px">
            <div><b>${lo + st.dmgBonus}-${hi + st.dmgBonus}</b><small>damage</small></div>
            <div><b>${st.acc}</b><small>accuracy</small></div>
            <div><b>${st.dodge}</b><small>dodge</small></div>
            <div><b>${st.ac}</b><small>armour</small></div>
          </div>
        </div>
        <div>
          ${anc ? `<h3 class="sect">${esc(anc.name)}</h3><p class="k">${esc(anc.desc || '')}</p>${anc.trait ? `<p><b>${esc(anc.trait.name)}.</b> ${esc(anc.trait.desc)}</p>` : ''}` : ''}
          ${cal ? `<h3 class="sect">${esc(cal.name)}</h3><p class="k">${esc(cal.desc || '')}</p>` : ''}
          <h3 class="sect">Perks</h3>
          ${perks ? `<ul class="effects">${perks}</ul>` : '<p class="k">None yet. You choose one each level.</p>'}
        </div>
      </div>
      <div class="btns"><button class="btn main" id="ch-close"><kbd>Esc</kbd> Close</button></div>`,
    (e) => { if (['Escape', 'c', 'Enter'].includes(e.key)) { e.preventDefault(); this.closeModal(); } });
    $('sheet').classList.add('wide');
    $('ch-close').onclick = () => this.closeModal();
    this.loreTabs?.(); // the Lore of Ruin tab (src/ui-lore.js)
  }

  showHelp(back) {
    const done = () => (back ? back() : this.closeModal());
    this.openModal(`
      <h2>How to play</h2>
      <div class="cols">
        <dl class="keys">
          <dt><kbd>arrows</kbd> <kbd>hjkl</kbd></dt><dd>Move or attack. <kbd>yubn</kbd> or the numpad move diagonally.</dd>
          <dt><kbd>shift</kbd>+move</dt><dd>Run until something changes. Any key stops a run, explore or rest.</dd>
          <dt>Click</dt><dd>Walk there, attack a monster, or act on your own tile.</dd>
          <dt><kbd>x</kbd></dt><dd>Explore automatically. Stops when something appears.</dd>
          <dt><kbd>&gt;</kbd> <kbd>&lt;</kbd></dt><dd>Go down (or up) the stairs, or walk to them if you know where they are.</dd>
          <dt><kbd>r</kbd></dt><dd>Rest until healed (shutters the lantern while you rest).</dd>
          <dt><kbd>z</kbd></dt><dd>Zap a wand. Tab picks targets; the line shows where it goes.</dd>
          <dt><kbd>.</kbd> <kbd>space</kbd></dt><dd>Wait a turn.</dd>
          <dt><kbd>i</kbd></dt><dd>Your pack: use, equip, throw or drop things. Letters pick items; <kbd>esc</kbd> closes.</dd>
          <dt><kbd>t</kbd></dt><dd>Throw something. Tab picks targets.</dd>
          <dt><kbd>v</kbd></dt><dd>Shoot the sling, bow or crossbow you wield. Using a stack of ammunition readies it.</dd>
          <dt><kbd>f</kbd></dt><dd>Shutter or open your lantern (it reopens at the setting you last used).</dd>
          <dt><kbd>[</kbd> <kbd>]</kbd></dt><dd>Turn the lantern down or up: Shuttered, Wick, Open, Blaze. Costs no time.</dd>
          <dt><kbd>d</kbd></dt><dd>Set the lantern down where you stand, or pick it up again.</dd>
          <dt><kbd>c</kbd></dt><dd>Your character: attributes, ancestry, calling and perks. <kbd>→</kbd> opens the Lore of Ruin.</dd>
          <dt><kbd>;</kbd></dt><dd>The Chronicle: the Shaft, the Wall of Names and the Line of the Flame.</dd>
          <dt><kbd>q</kbd></dt><dd>Knock on your lantern. The echo maps the walls round you and rings hollow on umbral ground. Loud.</dd>
          <dt><kbd>g</kbd></dt><dd>Pick up (you pick up most things just by walking over them).</dd>
          <dt><kbd>+</kbd> <kbd>-</kbd></dt><dd>Zoom the map.</dd>
          <dt><kbd>m</kbd> <kbd>?</kbd> <kbd>esc</kbd></dt><dd>Sound, this help, menu.</dd>
        </dl>
        <div>
          <p><b>${TOWN_NAME}</b> is the last lit street, at the top. Walk into a shop’s doorway to buy, sell and pay for services; your lodging has a chest for things you want to keep. Levels stay as you leave them, so you can climb back up (<kbd>&lt;</kbd>). A <b>scroll of recall</b> takes you home from any depth, and back down to the deepest one.</p>
          <p><b>Your lantern</b> has four settings. <b>Wick</b> barely sips oil and only gives you away close up; <b>Open</b> is the everyday light; <b>Blaze</b> shows you a great deal and shows you to everything. Monsters wear a mark over their heads: <span style="color:#bcd">z</span> asleep, <span style="color:#ffc24d">?</span> looking for something, <span style="color:#ff5a4a">!</span> hunting you. Hit an awake monster that hasn’t spotted you while you stand in the dark (Wick or shuttered) and you strike for double.</p>
          <p><b>Set the lantern down</b> (<kbd>d</kbd>) and it keeps burning: you can watch its pool of light from the dark, and whatever notices it goes to look at the lantern, not at you. It still burns your oil, and it stays where you left it. Doors, rubble, water, fighting and breaking glass all make noise.</p>
          <p><b>Umbral ground</b> <span class="hg" style="color:#aa8cff">∏ ≫ ·</span> is there only in the dark: bridges over chasms, arches through solid rock, shadow stairs. Shutter the lantern and it holds you; let any light touch it and it forgets itself, with you on it. A <b>chasm</b> <span class="hg" style="color:#5a4c80">░</span> drops you to the next depth if you walk into it twice.</p>
          <p><b>Heavy blows are telegraphed.</b> A monster winding up shows a countdown disc, and the tiles it will hit are hatched in its colour. Step out of them. Hit it hard enough while it winds up and it staggers, losing the blow and its next turn.</p>
          <p><b>Monsters read the light.</b> Moths circle a bright lantern instead of biting; shy things wait at the edge of your light; light-eaters drink a lantern you set down; blind hounds hunt by sound. Hover over a monster to see its habits.</p>
          <p><b>Canals</b> <span class="hg" style="color:#2a5a8a">≈</span> in Bellwater can be swum, slowly, with the lantern held up and shuttered. Most hunters cannot follow. <b>Glass walls</b> <span class="hg" style="color:#bfe0f0">▒</span> in the Nave let sight and light through, but not you or arrows.</p>
          <p><b>The city</b> under ${TOWN_NAME} has six districts, from the Cellarways down to Rootward, and the Warden’s Hall at the bottom. Each depth has its own street name, map shape and residents.</p>
          <p><b>Landmarks</b> are set pieces the city left behind: a well-shaft, a kiln, a drowned belfry, a window of coloured glass. Each district has two, and each turns up at most once a descent. Walk into the odd thing in one, or press <kbd>g</kbd> beside it. Props live in them too: oil barrels <span class="hg" style="color:#c8783a">ö</span> shove and blow up, braziers <span class="hg" style="color:#ff9a4a">ш</span> tip over, levers <span class="hg" style="color:#c0c0c0">⌐</span> pull, and anything thrown under a chandelier <span class="hg" style="color:#8a7a48">¥</span> brings it down.</p>
          <p><b>The flame remembers.</b> Your lantern is lit from the last delver who died, and carries up to three of their memories. Where someone died, their lantern may still burn: a gutterlight <span class="hg" style="color:#ffb347">¤</span>. Step on it to take its oil or their heirloom, or to tend it. Press <kbd>;</kbd> to see it all.</p>
          <p><b>Potions, scrolls and wands</b> are unidentified until you use one. A potion that would hurt you can be a great weapon when thrown.</p>
          <p><b>Wands</b> <span class="hg" style="color:#d8c8ff">¦</span> hold a few charges of magic: bolts, beams, fireballs, digging and more. Zapping one identifies it and shows its charges. A scroll of recharging fills them up again.</p>
          <p><b>Slings, bows and crossbows</b> <span class="hg" style="color:#c9b38a">}</span> take your weapon hand and shoot stones, arrows or bolts <span class="hg" style="color:#d8c8a0">{</span>. Some shots can be picked up again.</p>
          <p><b>The Wick Ledger</b> <span class="hg" style="color:#e8d8a8">¶</span> in town posts bounties each time you come home. Hold two at a time, and come back to be paid.</p>
          <p><b>Sleeping monsters</b> take double damage from a first strike. Hover over anything to learn about it.</p>
          <p><b>Glowing moss</b> lights some rooms and caves. Shadows can only be seen in its light.</p>
          <p><b>Shrines</b> hold an altar that offers one gift. Step on it, or press <kbd>g</kbd> on it, to kneel.</p>
          <p><b>Traps</b> (<span style="color:var(--amber)">^</span>) only show up in the light. Walking into a known trap warns you first.</p>
          <p><b>Death is permanent.</b> Your game saves as you play, and you can close the page and come back.</p>
        </div>
      </div>
      <div class="btns"><button class="btn main" id="h-close">Back to the dark</button></div>`,
    (e) => { if (['Escape', 'Enter', '?'].includes(e.key)) { e.preventDefault(); done(); } });
    $('h-close').onclick = done;
  }

  showPerks() {
    const g = this.game;
    const perks = g.s.pendingPerks.map((id) => this.reg.perks.find((k) => k.id === id));
    const pick = (i) => { if (g.choosePerk(i)) { this.closeModal(); } };
    this.openModal(`
      <h2>Level ${g.player.level}</h2>
      <p>You grow stronger. Choose one.</p>
      <div class="perks">${perks.map((k, i) => `<button class="perk" data-i="${i}"><kbd>${i + 1}</kbd><b>${esc(k.name)}</b><span>${esc(k.desc)}</span>${g.s.perksTaken[k.id] ? `<span style="color:var(--dim);font-size:13px">Taken ${g.s.perksTaken[k.id]}×</span>` : ''}</button>`).join('')}</div>`,
    (e) => { const n = Number(e.key); if (n >= 1 && n <= perks.length) pick(n - 1); }, false);
    for (const b of document.querySelectorAll('.perk')) b.onclick = () => pick(Number(b.dataset.i));
  }

  // ---------- shrine altars and other one-off choices (game.s.pendingChoice) ----------
  // Number keys pick an option; Esc (or the last button) walks away and leaves it for later.
  showChoice() {
    const g = this.game, c = g.s.pendingChoice;
    if (!c) return;
    const pick = (i) => { g.choose(i); if (!g.s.pendingChoice) this.closeModal(); };
    const leave = () => { g.declineChoice(); this.closeModal(); };
    this.openModal(`
      <h2>${esc(c.title || 'Choose')}</h2>
      <p>${esc(c.text || '')}</p>
      <div class="perks">${c.options.map((o, i) => `<button class="perk" data-i="${i}"><kbd>${i + 1}</kbd><b>${esc(o.name)}</b><span>${esc(o.desc)}</span></button>`).join('')}</div>
      <div class="btns"><button class="btn" id="c-leave"><kbd>Esc</kbd> Walk away</button></div>`,
    (e) => {
      if (e.key === 'Escape') { e.preventDefault(); leave(); return; }
      const n = Number(e.key); if (n >= 1 && n <= c.options.length) pick(n - 1);
    }, false);
    for (const b of document.querySelectorAll('.perk')) b.onclick = () => pick(Number(b.dataset.i));
    $('c-leave').onclick = leave;
  }

  showInventory(mode = 'use', selectId = null) {
    const g = this.game; if (!g || g.s.over) return;
    if (this.targeting) this.endTarget();
    const inv = g.player.inv;
    if (!inv.length) { g.msg('Your pack is empty.', 'dim'); this.after(); return; }
    // Zapping lists only wands; using and throwing list everything. Items keep
    // the letters they have in the side panel.
    const list = mode === 'zap' ? inv.filter((it) => g.idef(it).kind === 'wand') : inv.slice();
    if (mode === 'zap') {
      if (!list.length) { g.msg('You have no wands to zap.', 'dim'); this.after(); return; }
      if (list.length === 1) { this.startZap(list[0].id); return; }
    }
    let sel = Math.max(0, list.findIndex((it) => it.id === selectId));
    const letter = (it) => LETTERS[inv.indexOf(it)];
    const verb = (it) => {
      const d = g.idef(it);
      if (['weapon', 'armour', 'charm'].includes(d.kind)) return g.isEquipped(it) ? 'Remove' : d.kind === 'weapon' ? 'Wield' : 'Wear';
      return { potion: 'Drink', scroll: 'Read', oil: 'Refill lantern', wand: 'Zap', ammo: 'Ready' }[d.kind] || 'Use';
    };
    const draw = () => {
      const it = list[sel], d = it && g.idef(it);
      const known = it && g.isKnown(it);
      const refocus = $('sheet').contains(document.activeElement);
      const facts = it ? this.itemFacts(it, known) : '';
      $('sheet').innerHTML = `
        <h2>${{ throw: 'Throw what?', zap: 'Zap which wand?' }[mode] || 'Your pack'}</h2>
        <div class="inv">
          <div class="list">${list.map((x, i) => `<button class="row${i === sel ? ' sel' : ''}${g.isEquipped(x) ? ' eq' : ''}" data-i="${i}"${i === sel ? ' aria-current="true"' : ''}><span class="g" style="color:${g.itemColour(x)}">${esc(g.idef(x).glyph)}</span><span class="nm">${esc(g.itemName(x))}</span><span class="r">${letter(x)}</span></button>`).join('')}</div>
          <div class="detail">${it ? `
            <h3><span class="g" style="color:${g.itemColour(it)}">${esc(d.glyph)}</span>${esc(g.itemName(it))}</h3>
            ${facts ? `<p class="k">${facts}</p>` : ''}
            <p>${esc(known ? d.desc : 'You don’t know what this does yet. Use it to find out, or throw it at something.')}</p>
            <div class="btns">
              ${mode === 'throw' ? '<button class="btn main" id="i-throw"><kbd>Enter</kbd> Throw</button>' : `<button class="btn main" id="i-use"><kbd>Enter</kbd> ${verb(it)}</button><button class="btn" id="i-throw"><kbd>T</kbd> Throw</button>`}
              <button class="btn" id="i-drop"><kbd>D</kbd> Drop</button>
              <button class="btn" id="i-close"><kbd>Esc</kbd> Close</button>
            </div>` : ''}</div>
        </div>
        <p style="color:var(--dim);font-size:14px">Press an item’s letter (or use the arrow keys) to choose it. Esc closes. ${inv.length} of ${INV_MAX} slots used.</p>`;
      for (const b of document.querySelectorAll('.inv .row')) b.onclick = () => { sel = Number(b.dataset.i); draw(); };
      const use = $('i-use'), thr = $('i-throw'), drop = $('i-drop');
      if (use) use.onclick = () => doUse();
      if (thr) thr.onclick = () => doThrow();
      if (drop) drop.onclick = () => doDrop();
      $('i-close').onclick = () => this.closeModal();
      this.labelSheet();
      if (refocus || first) this.focusSheet();
      first = false;
    };
    let first = true;
    const doUse = () => {
      const it = list[sel];
      if (g.idef(it).kind === 'wand') { this.closeModal(); this.startZap(it.id); return; }
      this.closeModal(); g.useItem(it.id); this.after();
    };
    const doThrow = () => { const it = list[sel]; this.closeModal(); this.startThrow(it.id); };
    const doDrop = () => { const it = list[sel]; this.closeModal(); g.drop(it.id); this.after(); };
    this.openModal('', (e) => {
      // i (or z, t) closes the menu it opened, unless it is also the letter of an item here.
      const own = { use: 'i', zap: 'z', throw: 't' }[mode];
      const byLetter = e.key.length === 1 ? list.indexOf(inv[LETTERS.indexOf(e.key)]) : -1;
      if (e.key === 'Escape' || (e.key === own && byLetter < 0)) { e.preventDefault(); this.closeModal(); return; }
      if (e.key === 'Enter') { e.preventDefault(); mode === 'throw' ? doThrow() : doUse(); return; }
      if (e.key === 'T') { doThrow(); return; }
      if (e.key === 'D') { doDrop(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(list.length - 1, sel + 1); draw(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); return; }
      if (byLetter >= 0) {
        sel = byLetter;
        if (mode === 'throw') doThrow(); else if (mode === 'zap') doUse(); else draw();
      }
    });
    draw();
  }

  // One line of numbers about an item, for the pack and shop panels.
  itemFacts(it, known) {
    const d = this.game.idef(it);
    if (d.kind === 'weapon' && d.launcher) return `Shoots ${AMMO_NAMES[d.launcher] || d.launcher} · range ${d.range ?? 8} · shot damage +${(d.shotBonus || 0) + (it.ench || 0)}${d.reload ? ' · slow to reload' : ''} · melee ${diceRange(d.dmg).join('-')}`;
    if (d.kind === 'ammo') return `Shot damage ${diceRange(d.dmg).join('-')}${d.fire ? ' · sets things alight' : ''} · about ${Math.round((d.recover ?? 0.5) * 100)}% can be picked up after a miss`;
    if (d.kind === 'weapon') return `Damage ${diceRange(d.dmg).map((v) => v + (it.ench || 0)).join('-')} · accuracy ${d.acc >= 0 ? '+' : ''}${d.acc + (it.ench || 0) * 3}`;
    if (d.kind === 'armour') return `Armour ${d.ac + (it.ench || 0)} · dodge ${d.dodge}`;
    if (d.kind === 'wand' && known) return `${it.charges} charge${it.charges === 1 ? '' : 's'} · ${{ bolt: 'bolt', beam: 'beam, passes through', ball: `bursts, radius ${d.radius ?? 1}`, dig: 'digs through rock' }[d.shape || 'bolt'] || d.shape} · range ${d.range ?? 8}`;
    return '';
  }

  // ---------- shops and your stash (game.s.shop) ----------
  // Two lists side by side: the shop's shelves (or your chest at home) and your
  // pack. Arrows move, Left/Right (or Tab) switch lists, Enter buys or sells
  // (puts in or takes out), number keys pay for a service, Esc walks out.
  showShop() {
    const g = this.game, id = g.s.shop, shop = g.shopDef(id);
    if (!shop) { g.leaveShop(); return; }
    if (shop.board) { this.showBoard(); return; }
    const home = !!shop.stash, p = g.player;
    const lists = { left: () => (home ? g.stash() : g.shopStock(id)), right: () => p.inv };
    let side = home || !lists.left().length ? 'right' : 'left';
    const sel = { left: 0, right: 0 };
    let note = '';
    const svcs = shop.services || [];
    const labelled = (it) => (home ? g.isKnown(it) : g.shelfKnown(it));
    const nameOf = (it, s) => esc(g.itemName(it, true, s === 'left' && !home ? g.shelfKnown(it) : g.isKnown(it)));
    const colourOf = (it, s) => (s === 'left' && !home && !g.isKnown(it) ? '#d8d0c0' : g.itemColour(it));
    const price = (it, s) => {
      if (home) return '';
      if (s === 'left') {
        // Say what the price buys: a bundle of ammunition, or one of a stack.
        const lot = g.buyLot(it), c = g.buyPrice(it, id) * lot;
        const unit = lot > 1 ? `<small>/${lot}</small>` : it.qty > 1 ? '<small> each</small>' : '';
        return `<span class="${c > (p.gold || 0) ? 'dear' : ''}">${c}${unit}</span>`;
      }
      const c = g.sellPrice(it, id);
      return c ? `+${c}` : '<span class="no">—</span>';
    };
    const rows = (s) => {
      const list = lists[s]();
      if (!list.length) return `<div class="empty">${s === 'left' ? (home ? 'The chest is empty.' : 'Sold out until your next trip down.') : 'Your pack is empty.'}</div>`;
      return list.map((it, i) => `<button class="row${s === side && i === sel[s] ? ' sel' : ''}${s === 'right' && g.isEquipped(it) ? ' eq' : ''}" data-side="${s}" data-i="${i}"${s === side && i === sel[s] ? ' aria-current="true"' : ''}><span class="g" style="color:${colourOf(it, s)}">${esc(g.idef(it).glyph)}</span><span class="nm">${nameOf(it, s)}</span><span class="r">${price(it, s)}</span></button>`).join('');
    };
    const act = () => {
      const list = lists[side](), it = list[sel[side]];
      if (!it) return;
      const n = g.s.log.length;
      if (home) (side === 'left' ? g.stashTake(it.id) : g.stashPut(it.id));
      else if (side === 'left') g.buy(id, it.id);
      else if (!g.sell(id, it.id)) g.msg(`${shop.keeper || 'The keeper'} won’t buy that.`, 'dim');
      note = g.s.log.length > n || g.s.log[g.s.log.length - 1]?.n > 1 ? g.s.log[g.s.log.length - 1].text : '';
      sel[side] = Math.max(0, Math.min(sel[side], lists[side]().length - 1));
      this.after(); draw();
    };
    const pay = (k) => {
      const svc = svcs[k]; if (!svc) return;
      const n = g.s.log.length;
      if (!g.service(id, svc.id) && svc.cost(g) == null) g.msg(`${shop.keeper} shakes their head: you don’t need that now.`, 'dim');
      note = g.s.log.length > n ? g.s.log[g.s.log.length - 1].text : '';
      this.after(); draw();
    };
    const draw = () => {
      const refocus = $('sheet').contains(document.activeElement);
      const list = lists[side](), it = list[sel[side]];
      const d = it && g.idef(it), known = it && (side === 'left' ? labelled(it) : g.isKnown(it));
      const facts = it ? this.itemFacts(it, known) : '';
      let verb = '', cost = 0, can = true;
      if (it && home) verb = side === 'left' ? 'Take' : 'Put in the chest';
      else if (it && side === 'left') { const lot = g.buyLot(it); cost = g.buyPrice(it, id) * lot; verb = `Buy ${lot > 1 ? lot + ' ' : ''}for ${cost} gold`; can = cost <= (p.gold || 0); }
      else if (it) { cost = g.sellPrice(it, id); verb = cost ? `Sell for ${cost} gold` : 'Not wanted here'; can = cost > 0; }
      const stashFull = home && side === 'right' && g.stash().length >= STASH_MAX;
      $('sheet').innerHTML = `
        <div class="shop-head"><h2 style="color:${shop.colour}">${esc(shop.name)}</h2><span class="purse">${p.gold || 0} gold</span></div>
        <p class="greet">${esc(shop.greet || '')}</p>
        <div class="trade">
          <div><h3>${home ? `Your chest <small>${g.stash().length} / ${STASH_MAX}</small>` : `For sale${shop.keeper ? ` <small>from ${esc(shop.keeper)}</small>` : ''}`}</h3><div class="list">${rows('left')}</div></div>
          <div><h3>Your pack <small>${p.inv.length} / ${INV_MAX}${home ? '' : ' · what they pay'}</small></h3><div class="list">${rows('right')}</div></div>
        </div>
        <div class="detail">${it ? `
          <h3><span class="g" style="color:${colourOf(it, side)}">${esc(d.glyph)}</span>${nameOf(it, side)}</h3>
          ${facts ? `<p class="k">${facts}</p>` : ''}
          <p>${esc(known ? d.desc : 'You don’t know what this does yet.')}</p>` : '<p class="k">Nothing chosen.</p>'}
          <div class="btns">
            ${it ? `<button class="btn main" id="s-act"${can && !stashFull ? '' : ' disabled'}><kbd>Enter</kbd> ${esc(stashFull ? 'The chest is full' : verb)}</button>` : ''}
            ${svcs.map((v, k) => { const c = v.cost(g); return `<button class="btn svc" data-k="${k}" title="${esc(v.desc || '')}"${c == null || c > (p.gold || 0) ? ' disabled' : ''}><kbd>${k + 1}</kbd> ${esc(v.name)}${c == null ? ' <small>(not needed)</small>' : ` <small>${c} gold</small>`}</button>`; }).join('')}
            <button class="btn" id="s-leave"><kbd>Esc</kbd> Leave</button>
          </div>
          ${note ? `<p class="note">${esc(note)}</p>` : ''}
        </div>
        <p class="hint">Arrows choose, <kbd>←</kbd> <kbd>→</kbd> switch between ${home ? 'chest' : 'shop'} and pack.${home ? '' : ' Prices in gold.'}</p>`;
      for (const b of document.querySelectorAll('.trade .row')) b.onclick = () => { side = b.dataset.side; sel[side] = Number(b.dataset.i); note = ''; draw(); };
      for (const b of document.querySelectorAll('.btn.svc')) b.onclick = () => pay(Number(b.dataset.k));
      if ($('s-act')) $('s-act').onclick = act;
      $('s-leave').onclick = () => this.closeModal();
      this.labelSheet();
      const cur = document.querySelector('.trade .row.sel');
      cur?.scrollIntoView?.({ block: 'nearest' });
      // Keep focus on the dialog itself, so Enter always means buy or sell (not a focused button).
      if (refocus || first) { $('sheet').tabIndex = -1; $('sheet').focus({ preventScroll: true }); }
      first = false;
    };
    let first = true;
    this.openModal('', (e) => {
      const list = lists[side]();
      if (e.key === 'Escape') { e.preventDefault(); this.closeModal(); return; }
      if (e.key === 'Enter') { e.preventDefault(); act(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel[side] = Math.max(0, Math.min(list.length - 1, sel[side] + (e.key === 'ArrowDown' ? 1 : -1))); note = ''; draw(); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); side = e.key === 'ArrowLeft' ? 'left' : 'right'; note = ''; draw(); return; }
      const n = Number(e.key);
      if (n >= 1 && n <= svcs.length) pay(n - 1);
    });
    $('sheet').classList.add('wide');
    this.onModalClose = () => g.leaveShop();
    draw();
  }

  // ---------- the bounty board (src/bounties.js) ----------
  // Number keys take an offer, Enter collects rewards, Esc walks away.
  showBoard() {
    const g = this.game, shop = g.shopDef(g.s.shop);
    let note = '';
    const did = (fn) => { const n = g.s.log.length; fn(); note = g.s.log.length > n ? g.s.log[g.s.log.length - 1].text : ''; this.boardArmed.clear(); this.after(); draw(); };
    const draw = () => {
      const B = g.bounties(), p = g.player;
      const full = B.active.length >= 2;
      const ready = B.active.filter((c) => g.bountyProgress(c).done).length;
      const offer = (c, i) => `<button class="perk" data-i="${i}"${full ? ' disabled' : ''}><kbd>${i + 1}</kbd><b>${esc(g.bountyTitle(c))}</b><span>${esc(c.note || '')}</span><span class="k">Reward: ${esc(g.bountyReward(c))}</span></button>`;
      // Giving up is for good, so it takes two presses: the first arms the button.
      const held = (c) => {
        const pr = g.bountyProgress(c), armed = this.boardArmed.has(c.id);
        const label = armed ? (pr.done ? 'Really? You haven’t collected this one yet' : 'Really give up?') : 'Give up';
        return `<li><b>${esc(g.bountyTitle(c))}</b> <span class="${pr.done ? 'good' : 'k'}">${pr.done ? 'done: collect your reward' : `${pr.have} / ${pr.need}`}</span> <small>(${esc(g.bountyReward(c))})</small> <button class="btn mini${armed ? ' armed' : ''}" data-drop="${esc(c.id)}">${label}</button></li>`;
      };
      $('sheet').innerHTML = `
        <div class="shop-head"><h2 style="color:${shop.colour}">${esc(shop.name)}</h2><span class="purse">${p.gold || 0} gold</span></div>
        <p class="greet">${esc(shop.greet || '')}</p>
        <h3>Posted ${full ? '<small>(you already hold two contracts)</small>' : ''}</h3>
        ${B.offers.length ? `<div class="perks">${B.offers.map(offer).join('')}</div>` : '<p class="k">Nothing new posted. Come back after your next trip down.</p>'}
        <h3>Your contracts</h3>
        ${B.active.length ? `<ul class="effects">${B.active.map(held).join('')}</ul>` : '<p class="k">None. Take up to two.</p>'}
        <div class="btns">
          <button class="btn main" id="b-claim"${ready ? '' : ' disabled'}><kbd>Enter</kbd> Collect rewards${ready ? ` (${ready})` : ''}</button>
          <button class="btn" id="b-leave"><kbd>Esc</kbd> Leave</button>
        </div>
        ${note ? `<p class="note">${esc(note)}</p>` : ''}`;
      for (const b of document.querySelectorAll('.perk')) b.onclick = () => did(() => g.acceptBounty(Number(b.dataset.i)));
      for (const b of document.querySelectorAll('[data-drop]')) b.onclick = () => {
        const id = b.dataset.drop;
        if (!this.boardArmed.has(id)) { this.boardArmed.add(id); draw(); $('sheet').querySelector(`[data-drop="${CSS.escape(id)}"]`)?.focus(); return; }
        this.boardArmed.delete(id);
        did(() => g.dropBounty(id));
      };
      $('b-claim').onclick = () => did(() => g.claimBounties());
      $('b-leave').onclick = () => this.closeModal();
      this.labelSheet();
    };
    this.openModal('', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); this.closeModal(); return; }
      if (e.key === 'Enter') { e.preventDefault(); did(() => g.claimBounties()); return; }
      const n = Number(e.key);
      if (n >= 1 && n <= g.bounties().offers.length) did(() => g.acceptBounty(n - 1));
    });
    $('sheet').classList.add('wide');
    this.onModalClose = () => g.leaveShop();
    this.boardArmed = new Set();
    draw();
    // Focus the dialog itself, so focus never starts on a button that gives up a contract.
    $('sheet').tabIndex = -1; $('sheet').focus({ preventScroll: true });
  }

  showGameOver() {
    const g = this.game, s = g.summary();
    const kills = Object.entries(g.s.stats.kills).sort((a, b) => b[1] - a[1]).slice(0, 6)
      .map(([id, n]) => `<tr><td>${esc(this.reg.monster[id]?.name || id)}</td><td class="n">${n}</td></tr>`).join('');
    const who = s.name || 'You', kin = this.buildLabel({ ancestry: g.s.ancestry, calling: g.s.kit });
    const title = s.won ? 'The Dawnstone is yours' : `${esc(who)} died in ${esc(g.depthName(s.depth, true))}`;
    const line = (kin ? `${esc(who)}, ${esc(withArticle(kin))}. ` : '') + (s.won
      ? `${s.name ? esc(s.name) + ' carried' : 'You carried'} the light out of the dark after ${s.turn} turn${s.turn === 1 ? '' : 's'}.`
      : `Killed by ${esc(s.deathBy && !['poison', 'flames'].includes(s.deathBy) ? withArticle(s.deathBy) : s.deathBy || 'the dark')} after ${s.turn} turn${s.turn === 1 ? '' : 's'}.`);
    // The same character as this run (older saves made before characters: the last one made).
    const b = g.s.build ? { ...g.s.build, attr: { ...g.s.build.attr }, name: g.player.name } : this.lastBuild();
    const fresh = () => this.showNightCard(() => this.showCreate({ begin: (b) => this.newRun(undefined, b), back: () => this.showGameOver() }));
    this.openModal(`
      <h2>${title}</h2>
      <p>${line}</p>
      <div class="cols">
        <table><tbody>
          <tr><td>Deepest depth</td><td class="n">${esc(s.deepestName || '')} · ${s.deepest} of ${MAX_DEPTH}</td></tr>
          <tr><td>Character level</td><td class="n">${s.level}</td></tr>
          <tr><td>Monsters slain</td><td class="n">${s.kills}</td></tr>
          <tr><td>Gold found</td><td class="n">${s.gold}</td></tr>
          <tr><td>Damage dealt / taken</td><td class="n">${g.s.stats.dmgDealt} / ${g.s.stats.dmgTaken}</td></tr>
          <tr><td><b>Score</b></td><td class="n"><b>${s.score}</b></td></tr>
        </tbody></table>
        <table><thead><tr><th>Slain</th><th></th></tr></thead><tbody>${kills || '<tr><td>Nothing.</td><td></td></tr>'}</tbody></table>
      </div>
      ${this.flameLine(g)}
      ${this.newlyUnlocked?.length ? `<p class="unlock">Unlocked: <b>${this.newlyUnlocked.map((k) => `${esc(k.name)} (${this.reg.calling[k.id] === k ? 'calling' : 'ancestry'})`).join(', ')}</b>. Choose ${this.newlyUnlocked.length > 1 ? 'one' : 'it'} when you make your next character.</p>` : ''}
      <p style="color:var(--dim);font-size:14px">Seed: ${esc(s.seed)}</p>
      <div class="btns">
        <button class="btn main" id="o-new"><kbd>Enter</kbd> New descent</button>
        <button class="btn" id="o-same"><kbd>s</kbd> Same seed and character again</button>
        <button class="btn" id="o-chron"><kbd>;</kbd> The Chronicle</button>
        <button class="btn" id="o-title">Title screen</button>
      </div>`,
    (e) => { if (e.key === 'Enter') { e.preventDefault(); fresh(); } if (e.key === 's') this.newRun(s.seed, b); if (e.key === ';') this.showChronicle(() => this.showGameOver()); }, false);
    $('o-new').onclick = fresh;
    $('o-same').onclick = () => this.newRun(s.seed, b);
    $('o-title').onclick = () => this.showTitle();
    if ($('o-chron')) $('o-chron').onclick = () => this.showChronicle(() => this.showGameOver());
  }

  // ---------- uniques and relics ----------
  // Kept apart from the rest of the UI: a style sheet, an observer that marks
  // unique monsters and relics wherever the panels list them, sounds for the
  // legend effects, and a lifetime "Legends" table on the game-over screen.
  installLegendUi() {
    const style = document.createElement('style');
    style.textContent = `
      .row.relic .nm{color:#ffd98a}
      .row.relic .nm::before{content:"\\2726 ";color:#ffb860}
      .row.unique .nm{color:#ff9db0;font-weight:700}
      .row.unique .nm::before{content:"\\2605 ";color:#ff9db0}
      .inv .detail h3.relic{color:#ffd98a}
      .inv .detail h3.relic::after{content:"relic";font:700 12px var(--glyph);color:#ffb860;border:1px solid #ffb86088;border-radius:4px;padding:0 5px;margin-left:8px;vertical-align:middle}
      #tip.relic h4,#tip.relic h4 .g{color:#ffd98a;text-shadow:0 0 8px #ffb86066}
      #tip.relic h4::after{content:" \\00b7 relic";color:#ffb860;font-size:13px}
      #tip.unique h4{color:#ff9db0;text-shadow:0 0 8px #ff5a7a55}
      #tip.unique h4::after{content:" \\00b7 unique";color:#ff9db0;font-size:13px}
      .legends table td.n{white-space:nowrap}
      .legends .no{color:var(--dim)}`;
    document.head.appendChild(style);
    const mo = new MutationObserver(() => this.markLegends());
    for (const id of ['side', 'sheet', 'tip']) { const el = $(id); if (el) mo.observe(el, { childList: true, subtree: true }); }
  }

  markLegends() {
    const g = this.game; if (!g || !g.s || !g.level) return;
    const inv = g.player.inv;
    const relic = (it) => !!it && g.isRelic(it);
    for (const el of document.querySelectorAll('#side [data-item]')) el.classList.toggle('relic', relic(inv.find((it) => it.id === Number(el.dataset.item))));
    for (const el of document.querySelectorAll('#sheet .inv .row[data-i]')) el.classList.toggle('relic', relic(inv[Number(el.dataset.i)]));
    const sel = document.querySelector('#sheet .inv .row.sel'), h3 = document.querySelector('#sheet .inv .detail h3');
    if (h3) h3.classList.toggle('relic', !!sel && relic(inv[Number(sel.dataset.i)]));
    for (const el of document.querySelectorAll('#side [data-mon]')) {
      const m = g.s.monsters.find((x) => x.id === Number(el.dataset.mon));
      el.classList.toggle('unique', !!m && g.isUnique(m));
    }
    const tip = $('tip'), c = this.r.hover;
    let kind = '';
    if (!tip.hidden && c && inside(g.level, c.x, c.y) && !(c.x === g.player.x && c.y === g.player.y)) {
      const m = g.monsterAt(c.x, c.y), vis = g.vis?.[idx(g.level, c.x, c.y)];
      if (m && !m.disguised && g.canSee(m)) kind = g.isUnique(m) ? 'unique' : '';
      else if (g.itemsAt(c.x, c.y).some((it) => (vis || it.seen) && g.isRelic(it))) kind = 'relic';
    }
    tip.classList.toggle('unique', kind === 'unique');
    tip.classList.toggle('relic', kind === 'relic');
    if (g.s.over && $('o-new') && !$('sheet').querySelector('.legends')) this.addLegendsTable();
  }

  // Called at the start of every after(): sounds for legend effects, and the
  // lifetime record once a run ends.
  legendHook() {
    const g = this.game, sfx = this.sfx;
    if (sfx.on && g.fx.some((e) => ['unique', 'phase', 'toll', 'relic', 'dawn'].includes(e.t))) {
      sfx.ensure();
      if (sfx.ctx) {
        for (const e of g.fx) {
          if (e.t === 'unique') { sfx.tone(196, 98, 0.7, 'sawtooth', 0.05); sfx.tone(147, 73, 0.9, 'triangle', 0.05, 0.15); }
          else if (e.t === 'phase') sfx.tone(110, 40, 1.4, 'sawtooth', 0.09);
          else if (e.t === 'toll') [0, 0.5].forEach((d) => { sfx.tone(262, 255, 1.6, 'sine', 0.08, d); sfx.tone(523, 510, 1.2, 'sine', 0.03, d); });
          else if (e.t === 'relic') [784, 988, 1175, 1568].forEach((f, i) => sfx.tone(f, f, 0.3, 'sine', 0.04, i * 0.07));
          else if (e.t === 'dawn') [262, 330, 392, 523].forEach((f, i) => sfx.tone(f, f * 1.01, 2.2, 'sine', 0.04, i * 0.25));
        }
      }
    }
    if (g.s.over && this.legendRecorded !== g) {
      this.legendRecorded = g;
      const L = g.legend(), rec = (this.meta.legends ||= { met: {}, slain: {}, relics: {} });
      for (const [k, ids] of [['met', L.seen], ['slain', L.slain], ['relics', L.relics]]) for (const id of Object.keys(ids)) rec[k][id] = (rec[k][id] || 0) + 1;
      this.persist(META_KEY, this.meta);
    }
  }

  // The game-over screen: which uniques and relics this run met, and over all runs.
  addLegendsTable() {
    const g = this.game, L = g.legend(), rec = this.meta.legends || { met: {}, slain: {}, relics: {} };
    const uniques = this.reg.monsters.filter((d) => d.unique), relics = this.reg.items.filter((d) => d.relic);
    if (!uniques.length && !relics.length) return;
    const no = '<span class="no">-</span>';
    const urows = uniques.map((d) => `<tr><td><span style="color:${d.colour}">${esc(d.glyph)}</span> ${L.seen[d.id] || rec.met[d.id] ? esc(d.name) : '<span class="no">???</span>'}</td>
      <td class="n">${L.slain[d.id] != null ? 'slain' : L.seen[d.id] ? 'met' : no}</td><td class="n">${rec.slain[d.id] || 0} / ${rec.met[d.id] || 0}</td></tr>`).join('');
    const rrows = relics.map((d) => `<tr><td><span style="color:${d.colour}">${esc(d.glyph)}</span> ${rec.relics[d.id] ? esc(d.name) : '<span class="no">???</span>'}</td>
      <td class="n">${L.relics[d.id] != null ? 'found' : no}</td><td class="n">${rec.relics[d.id] || 0}</td></tr>`).join('');
    const el = document.createElement('div');
    el.className = 'legends';
    el.innerHTML = `<div class="cols">
      <table><thead><tr><th>Uniques</th><th class="n">This run</th><th class="n">Slain / met, ever</th></tr></thead><tbody>${urows}</tbody></table>
      <table><thead><tr><th>Relics</th><th class="n">This run</th><th class="n">Found, ever</th></tr></thead><tbody>${rrows}</tbody></table></div>`;
    const btns = $('sheet').querySelector('.btns');
    if (btns) btns.before(el); else $('sheet').appendChild(el);
  }
}

// The lantern gauge, side-panel blocks and the set-down lantern's tooltip (src/ui-lantern.js).
installLanternUi(UI);
// District arrival cards (src/ui-districts.js).
installDistrictsUi(UI);
// The Chronicle, the Shaft and the Night card (src/ui-chronicle.js).
installChronicleUi(UI);
// Sound and motion settings and the title tune (src/audio.js).
installSoundUi(UI);
// Umbral ground, chasms and the knock in the side panel (src/ui-umbral.js).
installUmbralUi(UI);
// The Lore of Ruin tab, its toast, the lore unlock count and tell tooltips (src/ui-lore.js).
installLoreUi(UI);
// The swimming note in the side panel (src/ui-waterglass.js).
installWaterglassUi(UI);
// City lamps: kindling, the lamp line and the Shaft's lamp marks (src/ui-lamps.js).
installLampsUi(UI);
// Landmark choices, the landmark side line (src/ui-landmarks.js).
installLandmarksUi(UI);
