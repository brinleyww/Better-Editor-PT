// The editor on phones and tablets. The game's touch mode pans with one finger, turns and zooms with two, and builds at the
// middle of the screen with a quick tap. This gives the track the screen: a few small buttons float over it, and the rest waits
// in the menu (top right), the tools (left) and the block sheet (Blocks). It also has buttons for what needed a mouse or
// keyboard (place by holding, rotate, cancel). Everything is off again as soon as a keyboard is used.
// self.__beCupEditor.hand is the editor's side (tools/patch.js). Not So Weekly Shorts puts its own bar in the menu (nsws_bridge.js).
(function () {
  'use strict';
  // The usual scale makes a phone held upright about 0.34. At 0.5, 80 units are 40 px.
  const SMALLEST = 0.5;
  const E = '.be-touch .editor-ui', TOP = E + ' > .top', P = E + ' > .side > .side-panel';
  const GLASS = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#aab2d8" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>')}")`;
  const CSS = `
.be-bar, .be-dock, .be-tools, .be-shut, .be-site { display: none; }
${E} { --l: calc(24px + var(--safe-area-left)); --r: calc(24px + var(--safe-area-right)); --b: calc(24px + var(--be-as-tray, 0px)); --glass: var(--surface-color); --slant: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); --line: inset 0 -4px 0 #fff; }
.be-touch :is(.be-bar, .be-dock, .be-shut, .be-site) button, .be-touch .be-tools, ${TOP} .button { display: flex; align-items: center; justify-content: center; gap: 12px; box-sizing: border-box; margin: 0; padding: 0;
  border: none; clip-path: none; background: none; box-shadow: none; color: var(--text-color); font: inherit; font-size: 26px; line-height: 1; white-space: nowrap; pointer-events: auto; cursor: pointer; touch-action: manipulation; }
.be-touch :is(.be-bar, .be-dock, .be-site) button > :is(img, svg), .be-touch .be-tools > svg { flex: none; width: 36px; height: 36px; margin: 0; pointer-events: none; }

/* Over the track: back, undo and redo, test, menu. */
.be-touch .be-bar { position: absolute; z-index: 7; top: 20px; left: var(--l); right: var(--r); display: flex; gap: 12px; pointer-events: none; }
.be-touch .be-bar > button { width: 80px; height: 80px; background: var(--glass); }
.be-touch .be-bar > button:disabled { opacity: 0.4; }
.be-touch .be-bar > button[data-do=test] { width: auto; margin-left: auto; padding: 0 26px 0 20px; }
.be-touch .be-bar > button.on, .be-touch .be-tools.on { background: var(--button-hover-color); }

/* The menu: the editor's own buttons, then the site's. */
${TOP} { display: contents; }
${TOP} > .button-bar { display: none; }
${TOP} > :is(.track-settings-container, .be-as-tab), ${TOP} :is(.be-runs-tab, .be-ad-tab) { display: none; }
${TOP} > :is(.be-runs, .be-ad) { display: contents; }
${E}.be-menu > .top { position: absolute; z-index: 6; top: 112px; right: var(--r); box-sizing: border-box; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 8px; width: min(680px, 100% - 48px);
  max-height: calc(100% - 136px); margin: 0; padding: 16px; overflow-y: auto; scrollbar-width: none; background: var(--surface-secondary-color); pointer-events: auto; }
${E}.be-menu > .top > .button-bar { display: contents; }
${E}.be-menu > .top > :is(.track-settings-container, .be-as-tab), ${E}.be-menu > .top :is(.be-runs-tab, .be-ad-tab) { display: block; margin: 0; padding: 0; clip-path: none; background: none; }
${E}.be-menu > .top > .track-settings-container { grid-column: 1 / -1; order: -2; }
${E}.be-menu > .top .button { justify-content: flex-start; width: 100%; min-width: 0; max-width: none; height: 80px; padding: 0 20px; overflow: hidden; }
${E}.be-menu > .top .button > img { flex: none; width: 32px; height: 32px; margin: 0; }
${E}.be-menu > .top .button.be-dup { display: none; }
${E}.be-menu > .top .button.be-early { order: -1; }
${E}.be-menu > .top .button.be-late { order: 1; }
${E}.be-menu > .top > :is(.be-as-tab, .be-ad) .button::before { content: ''; flex: none; width: 32px; height: 32px; background: url(images/list.svg) center / contain no-repeat; }
${E}.be-menu > .top > .be-as-tab .button::before { background-image: url(images/import.svg); }
${E}.be-menu > .top > .be-ad .button::before { background-image: url(images/paint.svg); }
${E}.be-menu > .top .button:active, .be-touch .be-site button:active { background: rgba(255, 255, 255, 0.12); }
${E}.be-menu > .top > .be-site:not(:empty) { grid-column: 1 / -1; order: 2; display: flex; flex-direction: column; gap: 4px; margin-top: 8px; padding-top: 12px; border-top: 1px solid rgba(255, 255, 255, 0.16); }
.be-touch .be-site > button { justify-content: flex-start; height: 80px; padding: 0 20px; }
.be-touch .be-site > button > b { margin-left: auto; width: 76px; height: 40px; background: #5b6388; }
.be-touch .be-site > button > b::after { content: ''; display: block; width: 32px; height: 32px; margin: 4px; background: #fff; }
.be-touch .be-site > button.on > b { background: #3f9d5b; }
.be-touch .be-site > button.on > b::after { margin-left: 40px; }
.be-touch .be-site > .modes { display: flex; padding: 6px; background: var(--surface-tertiary-color); }
.be-touch .be-site > .modes > button { flex: 1 1 auto; height: 72px; padding: 0 10px; font-size: 23px; opacity: 0.65; }
.be-touch .be-site > .modes > button.on { opacity: 1; background: var(--button-hover-color); }
/* Windows opened from it. */
${TOP} :is(.be-runs-panel, .be-ad-panel) { position: absolute; z-index: 6; left: auto; right: var(--r); top: 112px; width: min(600px, 100% - 48px); max-width: none; max-height: calc(100% - 136px); overflow-y: auto; padding: 20px;
  clip-path: none; background: var(--surface-secondary-color); }
${TOP} :is(.be-runs-panel, .be-ad-panel) .button { min-height: 72px; padding: 0 18px; font-size: 22px; background: var(--button-color); }
${TOP} :is(.be-runs-panel, .be-ad-panel) .button.on, ${TOP} .be-runs-panel .button.sel { background: var(--button-hover-color); }
${TOP} :is(.be-runs-panel, .be-ad-panel) .button:disabled { opacity: 0.4; }
${TOP} .be-ad-panel .be-ad-seg { gap: 6px; }
${TOP} .be-ad-panel > .be-ad-row { flex-wrap: wrap; }

/* Left: the height, and the tools behind one button. */
${E} > .editor-height-selector-ui.touch { left: var(--l); bottom: var(--b); display: flex; flex-direction: column; width: 80px; overflow: hidden; background: var(--glass); }
${E} > .editor-height-selector-ui.touch > .buttons { display: contents; }
${E} > .editor-height-selector-ui.touch > .buttons > button { display: flex; align-items: center; justify-content: center; width: 80px; height: 80px; background: none; touch-action: manipulation; }
${E} > .editor-height-selector-ui.touch > .buttons > button:last-child { order: 2; }
${E} > .editor-height-selector-ui.touch > .buttons > button > img { width: 32px; height: 32px; padding: 0; }
${E} > .editor-height-selector-ui.touch > p { order: 1; min-width: 0; padding: 0; background: none; font-size: 0; line-height: 36px; }
${E} > .editor-height-selector-ui.touch > p::before { content: attr(data-h); font-size: 26px; }
.be-touch .be-tools { position: absolute; left: var(--l); bottom: calc(var(--b) + 212px); width: 80px; height: 80px; background: var(--glass); }
${E}:not(.be-tooling):not(.be-cupfin-on) > .editor-side-toolbar-ui, ${E}:not(.be-tooling) > .side .mini-toolbar-container { display: none; }
${E} > .editor-side-toolbar-ui.touch { left: var(--l); bottom: calc(var(--b) + 396px); z-index: 4; display: grid; grid-template-columns: repeat(3, 88px); padding: 8px 8px 0; background: var(--glass); }
${E} > .editor-side-toolbar-ui.touch button, ${E} > .editor-side-toolbar-ui.touch button.be-step { width: 88px; height: 88px; background: none; }
${E} > .editor-side-toolbar-ui.touch button.selected { background: var(--button-hover-color); }
${E} > .editor-side-toolbar-ui.touch > .be-turn { display: contents; }
${E} > .editor-side-toolbar-ui.touch > .accordion { width: 88px; }
${E} > .editor-side-toolbar-ui.touch > .accordion.open { grid-column: 1 / -1; order: -1; width: 264px; flex-wrap: wrap; }
.be-touch .editor-side-toolbar-ui button small { font-size: 16px !important; }
.be-touch .editor-side-toolbar-ui button.rotate > span { font-size: 19px; }
${E} > .side, ${E} > .side > .container { display: contents; }
${E} > .side .mini-toolbar-container { position: absolute; left: var(--l); bottom: calc(var(--b) + 300px); z-index: 4; display: flex; padding: 0 8px 8px; clip-path: none; background: var(--glass); }
${E} > .side .mini-toolbar-container > .undo-container { display: none; }
${E} > .side .mini-toolbar-container > button.button { width: 88px; height: 88px; margin: 0 !important; padding: 0; clip-path: none !important; background: none; text-align: center; }
${E} > .side .mini-toolbar-container > button.button:disabled { opacity: 0.4; }
${E} > .side .mini-toolbar-container > button > img { margin: 0; }

/* Bottom: select, erase and the blocks. */
.be-touch .be-dock { position: absolute; z-index: 3; left: 50%; bottom: var(--b); transform: translateX(-50%); display: flex; gap: 4px; padding: 8px; background: var(--glass); }
.be-touch .be-dock > button { flex-direction: column; gap: 8px; width: 96px; height: 88px; font-size: 19px; }
.be-touch .be-dock > button.on { background: var(--button-hover-color); }

/* Right: what to do with the block in hand. */
.be-touch-acts { position: absolute; z-index: 3; right: var(--r); bottom: var(--b); display: flex; flex-direction: column; align-items: center; gap: 14px; pointer-events: none; }
.be-touch-acts.hidden, .be-touch-acts > button.hidden { display: none; }
.be-touch-acts > button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; width: 88px; height: 88px; margin: 0; padding: 0; border: none;
  background: var(--glass); color: var(--text-color); font: inherit; font-size: 17px; line-height: 1; pointer-events: auto; touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
.be-touch-acts > button > img { width: 32px; height: 32px; pointer-events: none; }
.be-touch-acts > button.main { width: 128px; height: 128px; font-size: 22px; background: rgba(47, 138, 77, 0.94); }
.be-touch-acts > button.main > img { width: 44px; height: 44px; }
.be-touch-acts > button.down { background: #7272c2; }

/* The block sheet. */
.be-touch.be-fold .editor-ui > .side > .side-panel { display: none; }
${P} { position: absolute; z-index: 8; left: 0; right: 0; bottom: 0; box-sizing: border-box; height: clamp(520px, var(--sheet-h, 60%), 100% - 116px); display: grid; grid-template: 76px 104px 64px minmax(0, 1fr) auto / minmax(0, 1fr) auto; gap: 12px; padding: 14px 16px 0;
  background: var(--surface-secondary-color); }
.be-touch:not(.be-fold) .editor-ui > :is(.be-dock, .be-tools, .editor-height-selector-ui, .editor-side-toolbar-ui), .be-touch:not(.be-fold) .editor-ui > .side > .container { display: none; }
${P} button { margin: 0; border: 2px solid transparent; background: var(--button-color); touch-action: manipulation; }
${P} button.selected { border-color: #fff; background: var(--button-hover-color); box-shadow: none; }
${P} > .category-panel { grid-area: 2 / 1 / auto / -1; display: flex; gap: 8px; height: auto; padding: 0; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
${P} > .category-panel > button { flex: none; width: 100px; height: 104px; padding: 2px; }
${P} > .category-panel > button:is(.be-select-tool, :has(> img[src$="/erase.svg"])) { display: none; }
${P} > .category-panel > button > img { width: 68px; height: 68px; margin: 0 auto 24px; }
${P} > .category-panel > button > .tm-cat-label { bottom: 5px; font-size: 18px; line-height: 20px; }
${P} > .be-shut { grid-area: 1 / 2; display: block; }
${P} > .be-shut > button { display: flex; align-items: center; justify-content: center; width: 76px; height: 76px; padding: 0; }
${P} > .be-shut > button > img { width: 28px; height: 28px; filter: none; }
${P} > .part-panel.tm:not(.hidden), ${P} > .part-panel.tm > .tm-body { display: contents; }
${P} .part-panel.tm .tm-head { grid-area: 1 / 1; display: flex; gap: 8px; padding: 0; background: none; }
${P} .part-panel.tm :is(.tm-title, .tm-name) { display: none; }
${P} .part-panel.tm .tm-search { flex: 1 1 0; min-width: 0; height: 76px; padding: 0 20px 0 72px; text-indent: 0; border: none; clip-path: none; font-size: 25px; background: ${GLASS} 20px center / 36px no-repeat var(--surface-tertiary-color); }
${P} .part-panel.tm .tm-grass { position: static; flex: none; padding: 0 16px; font-size: 21px; }
${P} > .color-panel:not(.hidden) { grid-area: 5 / 1 / auto / -1; display: flex; gap: 8px; height: auto; padding: 0 0 14px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
${P} > .color-panel button { flex: none; width: 76px; height: 76px; padding: 4px; }
${P} > .color-panel button > img { width: 100%; height: 100%; }
/* A checkpoint's rows (tm_menu.js cpRows): the name in front, the buttons slide. */
${P} > .color-panel.be-cp:not(.hidden) { position: static; width: auto; max-height: none; flex-direction: column; gap: 6px; padding: 0 0 12px; overflow: hidden; background: none; }
${P} > .color-panel.be-cp > .be-cp-row, ${E} > .be-sel .be-cp-row { display: flex; align-items: center; min-width: 0; }
${P} > .color-panel.be-cp > .be-cp-row > span, ${E} > .be-sel .be-cp-row > span { flex: none; width: 96px; margin: 0; font-size: 20px; line-height: 22px; white-space: normal; }
${P} > .color-panel.be-cp > .be-cp-row > div, ${E} > .be-sel .be-cp-row > div { flex: 1 1 0; min-width: 0; display: flex; gap: 6px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
${P} > .color-panel.be-cp button, ${P} > .color-panel.be-cp > .be-cp-row.block button { width: 64px; height: 64px; }
${E} > .be-sel > .be-sel-colors.be-cp { flex: 1 1 100%; flex-flow: column nowrap; align-items: stretch; gap: 4px; min-width: 0; }
${P} .part-panel.tm .tm-tabs { grid-area: 3 / 1 / auto / -1; display: flex; gap: 6px; width: auto; padding: 0; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; background: none; }
${P} .part-panel.tm .tm-tabs button { flex: none; width: auto; height: 64px; margin: 0; padding: 0 20px; font-size: 22px; line-height: 1; white-space: nowrap; }
${P} .part-panel.tm .tm-list { grid-area: 4 / 1 / auto / -1; padding: 0 0 24px; scrollbar-width: none; }
${P} .part-panel.tm .tm-heading { margin: 10px 4px 8px; border: none; font-size: 20px; }
${P} .part-panel.tm .tm-grid { grid-template-columns: repeat(auto-fill, minmax(108px, 1fr)); gap: 10px; }
${P} .part-panel.tm .tm-grid button > img { width: 100%; height: auto; aspect-ratio: 1; }

/* Searching: only the field, a chip per kind of block found, and the blocks with their names. */
.be-hits { display: none; }
.be-touch.be-finding .editor-ui > .side > .side-panel { grid-template-rows: 76px auto minmax(0, 1fr); }
.be-touch.be-finding .editor-ui > .side > .side-panel > :is(.category-panel, .color-panel), .be-touch.be-finding .editor-ui .part-panel.tm .tm-tabs { display: none !important; }
.be-touch.be-finding .editor-ui .part-panel.tm .tm-list { grid-row: 3; }
.be-touch.be-finding .be-hits { grid-area: 2 / 1 / auto / -1; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
.be-touch.be-finding .be-hits:empty { display: none; }
${P} > .be-hits > button { flex: none; display: flex; align-items: center; gap: 12px; height: 60px; padding: 0 20px; color: var(--text-color); font: inherit; font-size: 21px; white-space: nowrap; }
${P} > .be-hits > button > b { font-weight: normal; opacity: 0.6; }
.be-touch.be-finding .editor-ui > .side > .side-panel .part-panel.tm .tm-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); align-content: start; gap: 10px; }
.be-touch.be-finding .editor-ui > .side > .side-panel .part-panel.tm :is(.tm-group:not(.off), .tm-grid) { display: contents; }
/* One heading per kind of block: this kind's own small ones run together. */
.be-touch.be-finding .editor-ui > .side > .side-panel .part-panel.tm .tm-list > .tm-group:not(:last-child) > .tm-heading { display: none; }
.be-touch.be-finding .editor-ui > .side > .side-panel .part-panel.tm .tm-list[data-own]::before { content: attr(data-own); }
.be-touch.be-finding .editor-ui > .side > .side-panel .part-panel.tm .tm-list[data-own]::before, .be-touch.be-finding .editor-ui > .side > .side-panel .part-panel.tm .tm-list > .tm-group:last-child > .tm-heading { grid-column: 1 / -1; position: sticky; top: 0; z-index: 1; margin: 0; padding: 12px 4px; font-size: 22px; font-style: normal; line-height: 24px; color: var(--text-color); opacity: 1; background: var(--surface-secondary-color); }
.be-touch.be-finding .editor-ui > .side > .side-panel .part-panel.tm .tm-none { grid-column: 1 / -1; }
.be-touch.be-finding .editor-ui > .side > .side-panel .part-panel.tm .tm-grid button:not(.off) { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 4px; padding: 8px; }
.be-touch.be-finding .editor-ui > .side > .side-panel .part-panel.tm .tm-grid button > img { width: 92px; }
.be-touch.be-finding .editor-ui > .side > .side-panel .part-panel.tm .tm-grid button[data-n]::before { content: attr(data-n); order: 2; min-height: 40px; font-size: 17px; line-height: 20px; white-space: normal; color: var(--text-color); text-align: center; }

/* The block picked with Select. */
${E} > .be-sel { left: var(--l) !important; right: var(--r) !important; top: 116px !important; bottom: auto !important; box-sizing: border-box; width: auto; max-width: none; transform: none; padding: 14px; clip-path: none; background: var(--surface-color); }
${E} > .be-sel > .be-sel-row { flex-wrap: wrap; gap: 8px; }
${E} > .be-sel .be-sel-gap { display: none; }
${E} > .be-sel .button { flex: none; height: 80px; min-width: 80px; padding: 0 16px; justify-content: center; clip-path: none; font-size: 22px; background-color: var(--button-color); }
${E} > .be-sel .button.be-del { background-color: #8a2c2c; }
${E} > .be-sel .button.selected { background-color: var(--button-hover-color); }
${E} > .be-sel .button > img { width: 32px; height: 32px; }
${E} > .be-sel .be-sel-colors .button { height: 72px; padding: 6px; }
${E} > .be-sel .be-sel-colors .button > img { width: 60px; height: 60px; }

/* The Assets tray lies under everything else. */
${E} > .be-as-tray { left: 0 !important; right: 0 !important; min-width: 0; }
${E} > .be-as-tray::before { clip-path: none; background-color: var(--surface-color); }
.be-touch .be-as-tray-head { gap: 8px; padding: 12px 16px; overflow-x: auto; scrollbar-width: none; }
.be-touch .be-as-tray-head > .button { flex: none; height: 72px; margin: 0; padding: 0 20px; clip-path: none; font-size: 22px; background: var(--button-color); }
.be-touch .be-as-tray-head > .button.on { background: var(--button-hover-color); box-shadow: none; }
.be-touch .be-as-tray-head > input { flex: 1 0 220px; height: 72px; clip-path: none; font-size: 22px; }
.be-touch .be-as-tray-head > .be-as-x { position: sticky; z-index: 1; left: 0; order: -1; min-width: 72px; background: #28346a; }
.be-touch .be-as-tray-status:empty { display: none; }

${E} > .message { top: 104px; margin-left: var(--l); font-size: 25px; }
${E} > .be-plain-note { left: var(--l); top: 112px; max-width: calc(100% - 48px); }
${E} > .be-recover { bottom: calc(var(--b) + 128px) !important; max-width: calc(100% - 48px); box-sizing: border-box; white-space: normal; }
@media (orientation: portrait) {
  /* The keyboard covers the lower half. */
  .be-touch.be-finding .editor-ui > .side > .side-panel { height: calc(100% - 24px); }
}
@media (orientation: landscape) {
  ${E}.be-menu > .top { grid-template-columns: repeat(3, minmax(0, 1fr)); width: min(960px, 100% - 48px); }
  .be-touch .be-site { flex-flow: row wrap !important; }
  .be-touch .be-site > * { flex: 1 1 280px; }
  .be-touch .editor-ui > .side > .side-panel { left: auto; top: 0; width: clamp(480px, var(--sheet-w, 50%), 80%); height: auto; padding-right: calc(16px + var(--safe-area-right)); }
  .be-touch-acts { flex-direction: row; align-items: flex-end; }
  ${E} > .editor-side-toolbar-ui.touch { left: calc(var(--l) + 92px); bottom: calc(var(--b) + 96px); }
  ${E} > .side .mini-toolbar-container { left: calc(var(--l) + 92px); bottom: var(--b); }
}
/* PolyTrack's look: its solid blues, and a white line under what is on. Only wide buttons with words are slanted. */
.be-touch :is(.be-bar > button, .be-tools, .be-touch-acts > button:not(.main):not(.down)) { background: var(--button-color); }
.be-touch .be-bar > button:disabled { opacity: 1; background: var(--button-disabled-color); }
.be-touch .be-bar > button:disabled > img { opacity: 0.4; }
.be-touch :is(.be-bar > button.on, .be-tools.on, .be-dock > button.on, .be-site > .modes > button.on) { background: var(--button-hover-color); box-shadow: var(--line); }
.be-touch :is(.be-bar, .be-dock, .be-site, .be-touch-acts) button:active, .be-touch .be-tools:active { background: var(--button-active-color); }
.be-touch .be-touch-acts > button.main { background: #2f7a45; }
.be-touch .be-touch-acts > button.down { background: var(--button-hover-color); box-shadow: var(--line); }
.be-touch .be-dock > button { background: var(--button-color); }
${E} > .editor-height-selector-ui.touch > .buttons > button { background: var(--button-color); }
${E}.be-menu > .top { gap: 8px; background: var(--surface-color); }
${E}.be-menu > .top .button, .be-touch .be-site > button { height: 76px; background: var(--button-color); }
.be-touch .be-bar > button[data-do=test], ${E}.be-menu > .top .button, .be-touch .be-site > button:not([data-keep]), ${TOP} :is(.be-runs-panel, .be-ad-panel) .button,
${P} .part-panel.tm .tm-tabs button, ${P} > .be-hits > button, .be-touch .be-as-tray-head > .button:not(.be-as-x), .be-touch .be-as-tray-head > input { clip-path: var(--slant); }
${E}.be-menu > .top > .be-site:not(:empty) { gap: 8px; }
.be-touch .be-site > button > b::after { background: #fff; }
.be-touch .be-site > button[data-keep]:has(> b) { border: 3px solid #ffc94d; }
.be-touch .be-site > button[data-keep].on:has(> b) { border-color: #5fd97a; }
${TOP} :is(.be-runs-panel, .be-ad-panel) { background: var(--surface-color); }
${TOP} :is(.be-runs-panel, .be-ad-panel) .button.on, ${P} .part-panel.tm .tm-tabs button.selected, .be-touch .be-as-tray-head > .button.on { border: none; background: var(--button-hover-color); box-shadow: var(--line); }
${P} { border-top: 4px solid var(--surface-color); }
${P} button { border-color: rgb(38, 31, 88); }
${P} button.selected { border-color: #fff; box-shadow: inset 0 0 5px #fff; }
${P} :is(.part-panel.tm .tm-tabs, .be-hits) > button { border: none; padding: 0 26px; }
/* The picked block's buttons: small, the word under the icon. */
${E} > .be-sel:not([hidden]) { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; padding: 4px; }
${E} > .be-sel > .be-sel-head { display: none; }
${E} > .be-sel > .be-sel-row, ${E} > .be-sel .be-sel-join { gap: 4px; }
${E} > .be-sel .button, ${E} > .be-sel .be-sel-colors .button { flex-direction: column; gap: 6px; min-width: 76px; height: 72px; padding: 0 8px; font-size: 17px; line-height: 1; }
${E} > .be-sel .button > img { width: 28px; height: 28px; }
${E} > .be-sel .be-sel-colors .button { min-width: 64px; }
${E} > .be-sel .be-sel-colors .button > img { width: 52px; height: 52px; }
${E} > .be-sel .be-cp-row > span { width: 84px; }
${E} > .be-sel .be-cp-row > div { gap: 4px; }
${E} > .be-sel .be-cp-row .button { min-width: 0; width: 62px; height: 62px; padding: 4px; }
/* Thinner bars at the bottom. */
.be-touch .be-dock { padding: 6px; }
.be-touch .be-dock > button { gap: 6px; height: 72px; font-size: 18px; }
.be-touch .be-dock > button > :is(img, svg) { width: 30px; height: 30px; }
.be-touch .be-as-tray-head { padding: 8px 12px; }
.be-touch .be-as-tray-head > :is(.button, input) { height: 60px; }
.be-touch .be-as-strip { min-height: 0; gap: 6px; padding: 0 12px; }
.be-touch .be-as-strip > * { margin-bottom: 8px; }
.be-touch .be-as-chip { flex-basis: 104px; }
.be-touch .be-as-chip > img { width: 104px; height: 60px; }
.be-touch .be-as-chip > .be-as-chip-t { padding: 2px 6px; }
.be-touch .be-as-chip > .be-as-key { display: none; }
/* The sheet's edge, dragged to resize it. The part that takes the finger is wider than the grip that shows. */
.be-grip { display: none; }
${P} > .be-grip { position: absolute; z-index: 2; display: flex; align-items: center; justify-content: center; left: 0; right: 0; top: -36px; height: 52px; touch-action: none; cursor: ns-resize; pointer-events: auto; }
${P} > .be-grip::after { content: ''; width: 120px; height: 20px; margin-bottom: 12px; clip-path: polygon(8px 0, calc(100% - 8px) 0, 100% 100%, 0 100%);
  background: linear-gradient(#fff, #fff) center 60% / 56px 4px no-repeat var(--button-color); }
${P} > .be-grip.down::after { background-color: var(--button-hover-color); }
.be-touch.be-finding .editor-ui > .side > .side-panel > .be-grip { display: none; }
/* The Assets bar: its cross stays at the right end, over whatever scrolls under it. */
.be-touch .be-as-tray-head > .be-as-x { left: auto !important; right: 0; order: 9 !important; margin-left: auto; box-shadow: -12px 0 0 var(--surface-color), 12px 0 0 var(--surface-color); }
.be-touch .be-as-tray-head > input { flex: 1 1 200px; min-width: 180px; }
html.be-plain .be-dock > .be-assets { display: none !important; }
@media (max-width: 379px) { .be-touch .be-dock > button { width: 76px !important; } }
/* One panel at a time. */
${E}.be-menu > .be-sel, .be-touch:not(.be-fold) .editor-ui > .be-sel, ${E}:has(> .top :is(.be-runs-panel, .be-ad-panel):not([hidden])) > .be-sel { display: none; }
.be-touch .be-as-tray-head > .button.be-as-x { background: var(--button-color); font-size: 32px; }
@media (orientation: landscape) and (min-width: 700px) {
  /* Room enough for the tabs, the search and the assets in one row. */
  .be-touch .be-as-tray:not([hidden]) { flex-direction: row; align-items: center; gap: 8px; padding: 8px calc(12px + var(--safe-area-right)) 8px calc(12px + var(--safe-area-left)); box-sizing: border-box; }
  .be-touch .be-as-tray-head { display: contents; }
  .be-touch .be-as-tray-head > .button { padding: 0 16px; font-size: 21px; }
  .be-touch .be-as-tray-head > input { flex: 0 1 220px; min-width: 150px; }
  .be-touch .be-as-tray-head > .be-as-tray-status { flex: 0 1 260px; order: 1; }
  .be-touch .be-as-tray-head > .be-as-x { position: static; margin-left: 0; box-shadow: none; }
  .be-touch .be-as-strip { flex: 1 1 0; min-width: 0; order: 2; padding: 0; scrollbar-width: none; }
  .be-touch .be-as-tray-head > input ~ .button:not(.be-as-x) { order: 3; }
  .be-touch .be-as-strip > * { margin-bottom: 0; }
  .be-touch .be-as-chip { height: 64px; }
  .be-touch .be-as-chip > img { height: 64px; }
  .be-touch .be-as-chip > .be-as-chip-t { position: absolute; left: 0; right: 0; bottom: 0; padding: 1px 4px; font-size: 14px; }
}
@media (orientation: landscape) {
  ${P} > .be-grip { left: -36px; right: auto; top: 0; bottom: 0; width: 52px; height: auto; cursor: ew-resize; }
  ${P} > .be-grip::after { width: 20px; height: 120px; margin: 0 12px 0 0; clip-path: polygon(0 8px, 100% 0, 100% 100%, 0 calc(100% - 8px)); background: linear-gradient(#fff, #fff) 60% center / 4px 56px no-repeat var(--button-color); }
  /* Between redo and Test. */
  ${E} > .be-sel { top: 20px !important; left: calc(var(--l) + 276px) !important; right: auto !important; z-index: 7; width: max-content; max-width: calc(100% - 276px - 254px - var(--l) - var(--r)); flex-flow: row nowrap !important; overflow-x: auto; scrollbar-width: none; }
  ${E} > .be-sel > .be-sel-row { flex: none; flex-wrap: nowrap; }
  /* A checkpoint's Ground and Banner rows go under the buttons: all of them show without sliding. */
  ${E} > .be-sel:has(> .be-cp) { flex-wrap: wrap !important; }
  ${E} > .be-sel .button.be-del { position: sticky; right: 0; }
  .be-touch .editor-ui > .side > .side-panel { border-top: none; border-left: 4px solid var(--surface-color); }}`;

  const hand = () => self.__beCupEditor?.hand ?? null;
  const can = () => !!self.__beCupEditor?.select.ok();
  const body = document.body.classList;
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

  const click = () => self.__beCupEditor.select.click();
  const LABELS = { part: 'Place', erase: 'Erase', paste: 'Paste', area: 'First corner' };
  function build() {
    box = document.createElement('div');
    box.className = 'be-touch-acts hidden';
    box.append(
      button('cancel', 'cancel', () => {
        click();
        hand().cancel();
        // Nothing in hand is the Select tool, so a tap on a block picks that block up next.
        hand().kind() === 'none' && document.querySelector('.be-select-tool:not(.selected)')?.click();
      }),
      button('rotate', 'rotate', () => (click(), hand().rotate())),
      button('use', 'checkmark', () => {
        const k = hand().kind();
        k === 'area' || k === 'paste' ? hand().tap() : hand().use(!0);
      }, () => hand()?.use(!1)),
    );
    buttons.use.classList.add('main');
    buttons.rotate.lastChild.textContent = 'Rotate';
    buttons.cancel.lastChild.textContent = 'Cancel';
  }

  // ---- The bar, the dock and the menu -----------------------------------------------------------------------------
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round">${d}</svg>`;
  const BLOCKS = svg('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>');
  const TOOLS = svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>');
  const img = (n) => `<img src="images/${n}.svg" alt="">`;
  let ui = null;

  const iconOf = (b) => /images\/(\w+)\.svg/.exec(b?.querySelector('img')?.getAttribute('src') ?? '')?.[1];
  const original = (root, icon) => [...root.querySelectorAll('.button-bar > .button')].find((b) => iconOf(b) === icon);
  const cats = (root) => [...root.querySelectorAll('.category-panel > button')];
  const isTool = (b) => b.classList.contains('be-select-tool') || iconOf(b) === 'erase';
  const setMenu = (root, on) => root.classList.toggle('be-menu', on);
  // The Runs, GPS or Auto deco window: its own button in the menu closes it again.
  const openTab = (root) =>
    root.querySelector('.be-runs-panel:not([hidden])')?.parentElement.querySelector('.be-runs-tab > .button') || (root.querySelector('.be-ad-panel:not([hidden])') && root.querySelector('.be-ad-tab > .button'));

  function make(html, title, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = html;
    b.title = title;
    b.addEventListener('click', fn);
    return b;
  }
  const div = (cls, ...kids) => {
    const d = document.createElement('div');
    d.className = cls;
    d.append(...kids);
    return d;
  };
  const searchBox = () => ui.root.querySelector('.part-panel:not(.hidden) .tm-search');
  function endSearch() {
    const s = searchBox();
    if (!s) return;
    s.value = '';
    s.dispatchEvent(new Event('input', { bubbles: !0 }));
    s.blur();
  }
  // What a search found, counted per kind of block: this category's first, then the others' (tm_menu.js lists them so).
  function drawHits() {
    const panel = ui.root.querySelector('.part-panel:not(.hidden)'), list = panel?.querySelector('.tm-list');
    ui.hits.replaceChildren();
    if (!list) return;
    delete list.dataset.own;
    if (!panel.querySelector('.tm-search').value.trim()) return;
    list.scrollTop = 0;
    const found = [...list.querySelectorAll('.tm-group:not(.off) .tm-grid button:not(.off)')], others = list.lastElementChild;
    // "Road: Checkpoint" is under Road already.
    for (const b of found) b.dataset.n ??= b.title.replace(/^[^:]+: /, '');
    const own = found.filter((b) => !others.contains(b)), chips = [];
    if (own.length) chips.push([(list.dataset.own = panel.querySelector('.tm-title').textContent), own.length, null]);
    if (others.matches('.tm-group')) for (const h of others.querySelectorAll('.tm-heading')) chips.push([(h.textContent = h.textContent.replace(/^In /, '')), h.nextElementSibling.children.length, h]);
    for (const [name, count, head] of chips) {
      const b = make('<span></span><b></b>', name, () => {
        const at = list.getBoundingClientRect(), k = list.offsetWidth / at.width;
        list.scrollTop = head ? list.scrollTop + (head.nextElementSibling.firstChild.getBoundingClientRect().top - at.top) * k - head.offsetHeight - 10 : 0;
      });
      b.firstChild.textContent = name.replace(/ blocks$/, '');
      b.lastChild.textContent = count;
      ui.hits.append(b);
    }
  }
  const trayOf = (root) => root.querySelector('.be-as-tray:not([hidden])');
  // Dragging the sheet's edge: how much of the screen it takes, kept for each way up. Dragged nearly shut, it closes.
  const SIZE = 'be-touch-sheet';
  const sizes = (() => {
    try {
      return Object.assign({}, JSON.parse(localStorage.getItem(SIZE)));
    } catch {
      return {};
    }
  })();
  const upright = matchMedia('(orientation: portrait)');
  function applySizes(root) {
    for (const k of ['h', 'w']) sizes[k] > 0 && sizes[k] < 1 && root.style.setProperty('--sheet-' + k, (100 * sizes[k]).toFixed(1) + '%');
  }
  function grip(root) {
    const g = div('be-grip');
    let from = null;
    const part = (e) => (upright.matches ? 1 - (e.clientY - from.off) / innerHeight : 1 - (e.clientX - from.off) / innerWidth);
    g.title = 'Drag to resize';
    g.addEventListener('pointerdown', (e) => {
      if (from) return;
      e.preventDefault();
      const r = g.parentNode.getBoundingClientRect();
      from = { id: e.pointerId, off: upright.matches ? e.clientY - r.top : e.clientX - r.left, k: upright.matches ? 'h' : 'w' };
      g.setPointerCapture(e.pointerId);
      g.classList.add('down');
    });
    g.addEventListener('pointermove', (e) => {
      if (from?.id !== e.pointerId) return;
      from.now = part(e);
      root.style.setProperty('--sheet-' + from.k, (100 * from.now).toFixed(1) + '%');
    });
    const end = (e) => {
      if (from?.id !== e.pointerId) return;
      const { now, k } = from;
      from = null;
      g.classList.remove('down');
      if (now == null) return;
      const r = g.parentNode.getBoundingClientRect(), real = k === 'h' ? r.height / innerHeight : r.width / innerWidth;
      if (now < real * 0.6) {
        // Shut, and as big as before next time.
        root.style.removeProperty('--sheet-' + k);
        applySizes(root);
        body.add('be-fold');
        return;
      }
      sizes[k] = Math.min(0.95, real);
      applySizes(root);
      try {
        localStorage.setItem(SIZE, JSON.stringify(sizes));
      } catch {}
    };
    for (const t of ['pointerup', 'pointercancel']) g.addEventListener(t, end);
    applySizes(root);
    return g;
  }

  // The camera's centre goes to the middle of what the sheet and the Assets bar leave of the track. What builds, selects and
  // turns by touch goes by that centre, so all of it moves along.
  let center = null, offCam = null;
  function uncenter() {
    offCam?.clearViewOffset();
    offCam = center = null;
  }
  function keepCentered(root) {
    const cam = self.TM.select?.camera?.();
    if (offCam && offCam !== cam) uncenter();
    if (!cam) return;
    const W = innerWidth, H = innerHeight;
    let right = W, bottom = H;
    const tray = trayOf(root)?.getBoundingClientRect();
    if (tray?.height) bottom = tray.top;
    // A search upright covers nearly everything: the track stays where it was.
    if (!body.contains('be-fold')) {
      const r = root.querySelector('.side-panel').getBoundingClientRect();
      if (!upright.matches) right = r.left;
      else bottom = body.contains('be-finding') ? (center ? center[1] * 2 : bottom) : r.top;
    }
    const to = [right / 2, bottom / 2], still = !center || root.querySelector('.be-grip.down');
    const at = still && center ? to : center ? center.map((v, i) => (Math.abs(to[i] - v) < 0.5 ? to[i] : v + (to[i] - v) * 0.25)) : to;
    const v = cam.view, x = W / 2 - at[0], y = H / 2 - at[1];
    center = at;
    if (v?.enabled && v.fullWidth === W && v.fullHeight === H && v.offsetX === x && v.offsetY === y) return;
    offCam = cam;
    cam.setViewOffset(W, H, x, y, W, H);
  }

  function openBlocks(root) {
    // One of the two at a time.
    trayOf(root) && root.querySelector('.be-as-tab > .button')?.click();
    const all = cats(root).filter((b) => !isTool(b));
    // With a tool in hand no list is open: the category used last comes back.
    if (!all.some((b) => b.classList.contains('selected'))) (all.includes(ui.cat) ? ui.cat : all.find((b) => b.offsetParent !== null || !b.classList.contains('tm-ext')))?.click();
    body.remove('be-fold');
    // The search before this one is over.
    searchBox()?.value && endSearch();
    root.classList.remove('be-tooling');
    setMenu(root, !1);
    root.querySelector('.category-panel > button.selected')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function makeUI(root) {
    const top = root.querySelector('.top'), panel = root.querySelector('.side-panel');
    if (!top?.querySelector('.button-bar') || !panel?.querySelector('.category-panel')) return;
    const undos = root.querySelectorAll('.undo-container > button');
    ui = { root, undos, cat: null, siteOf: null };
    ui.back = make(img('back'), 'Back', () => (click(), self.__beSite?.items ? self.__beSite.tap('back') : original(root, 'quit')?.click()));
    ui.undo = make(img('undo'), 'Undo', () => undos[0]?.click());
    ui.redo = make(img('redo'), 'Redo', () => undos[1]?.click());
    const test = make(img('test') + '<span>Test</span>', 'Test', () => original(root, 'test')?.click());
    test.dataset.do = 'test';
    test.lastChild.textContent = original(root, 'test')?.textContent.trim() || 'Test';
    ui.menu = make(img('list'), 'Menu', () => {
      click();
      const tab = openTab(root);
      tab ? tab.click() : setMenu(root, !root.classList.contains('be-menu'));
    });
    ui.select = make(img('select') + '<span>Select</span>', 'Select', () => cats(root).find((b) => b.classList.contains('be-select-tool'))?.click());
    ui.erase = make(img('erase') + '<span>Erase</span>', 'Erase', () => cats(root).find((b) => iconOf(b) === 'erase')?.click());
    ui.blocks = make(BLOCKS + '<span>Blocks</span>', 'Blocks', () => openBlocks(root));
    ui.tools = make(TOOLS, 'Tools', () => (click(), root.classList.toggle('be-tooling')));
    ui.tools.className = 'be-tools';
    ui.site = div('be-site');
    ui.assets = make(img('import') + '<span>Assets</span>', 'Assets', () => (click(), root.querySelector('.be-as-tab > .button')?.click()));
    ui.assets.className = 'be-assets';
    root.append(div('be-bar', ui.back, ui.undo, ui.redo, test, ui.menu), div('be-dock', ui.select, ui.erase, ui.blocks, ui.assets), ui.tools);
    top.append(ui.site);
    // While a search is on, the cross ends that first.
    ui.hits = div('be-hits');
    panel.append(div('be-shut', make(img('cancel'), 'Close', () => {
      click();
      body.contains('be-finding') ? endSearch() : body.add('be-fold');
    })), ui.hits, grip(root));
    panel.addEventListener('input', (e) => e.target.matches('.tm-search') && drawHits());
    original(root, 'test')?.classList.add('be-dup');
    // Save and Load come first, and Exit last.
    for (const i of ['save', 'load']) original(root, i)?.classList.add('be-early');
    original(root, 'quit')?.classList.add('be-late');
    // Anything picked from the menu closes it, except what has to be pressed twice.
    top.addEventListener('click', (e) => e.target.closest('button') && !e.target.closest('[data-keep], .be-runs-panel, .be-ad-panel') && setTimeout(setMenu, 0, root, !1), !0);
  }
  // Not So Weekly Shorts' own buttons: [{ id, label, icon, on, kind }], kind "mode", "switch" or "twice".
  function drawSite() {
    const items = self.__beSite?.items ?? null;
    if (ui.siteOf === items) return;
    ui.siteOf = items;
    const modes = div('modes'), rest = [];
    for (const it of items ?? []) {
      if (it.id === 'back') continue;
      const b = make('', it.label, () => self.__beSite.tap(it.id));
      if (it.icon) b.append(Object.assign(document.createElement('img'), { src: `images/${it.icon}.svg`, alt: '' }));
      b.append(Object.assign(document.createElement('span'), { textContent: it.label }));
      if (it.kind === 'switch') b.append(document.createElement('b'));
      if (it.kind) b.dataset.keep = '';
      b.classList.toggle('on', !!it.on);
      it.kind === 'mode' ? modes.append(b) : rest.push(b);
    }
    ui.site.replaceChildren(...(modes.firstChild ? [modes] : []), ...rest);
  }
  function drawUI(root) {
    drawSite();
    const kind = hand().kind(), open = root.classList.contains('be-menu') || !!openTab(root);
    const set = (b, cls, on) => b.classList.contains(cls) !== on && b.classList.toggle(cls, on);
    ui.undo.disabled = !!ui.undos[0]?.disabled;
    ui.redo.disabled = !!ui.undos[1]?.disabled;
    if (ui.menu.classList.contains('on') !== open) {
      ui.menu.classList.toggle('on', open);
      ui.menu.firstChild.src = `images/${open ? 'cancel' : 'list'}.svg`;
    }
    const s = !body.contains('be-fold') && searchBox(), finding = !!s && (!!s.value.trim() || document.activeElement === s);
    if (finding !== body.contains('be-finding')) (body.toggle('be-finding', finding), drawHits());
    set(ui.tools, 'on', root.classList.contains('be-tooling'));
    set(ui.select, 'on', kind === 'none');
    set(ui.erase, 'on', kind === 'erase');
    set(ui.blocks, 'on', kind === 'part');
    set(ui.assets, 'on', !!trayOf(root));
    const p = root.querySelector('.editor-height-selector-ui > p'), h = /-?\d+([.,]\d+)?/.exec(p?.textContent ?? '')?.[0] ?? '';
    if (p && p.dataset.h !== h) p.dataset.h = h;
  }
  self.__beTouchUI = { menu: () => ui && setMenu(ui.root, !0), blocks: () => ui && openBlocks(ui.root), center: () => (body.contains('be-touch') ? center : null) };

  document.addEventListener('click', (e) => {
    if (!body.contains('be-touch') || !e.target.closest) return;
    const cat = e.target.closest('.category-panel > button');
    if (cat && ui && !isTool(cat)) ui.cat = cat;
    else if (e.target.closest('.part-panel .tm-grid button')) body.add('be-fold');
  }, !0);
  // A touch on the track beside the open menu only closes it. Beside the block sheet the camera still moves, and a tap closes
  // the sheet. Neither builds.
  let eat = !1, tapShuts = !1;
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click'])
    self.addEventListener(t, (e) => {
      if (t === 'pointerdown') {
        eat = tapShuts = !1;
        if (!ui || !body.contains('be-touch') || e.target.id !== 'screen') return;
        const tab = openTab(ui.root);
        if (tab && self.TM.gpsEditor?.state().placing) return; // the tap places a GPS trigger
        if (!ui.root.classList.contains('be-menu') && !tab) return void (tapShuts = !body.contains('be-fold'));
        eat = !0;
        setMenu(ui.root, !1);
        tab?.click();
      }
      if (e.target.id !== 'screen') return;
      if (eat || (tapShuts && /^mouse|^click/.test(t))) e.stopImmediatePropagation();
      if (tapShuts && t === 'click') {
        tapShuts = !1;
        body.contains('be-finding') && endSearch();
        body.add('be-fold');
      }
    }, { capture: !0, passive: !0 });

  const show = (id, on) => buttons[id].classList.toggle('hidden', !on);
  let was = '';
  function frame() {
    requestAnimationFrame(frame);
    // A Test takes the editor off the page: looking for it then went through the whole page every frame.
    if (self.TM.cull?.driving && !body.contains('be-touch')) return;
    const root = document.querySelector('#ui > .editor-ui');
    const touch = !!root && !!root.querySelector('.editor-side-toolbar-ui.touch') && !!hand();
    if (touch !== body.contains('be-touch')) {
      style ??= document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
      body.toggle('be-touch', touch);
      body.toggle('be-fold', touch);
      touch || (body.remove('be-finding'), uncenter());
      self.__beUiFloor = touch ? SMALLEST : 0;
      self.dispatchEvent(new Event('resize'));
      self.__beSite?.shown(touch);
      was = '';
    }
    if (touch) {
      ui?.root === root || makeUI(root);
      if (ui?.root === root) {
        drawUI(root);
        keepCentered(root);
      }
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
    show('rotate', kind === 'part' || kind === 'paste');
    show('cancel', kind !== 'none');
    buttons.use.lastChild.textContent = kind === 'area' && hand().corner() ? 'Last corner' : LABELS[kind] ?? '';
  }
  requestAnimationFrame(frame);
})();
