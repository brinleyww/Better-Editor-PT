// The editor on phones and tablets. The game's touch mode pans with one finger, turns and zooms with two, and builds at the
// middle of the screen with a quick tap. This adds buttons for what needed a mouse or keyboard (place and erase by holding,
// rotate, cancel) and a layout that fits both ways up. Everything is off again as soon as a keyboard is used.
// self.__beCupEditor.hand is the editor's side (tools/patch.js).
(function () {
  'use strict';
  // The usual scale makes a phone held upright about 0.34, with 35 px buttons.
  const SMALLEST = 0.5;
  const CSS = `
.be-touch .editor-ui > .top > .button-bar { overflow-x: auto; overflow-y: hidden; scrollbar-width: none; overscroll-behavior-x: contain; touch-action: pan-x; }
.be-touch .editor-ui > .top > .button-bar::-webkit-scrollbar { display: none; }
.be-touch .editor-ui > .top > .button-bar > .button { flex: 0 0 auto; overflow: visible; }
.be-touch .editor-ui > .side > .side-panel button { touch-action: manipulation; }
.be-touch-acts { display: grid; grid-template-columns: auto auto; gap: 10px; margin: auto 14px 14px 0; justify-items: end; align-items: end; pointer-events: none; }
.be-touch-acts.hidden { display: none; }
.be-touch-acts > button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; margin: 0; padding: 0; width: 124px; height: 124px;
  border: none; background-color: rgba(17, 32, 82, 0.72); color: var(--text-color); font: inherit; font-size: 22px; line-height: 1; pointer-events: auto; touch-action: none;
  clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
.be-touch-acts > button.hidden { display: none; }
.be-touch-acts > button.main { width: 164px; height: 164px; font-size: 26px; background-color: rgba(47, 122, 69, 0.85); grid-column: 2; }
.be-touch-acts > button.down { background-color: rgba(114, 114, 194, 0.9); }
.be-touch-acts > button > img { width: 56px; height: 56px; pointer-events: none; }
@media (orientation: portrait) {
  .be-touch .editor-ui > .side { top: 128px; height: calc(100% - 128px); }
  /* Held upright, the open block list covers the track: picking a block folds it away, its category brings it back. */
  .be-touch.be-fold .editor-ui > .side > .side-panel > :not(.category-panel) { display: none !important; }
  .be-touch:not(.be-fold) .editor-ui > .side:has(> .side-panel > .part-panel:not(.hidden)) > .container { visibility: hidden; }
}
@media (orientation: landscape) and (max-height: 600px) {
  .be-touch .editor-side-toolbar-ui.touch { bottom: 0; }
  .be-touch .editor-side-toolbar-ui.touch button { height: min(112px, calc((100vh / var(--ui-scale-factor, 1) - 134px) / 5)); }
  .be-touch .editor-height-selector-ui { left: calc(var(--safe-area-left) + 128px); }
  .be-touch .editor-height-selector-ui.touch > .buttons > button > img { padding: 14px 24px; }
  .be-touch .editor-height-selector-ui.touch > p { line-height: 136px; }
}`;

  const hand = () => self.__beCupEditor?.hand ?? null;
  const can = () => !!self.__beCupEditor?.select.ok();
  let box = null, buttons = {}, held = null, style = null;

  function button(id, icon, press, release) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.act = id;
    b.innerHTML = `<img src="images/${icon}.svg" alt=""><span></span>`;
    // Held with a finger, not clicked: the camera can be moved with another finger meanwhile.
    b.addEventListener('pointerdown', (e) => {
      if (held || !can()) return;
      e.preventDefault();
      b.setPointerCapture?.(e.pointerId);
      held = { b, id: e.pointerId, release };
      b.classList.add('down');
      press();
    });
    const up = (e) => held?.b === b && (!e || e.pointerId === held.id) && letGo();
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    buttons[id] = b;
    return b;
  }
  function letGo() {
    const h = held;
    held = null;
    h.b.classList.remove('down');
    h.release?.();
  }

  const LABELS = { part: 'Place', erase: 'Erase', paste: 'Paste', area: 'First corner' };
  function build() {
    box = document.createElement('div');
    box.className = 'be-touch-acts hidden';
    const click = () => self.__beCupEditor.select.click();
    box.append(
      button('erase', 'erase', () => hand().erase(!0), () => hand()?.erase(!1)),
      button('rotate', 'rotate', () => (click(), hand().rotate())),
      button('cancel', 'cancel', () => {
        click();
        hand().cancel();
        // Nothing in hand is the Select tool, so a tap on a block picks that block up next.
        hand().kind() === 'none' && document.querySelector('.be-select-tool:not(.selected)')?.click();
      }),
      button('use', 'checkmark', () => {
        const k = hand().kind();
        k === 'area' || k === 'paste' ? hand().tap() : hand().use(!0);
      }, () => hand()?.use(!1)),
    );
    buttons.use.classList.add('main');
    buttons.erase.lastChild.textContent = 'Erase';
    buttons.rotate.lastChild.textContent = 'Rotate';
    buttons.cancel.lastChild.textContent = 'Cancel';
  }

  // Folding the block list (the style sheet does it only on a screen held upright).
  document.addEventListener('click', (e) => {
    if (!document.body.classList.contains('be-touch') || !e.target.closest) return;
    if (e.target.closest('.category-panel > button')) document.body.classList.remove('be-fold');
    else if (e.target.closest('.part-panel .tm-grid button')) document.body.classList.add('be-fold');
  }, !0);

  const show = (id, on) => buttons[id].classList.toggle('hidden', !on);
  let was = '';
  function frame() {
    requestAnimationFrame(frame);
    const root = document.querySelector('#ui > .editor-ui');
    const touch = !!root && !!root.querySelector('.editor-side-toolbar-ui.touch') && !!hand();
    if (touch !== document.body.classList.contains('be-touch')) {
      style ??= document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
      document.body.classList.toggle('be-touch', touch);
      self.__beUiFloor = touch ? SMALLEST : 0;
      self.dispatchEvent(new Event('resize'));
      was = '';
    }
    if (!touch || !can()) {
      held && letGo();
      box?.classList.add('hidden');
      was = '';
      return;
    }
    const at = root.querySelector('.side > .container');
    if (!at) return;
    box ?? build();
    if (box.parentNode !== at) at.appendChild(box);
    const kind = hand().kind(), now = kind + hand().corner();
    if (now === was) return;
    was = now;
    box.classList.toggle('hidden', kind === 'none');
    show('erase', kind === 'part');
    show('rotate', kind === 'part' || kind === 'paste');
    show('cancel', kind !== 'none');
    buttons.use.lastChild.textContent = kind === 'area' && hand().corner() ? 'Last corner' : LABELS[kind] ?? '';
  }
  requestAnimationFrame(frame);
})();
