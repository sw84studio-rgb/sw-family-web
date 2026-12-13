import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
const index=await readFile(new URL('../web/index.html',import.meta.url),'utf8');
const css=await readFile(new URL('../web/style.css',import.meta.url),'utf8');
const app=await readFile(new URL('../web/app.js',import.meta.url),'utf8');
test('V035 viewport prevents page zoom while retaining form editing',()=>{
 assert.match(index,/maximum-scale=1, user-scalable=no/);
 assert.match(css,/input,textarea,select,\[contenteditable="true"\].*user-select:text/);
});
test('V035 disables selection and browser context actions on the app surface',()=>{
 assert.match(app,/interaction-guard\.js/);
 assert.match(css,/user-select:none/);
});
test('V035 desktop dashboard uses full-width top navigation, not a squeezed sidebar',()=>{
 assert.match(css,/#panel\{display:block/);
 assert.match(css,/#dashboard-nav\{position:sticky;top:8px;display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
});
test('V035 desktop internet screen uses a compact two-column management layout',()=>{
 assert.match(css,/#tab-internet:not\(\[hidden\]\)\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
test('V035 app restores the saved parent session automatically',()=>{
 assert.match(app,/restoreParentLogin\(\)/);
 assert.match(app,/api\.restoreSession\(\)/);
});
