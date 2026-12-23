import {storageKey} from './development-context.mjs';
import {FIRST_VISIT_KEY} from './first-visit.mjs';
// 海洋的暗號 (2026-12-22, user: like the passwords of old cartridges, but the player must always know what it is for).
// The whole shop save becomes one string of letters and digits the player keeps in Notes or LINE. It is read again on the
// title screen (new phone) or in the shop. Shared by the React shop and the plain title page, sheet included.
//
// Text: MIMI2 + base62 (MIMI1, v140, had no smallest size and is still read). Bytes: total length (2), varints, CRC-32 (4). No punctuation, because Notes and LINE rewrite it.
// The three lists are the order used inside a code: only ever ADD AT THE END, or older codes would be read wrongly.
export const CODE_SPECIES=['aji','saba','octopus','madai','flounder','squid','puffer','tuna','mahi','ray','hammerhead','oarfish','kasago','kawahagi','ishidai','iwashi','katsuo','buri','kurodai','kijihata','tachiuo','suzuki','isaki','sawara','shirogisu','dorome','shiromebaru','ainame','kanpachi','shimaaji','bora','umitanago','utsubo','lionfish','aoriika','kouika','tobiuo','sailfish','sunfish','kinmedai','sajori','anago','managatsuo','shiroguchi','goatfish','rabbitfish','clownfish','bluetang','moorish','butterflyfish','damselfish','batfish','sanma','cobia','albacore','swordfish','blueshark','threadfish','anglerfish','chimaera','unagi','ayu','yamame','amago','iwana','nijimasu','oikawa','ugui','kajika','namazu','oosanshouuo','takasago','budai','sujiara','gt','picasso','hakofugu','angelfish','chinanago','napoleon','manta','shishamo','hokke','tara','sake','hotei','hakkaku','ookami','tarabagani','ohyo','akamutsu','akamanbo','mendako','demenigisu','houraieso','mitsukurizame','gusokumushi','daiouika'];
export const CODE_MISSIONS=['M01','M02','M03','D01','D02','D03','T01','T02','T03','D04','D05','D06','D07'];
export const CODE_SCENES=['intro','reef','first-top','offshore','buddy','voyage','she'];
export const CODE_JUNK=['boot','can','umbrella','bottle','cat','gold'];
export const SAVE_KEY='cherry-normal-mode-v1',COPIED_KEY='cherry-save-code-copied-v1',BEFORE_KEY='cherry-save-before-restore-v1',REMIND_EVERY=10;
const PREFIX='MIMI2',AZ='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',CHARS=[0,2,3,5,6,7,9,10,11];
function toText(bytes){let out='';for(let i=0;i<bytes.length;i+=8){const part=bytes.slice(i,i+8);let n=0n,s='';for(const b of part)n=n*256n+BigInt(b);for(let k=0;k<CHARS[part.length];k++){s=AZ[Number(n%62n)]+s;n/=62n;}out+=s;}return out;}
function toBytes(text){const out=[];for(let i=0;i<text.length;i+=11){const part=text.slice(i,i+11),size=CHARS.indexOf(part.length);if(size<1)throw Error('short');let n=0n;for(const c of part)n=n*62n+BigInt(AZ.indexOf(c));const block=[];for(let k=0;k<size;k++){block.unshift(Number(n%256n));n/=256n;}if(n)throw Error('typo');out.push(...block);}return out;}
function crc(bytes){let c=~0;for(const b of bytes){c^=b;for(let k=0;k<8;k++)c=c>>>1^(c&1?0xEDB88320:0);}return ~c>>>0;}
const int=n=>Number.isFinite(n)&&n>0?Math.floor(n):0;
/** @returns the code for a shop save (the parsed cherry-normal-mode-v1 record). */
export function encodeSave(save,at=Date.now()){
 const b=[],put=n=>{n=int(n);while(n>127){b.push(n%128+128);n=Math.floor(n/128);}b.push(n);};
 put(at/60000);put(save.revision);put(save.lastSequence);
 put(CODE_SPECIES.length);
 for(const id of CODE_SPECIES){const f=save.journal.fish[id];put(f?.count);if(int(f?.count)){put(Math.round((f.best||0)*10));put(Math.min(100,Math.round(f.bestAccuracy||0))+101*int(f.bestGrade));put(Math.round((f.smallest||0)*10));}}
 put(CODE_MISSIONS.length);
 for(const id of CODE_MISSIONS){const r=save.records[id]??{accepted:false,claimed:0,progress:[],distinct:[]};put(r.claimed*2+(r.accepted?1:0));put(r.progress.length);r.progress.forEach((n,i)=>{put(n);const d=r.distinct[i]??[];put(d.length);d.forEach(s=>put(CODE_SPECIES.indexOf(s)));});}
 put(CODE_MISSIONS.indexOf(save.activeDelivery)+1);put(CODE_MISSIONS.indexOf(save.activeTrial)+1);
 put((save.scenes??[]).reduce((n,s)=>n+(CODE_SCENES.includes(s)?2**CODE_SCENES.indexOf(s):0),0));
 // v142: 怪東西 follow only when there are any; readers before v142 stop at the scenes and ignore them.
 if(CODE_JUNK.some(id=>int(save.junk?.[id]))){put(CODE_JUNK.length);for(const id of CODE_JUNK)put(save.junk?.[id]);}
 const total=b.length+6,out=[total>>8,total&255,...b],sum=crc(out);
 return PREFIX+toText([...out,sum>>>24,sum>>>16&255,sum>>>8&255,sum&255]);
}
/** Reads a pasted message (the code may sit among other text and line breaks). Throws an Error with a line for the player. */
export function decodeSave(text){
 const flat=String(text).normalize('NFKC'),start=flat.search(/MIMI\d/);
 if(start<0)throw Error('找不到暗號。請把整段都貼上，開頭是 MIMI。');
 const format=Number(flat[start+4]);if(format<1||format>2)throw Error('這串暗號來自比較新的版本，請先重新整理遊戲再試。');
 // Line breaks inside the code are fine; the first other character ends it.
 const body=flat.slice(start+5).match(/^[0-9A-Za-z\s\u200b]*/)[0].replace(/[\s\u200b]/g,'');
 const cut='暗號少了一段，請重新複製整段。',typo='暗號有地方不對，請重新複製整段。';
 if(body.length<11)throw Error(cut);
 let bytes;try{const head=toBytes(body.slice(0,11)),total=head[0]*256+head[1],need=Math.floor(total/8)*11+CHARS[total%8];if(body.length<need)throw Error('short');bytes=toBytes(body.slice(0,need));}catch(e){throw Error(e.message==='short'?cut:typo);}
 const data=bytes.slice(0,-4),sum=bytes.slice(-4).reduce((n,x)=>n*256+x,0);if(bytes.length<12||crc(data)!==sum)throw Error(typo);
 let p=2;const get=()=>{let n=0,m=1,x;do{if(p>=data.length)throw Error(typo);x=data[p++];n+=(x&127)*m;m*=128;}while(x>127);return n;},name=(list,i)=>{if(list[i]===undefined)throw Error('這串暗號來自比較新的版本，請先重新整理遊戲再試。');return list[i];};
 const at=get()*60000,save={version:1,revision:get(),lastSequence:get(),journal:{version:2,fish:{},recipes:[]},records:{},activeDelivery:null,activeTrial:null,deliveryCount:0,scenes:[]};
 for(const id of CODE_SPECIES)save.journal.fish[id]={count:0,best:0,bestAccuracy:0};
 for(let i=0,n=get();i<n;i++){const count=get();if(!count)continue;const f=save.journal.fish[name(CODE_SPECIES,i)];f.count=count;f.best=get()/10;const q=get();f.bestAccuracy=q%101;if(q>=101)f.bestGrade=Math.floor(q/101);if(format>=2){const small=get();if(small)f.smallest=small/10;}}
 for(let i=0,n=get();i<n;i++){const id=name(CODE_MISSIONS,i),head=get(),r={accepted:head%2===1,claimed:Math.floor(head/2),progress:[],distinct:[]};for(let k=0,m=get();k<m;k++){r.progress.push(get());r.distinct.push(Array.from({length:get()},()=>name(CODE_SPECIES,get())));}save.records[id]=r;}
 const d=get(),t=get(),s=get();if(d)save.activeDelivery=name(CODE_MISSIONS,d-1);if(t)save.activeTrial=name(CODE_MISSIONS,t-1);
 save.scenes=CODE_SCENES.filter((_,i)=>Math.floor(s/2**i)%2);save.deliveryCount=summarize(save).deliveries;
 if(p<data.length){const junk={};for(let i=0,n=get();i<n;i++){const count=get();if(count&&CODE_JUNK[i])junk[CODE_JUNK[i]]=count;}if(Object.keys(junk).length)save.junk=junk;}
 return {at,save};
}
export function summarize(save){const fish=save?.journal?.fish??{},records=save?.records??{};return {found:Object.values(fish).filter(f=>f?.count>0).length,deliveries:Object.entries(records).reduce((n,[id,r])=>n+(id[0]==='T'?0:int(r?.claimed)),0)};}
const parse=raw=>{try{return JSON.parse(raw||'null');}catch{return null;}};
export function currentSave(storage=globalThis.localStorage){const v=parse(storage.getItem(storageKey(SAVE_KEY)));return v?.version===1&&v.journal&&v.records?v:null;}
export function lastCopied(storage=globalThis.localStorage){const v=parse(storage.getItem(storageKey(COPIED_KEY)));return v&&Number.isFinite(v.at)?{at:v.at,found:int(v.found)}:null;}
/** The small red dot in the shop: ten more species than at the last copy. */
export function wantsCopy(storage=globalThis.localStorage){try{const s=currentSave(storage);return !!s&&summarize(s).found-(lastCopied(storage)?.found??0)>=REMIND_EVERY;}catch{return false;}}
export function markCopied(save,storage=globalThis.localStorage,at=Date.now()){storage.setItem(storageKey(COPIED_KEY),JSON.stringify({at,found:summarize(save).found}));}
export function beforeRestore(storage=globalThis.localStorage){const v=parse(storage.getItem(storageKey(BEFORE_KEY)));return v&&typeof v.save==='string'&&parse(v.save)?{at:v.at,raw:v.save,save:parse(v.save)}:null;}
function replaceSave(raw,storage,at){
 const old=storage.getItem(storageKey(SAVE_KEY)),kept=parse(old);
 // The progress being replaced is kept first, so a wrong paste can be undone. An untouched game is not worth keeping.
 if(old!==null&&(!kept||summarize(kept).found>0))storage.setItem(storageKey(BEFORE_KEY),JSON.stringify({at,save:old}));
 storage.setItem(storageKey(SAVE_KEY),raw);
 storage.setItem(storageKey(FIRST_VISIT_KEY),JSON.stringify({version:1,completed:true,endingBeat:null}));
}
export function restoreSave(decoded,storage=globalThis.localStorage,at=Date.now()){replaceSave(JSON.stringify(decoded.save),storage,at);markCopied(decoded.save,storage,decoded.at);}
export function undoRestore(storage=globalThis.localStorage,at=Date.now()){const b=beforeRestore(storage);if(!b)return false;replaceSave(b.raw,storage,at);return true;}
export function copyMessage(save,at=Date.now()){const s=summarize(save),d=new Date(at);return `【蜜蜜餐廳 魚屋篇｜海洋的暗號】\n發現 ${s.found} 種・完成委託 ${s.deliveries} 次（${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}）\n接回進度：在遊戲標題按「用暗號接回進度」，把這整段貼上。\n\n${encodeSave(save,at)}`;}

