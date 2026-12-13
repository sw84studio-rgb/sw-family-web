import assert from 'node:assert/strict';
import {test} from 'node:test';
import {installInteractionGuard} from '../web/interaction-guard.js';
class Target{
 constructor(){this.listeners=new Map();}
 addEventListener(type,fn){const list=this.listeners.get(type)||[];list.push(fn);this.listeners.set(type,list);}
 removeEventListener(type,fn){this.listeners.set(type,(this.listeners.get(type)||[]).filter(x=>x!==fn));}
 fire(type,event){for(const fn of this.listeners.get(type)||[])fn(event);}
}
function event(target,extra={}){return {target,detail:1,touches:[],ctrlKey:false,metaKey:false,key:'',prevented:false,stopped:false,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;},...extra};}
test('non-input text selection, long-press menu and drag are blocked',()=>{
 const doc=new Target(),win=new Target();installInteractionGuard(doc,win);
 for(const type of ['selectstart','contextmenu','dragstart','dblclick']){const e=event({closest:()=>null});doc.fire(type,e);assert.equal(e.prevented,true,type);}
});
test('input editing and selection remain available',()=>{
 const doc=new Target(),win=new Target();installInteractionGuard(doc,win);
 const input={closest:selector=>selector.includes('input')?input:null};
 const e=event(input);doc.fire('selectstart',e);assert.equal(e.prevented,false);
});
test('double click does not trigger a second action',()=>{
 const doc=new Target(),win=new Target();installInteractionGuard(doc,win);
 const e=event({closest:()=>null},{detail:2});doc.fire('click',e);assert.equal(e.prevented,true);assert.equal(e.stopped,true);
});
test('pinch and browser zoom shortcuts are blocked',()=>{
 const doc=new Target(),win=new Target();installInteractionGuard(doc,win);
 const pinch=event({closest:()=>null},{touches:[{},{}]});doc.fire('touchmove',pinch);assert.equal(pinch.prevented,true);
 const wheel=event({closest:()=>null},{ctrlKey:true});win.fire('wheel',wheel);assert.equal(wheel.prevented,true);
 const key=event({closest:()=>null},{ctrlKey:true,key:'+'});win.fire('keydown',key);assert.equal(key.prevented,true);
});
