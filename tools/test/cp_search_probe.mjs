// The block browser's search lists matches from the other categories too, and picking one opens its category with it
// selected. node tools/test/cp_search_probe.mjs   (TMPORT: the site's port)
import { openEditor, T } from './lib.mjs';
const c = await openEditor(+(process.env.TMCDP || 9391), 1280, 800);
await c.evaluate(`document.querySelectorAll('.category-panel button')[2].click()`); // Plastic
await c.sleep(3000);
const panel = `[...document.querySelectorAll('.part-panel.tm')].find(p=>!p.classList.contains('hidden')&&p.offsetParent)`;
await c.evaluate(`(()=>{const p=${panel};const s=p.querySelector('.tm-search');s.value='checkpoint box';s.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await c.sleep(1500);
const r = await c.evaluate(`(()=>{const p=${panel};return {title:p.querySelector('.tm-title').textContent,heads:[...p.querySelectorAll('.tm-heading')].filter(h=>h.offsetParent).map(h=>h.textContent),others:[...p.querySelectorAll('.tm-group:last-child .tm-grid button')].map(b=>b.title)}})()`);
console.log(JSON.stringify(r));
await c.shot(T + 'cpsearch_others.png');
const want = 'Checkpoint box, left edge';
await c.evaluate(`(()=>{const p=${panel};[...p.querySelectorAll('.tm-group:last-child .tm-grid button')].find(b=>b.title.includes(${JSON.stringify(want)})).click()})()`);
await c.sleep(1500);
const after = await c.evaluate(`(()=>{const p=${panel};return {title:p.querySelector('.tm-title').textContent,search:p.querySelector('.tm-search').value,selected:p.querySelector('.tm-grid button.selected')?.title??null}})()`);
console.log(JSON.stringify(after));
await c.shot(T + 'cpsearch_picked.png');
console.log(c.logs.filter((l) => !/Failed to connect|NETFAIL/.test(l)).slice(0, 10));
await c.close();
process.exit(0);