// --- the sheet -------------------------------------------------------------------------------------------------------
const CSS=`.sea-code{position:fixed;inset:auto 0 0;width:100%;max-width:560px;max-height:92%;margin:0 auto;padding:0;border:0;border-radius:22px 22px 0 0;background:#fbf3e2;color:#4a3324;color-scheme:light;font:16px/1.55 system-ui,-apple-system,'PingFang TC','Microsoft JhengHei',sans-serif;box-shadow:0 -10px 30px #0006;overflow:auto;overscroll-behavior:contain}
.sea-code::backdrop{background:#0b1c2ba6}.sea-code *{box-sizing:border-box}.sea-code>div{padding:24px 20px calc(24px + var(--game-safe-bottom,var(--story-safe-bottom,env(safe-area-inset-bottom,0px))))}
.sea-code h2{margin:0 52px 0 0;font-size:21px;line-height:1.35;color:#3d291c}.sea-code h2 small{display:block;font-size:14px;font-weight:600;color:#2f6f8f}
.sea-code p{margin:8px 0 14px;font-size:15px;color:#6b5140}.sea-code p.ok{color:#23693f;font-weight:650}.sea-code p.bad{color:#a5301f;font-weight:650}.sea-code p.note{margin:2px 0 0;font-size:13px}
.sea-code .x{position:absolute;right:14px;top:16px;width:44px;height:44px;min-height:0;margin:0;padding:0;border:0;border-radius:50%;background:#eaddc8;color:#664b36;font-size:17px}
.sea-code .card{padding:12px 14px;margin:0 0 14px;background:#fffaf0;border:1px solid #e4d3b3;border-radius:14px}.sea-code .card b{display:block;font-size:17px;color:#3d291c}.sea-code .card small{display:block;font-size:13px;color:#80664f}
.sea-code .pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}.sea-code .pair .card{margin-bottom:12px}.sea-code .card.on{padding:11px 13px;border:2px solid #2f6f8f;background:#eef7fa}
.sea-code button{display:block;width:100%;min-height:50px;margin:0 0 10px;padding:10px 14px;border-radius:14px;border:1px solid #d9c3a0;background:#fffaf0;color:#5b4030;font:650 16px/1.3 system-ui,-apple-system,'PingFang TC','Microsoft JhengHei',sans-serif;cursor:pointer;touch-action:manipulation}
.sea-code button.main{border-color:#94402f;background:#c0503d;color:#fff}.sea-code button:disabled{opacity:.42}.sea-code button.plain{min-height:44px;margin:0;border:0;background:none;color:#6b5140;font-size:14px;text-decoration:underline;text-underline-offset:3px}
.sea-code textarea{display:block;width:100%;height:92px;margin:0 0 12px;padding:10px 12px;border:1px solid #cdb48d;border-radius:12px;background:#fff;color:#4a3324;font:16px/1.4 ui-monospace,Menlo,monospace;word-break:break-all;resize:none;-webkit-user-select:text;user-select:text}
.sea-code textarea[readonly]{height:74px;font-size:12px;color:#7a6656}.sea-code button:focus-visible,.sea-code textarea:focus-visible{outline:3px solid #2f6f8f;outline-offset:2px}`;
const when=at=>{const d=new Date(at),n=new Date(),two=v=>String(v).padStart(2,'0'),time=two(d.getHours())+':'+two(d.getMinutes());return d.toDateString()===n.toDateString()?'今天 '+time:`${d.getFullYear()===n.getFullYear()?'':d.getFullYear()+'/'}${d.getMonth()+1}/${d.getDate()} ${time}`;};
const line=s=>`發現 ${s.found} 種`;
async function copyText(text,box){
 try{await navigator.clipboard.writeText(text);return true;}catch{}
 // Pages shown inside another site may not use the clipboard directly; copying a selection still works there.
 try{box.focus({preventScroll:true});box.setSelectionRange(0,text.length);const ok=document.execCommand('copy');if(ok){box.setSelectionRange(0,0);box.blur();}return ok;}catch{return false;}
}
/** Opens the sheet. start: 'copy' (shop) or 'paste' (title). onChange: after a copy. onRestored: after the save was replaced. */
export function openSaveCode({start='copy',onChange=()=>{},onRestored=()=>location.reload()}={}){
 if(document.querySelector('.sea-code'))return;
 if(!document.getElementById('sea-code-css')){const s=document.createElement('style');s.id='sea-code-css';s.textContent=CSS;document.head.append(s);}
 const dialog=document.createElement('dialog'),opener=document.activeElement;dialog.className='sea-code';dialog.setAttribute('aria-labelledby','sea-code-title');
 const make=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids);return n;};
 const close=()=>dialog.close();
 dialog.addEventListener('close',()=>{dialog.remove();opener?.focus?.({preventScroll:true});});
 dialog.addEventListener('click',e=>{if(e.target===dialog)close();});
 for(const type of ['pointerdown','keydown'])dialog.addEventListener(type,e=>e.stopPropagation());
 const show=(title,purpose,...kids)=>{const x=make('button',{type:'button',className:'x',textContent:'✕',onclick:close});x.setAttribute('aria-label','關閉');dialog.replaceChildren(make('div',{},x,make('h2',{id:'sea-code-title'},title,make('small',{textContent:purpose})),...kids));dialog.scrollTop=0;};
 const done=text=>{show('海洋的暗號','存檔備份',make('p',{className:'ok',textContent:text}));setTimeout(onRestored,900);};
 const failed=()=>make('p',{className:'bad',textContent:'這個瀏覽器目前不能存檔，進度沒有改變。'});
 function copyView(){
  const save=currentSave();if(!save){pasteView();return;}
  const s=summarize(save),last=lastCopied(),before=beforeRestore(),message=copyMessage(save);
  const state=make('p',{textContent:'把現在的進度變成一串暗號，貼到備忘錄或傳給自己。換手機、紀錄不見時，用它接著玩。'});state.setAttribute('role','status');
  const stamp=make('small',{textContent:last?'上次備份：'+when(last.at):'還沒備份過'}),box=make('textarea',{readOnly:true,value:message});box.setAttribute('aria-label','暗號內容');
  const copy=make('button',{type:'button',className:'main',textContent:'複製暗號（備份進度）'});
  copy.onclick=async()=>{const ok=await copyText(message,box);if(ok){try{markCopied(save);}catch{}state.className='ok';state.textContent='✓ 已複製。到備忘錄或 LINE 貼上，才算備份完成。';stamp.textContent='上次備份：'+when(Date.now());copy.textContent='再複製一次';onChange();}
   else{state.className='bad';state.textContent='這裡不能自動複製。請長按下面的暗號，全選後複製。';box.focus();box.select();}};
  const kids=[state,make('div',{className:'card'},make('b',{textContent:`${line(s)}・完成委託 ${s.deliveries} 次`}),stamp),box,copy,make('button',{type:'button',textContent:'用暗號接回進度',onclick:pasteView})];
  if(before){const o=summarize(before.save);kids.push(make('button',{type:'button',className:'plain',textContent:`復原成換之前的進度（${line(o)}）`,onclick:()=>{try{undoRestore();}catch{show('海洋的暗號','存檔備份',failed());return;}done('✓ 已復原成換之前的進度。');}}));}
  show('海洋的暗號','存檔備份：把進度帶著走',...kids);
  requestAnimationFrame(()=>{box.scrollTop=box.scrollHeight;});// the code itself, not the message above it
 }
 function pasteView(){
  const now=currentSave(),mine=summarize(now),input=make('textarea',{placeholder:'長按這裡，選「貼上」',autocomplete:'off',spellcheck:false});input.setAttribute('aria-label','貼上暗號');input.setAttribute('autocapitalize','off');
  const state=make('p',{hidden:true}),result=make('div',{className:'pair',hidden:true}),go=make('button',{type:'button',className:'main',textContent:'換成暗號裡的進度',disabled:true}),note=make('p',{className:'note',textContent:mine.found?'現在的進度會先留一份，換錯了可以在店裡的「存檔」復原。':'確認後才會換過去。'});state.setAttribute('role','status');
  let found=null;
  input.oninput=()=>{found=null;state.hidden=result.hidden=true;go.disabled=true;if(!input.value.trim())return;
   try{found=decodeSave(input.value);}catch(e){state.hidden=false;state.className='bad';state.textContent=e.message;return;}
   const s=summarize(found.save),card=(t,v,extra,on)=>make('div',{className:'card'+(on?' on':'')},make('small',{textContent:t}),make('b',{textContent:line(v)}),make('small',{textContent:`委託 ${v.deliveries} 次${extra}`}));
   result.replaceChildren(card('這裡現在',mine,''),card('暗號裡',s,'・'+when(found.at).split(' ')[0],true));result.hidden=false;go.disabled=false;
   if(s.found<mine.found){state.hidden=false;state.className='bad';state.textContent='注意：暗號裡的進度比現在少。';}
   input.blur();// closes the keyboard, which would cover the comparison
  };
  go.onclick=()=>{if(!found)return;try{restoreSave(found);}catch{state.hidden=false;state.className='bad';state.textContent=failed().textContent;return;}done('✓ 進度接回來了！');};
  const kids=[make('p',{textContent:'把之前複製的整段暗號貼上，就能接著玩。'}),input,state,result,go,note];if(now)kids.push(make('button',{type:'button',className:'plain',textContent:'返回備份',onclick:copyView}));
  show('海洋的暗號','用暗號接回進度',...kids);
 }
 document.body.append(dialog);(start==='paste'?pasteView:copyView)();dialog.showModal();
}
