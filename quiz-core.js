export const dayNames={1:'参观旅游 · 国家城市与景点',2:'参观旅游 · 交通与物品',3:'租房住宿（上）',4:'租房住宿（下）',5:'求职申请',6:'运动健身',7:'保险维修',8:'医疗',9:'活动安排',10:'餐饮',11:'购物消费（上）',12:'购物消费（下）',13:'新生入学',14:'选课登记',15:'图书馆',16:'论文写作',17:'生态与动物',18:'环境与资源',19:'商业经济',20:'工业科技',21:'健康文化'};
export const normalize=s=>String(s??'').trim().toLowerCase().normalize('NFKC').replace(/[‐‑‒–—−]/g,'-').replace(/[’‘]/g,"'").replace(/\s+/g,' ');
const variants={'d1-74':['harbor'],'d1-77':['car-park'],'d1-94':['theater'],'d2-11':['double decker bus'],'d2-17':['tire'],'d3-32':['ensuite','en suite'],'d3-34':['bed and breakfast','b & b','b and b']};
const synonyms=new Set(['d1-83','d4-52','d6-16','d8-15','d12-52','d13-76','d14-54','d14-60','d18-55','d19-33','d19-58']);
export const correct=(word,input,meaningMode=false)=>[word.word,...((meaningMode||!synonyms.has(word.id))?(word.aliases||[]):[]),...(variants[word.id]||[])].map(normalize).includes(normalize(input));
export const isMeaningUnknown=(w,stats)=>stats[w.id]?.meaningUnknown===true;
export const isError=(w,stats,includeLegacy=true)=>!!(stats[w.id]?.wrong>0||isMeaningUnknown(w,stats)||(includeLegacy&&w.legacy));
export const isPending=(w,stats,includeLegacy=true)=>isError(w,stats,includeLegacy)&&(isMeaningUnknown(w,stats)||stats[w.id]?.lastCorrect!==true);
export const isMastered=(w,stats)=>stats[w.id]?.lastCorrect===true&&!isMeaningUnknown(w,stats);
export function markMeaning(stats,id,unknown,date=new Date().toISOString()){const s=stats[id]||{attempts:0,wrong:0,correct:0};return {...stats,[id]:{...s,meaningUnknown:!!unknown,meaningMarkedAt:date}}}
export function pick(words,day,mode,stats,shuffle=false,includeLegacy=true){
 const q=words.filter(w=>(!day||w.day===day)&&(mode==='all'||(mode==='meaning'?isMeaningUnknown(w,stats):isPending(w,stats,includeLegacy))));
 if(mode==='frequent'){q.sort((a,b)=>(stats[b.id]?.wrong||0)-(stats[a.id]?.wrong||0)||a.day-b.day||a.no-b.no);return q}
 q.sort((a,b)=>a.day-b.day||a.no-b.no);
 if(shuffle)for(let i=q.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[q[i],q[j]]=[q[j],q[i]]}
 return q
}
export function updateStat(stats,id,ok,date=new Date().toISOString(),input=''){
 const s=stats[id]||{attempts:0,wrong:0,correct:0};
 return {...stats,[id]:{...s,attempts:s.attempts+1,wrong:s.wrong+Number(!ok),correct:s.correct+Number(ok),lastCorrect:ok,lastAt:date,...(!ok?{lastWrongInput:input,lastWrongAt:date}:{})}}
}
export function score(results){const total=results.length,ok=results.filter(x=>x.ok).length;return {total,ok,wrong:total-ok,pct:total?Math.round(ok*100/total):0}}

// First completed listening responses are append-only by Beijing date and word ID.
// Review rounds never modify the original snapshot. All data lives in localStorage.
const beijingDateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
export function chinaDate(value=new Date()){
 const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';
 const p=Object.fromEntries(beijingDateFormat.formatToParts(d).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;
}
export const isBaseListening=range=>/^(?:Day \d+|全部) · 听写$/.test(String(range||''));
function baseDay(h){const m=/^Day (\d+) · 听写$/.exec(h.range||'');return m?Number(m[1]):0}
export function recoverDailyFirst(saved,words){
 const daily=saved.dailyFirst&&typeof saved.dailyFirst==='object'?saved.dailyFirst:{};
 const old=(saved.history||[]).filter(h=>!h.firstLedgerVersion&&baseDay(h)&&chinaDate(h.date)).sort((a,b)=>new Date(a.date)-new Date(b.date));
 // We can only reconstruct a legacy first-round list when exactly one initial
 // session exists for that Day, and the number of distinct wrong word IDs
 // matches its aggregate first-round score with same-day evidence.
 for(const h of old){
  const date=chinaDate(h.date),d=baseDay(h);daily[date]??={};
  if(daily[date][d])continue;
  const total=Number(h.total),ok=Number(h.ok);if(!Number.isInteger(total)||!Number.isInteger(ok)||ok<0||total<ok||total<=0)continue;
  const candidates=words.filter(w=>w.day===d&&saved.stats[w.id]?.wrong>0);
  const unambiguous=old.filter(x=>baseDay(x)===d).length===1&&candidates.length===total-ok&&candidates.every(w=>chinaDate(saved.stats[w.id]?.lastWrongAt)===date);
  daily[date][d]={date,day:d,firstAt:h.date,items:{},recovered:{total,ok,verified:unambiguous,wrongIds:unambiguous?candidates.map(w=>w.id):[]}};
 }
 return daily;
}
export function recordDailyFirst(daily,words,results,when=new Date().toISOString()){
 const date=chinaDate(when);if(!date)return daily||{};
 const out={...(daily||{})};out[date]={...(out[date]||{})};
 const byId=new Map(words.map(w=>[w.id,w]));
 for(const r of results){
  const w=byId.get(r.id);if(!w||typeof r.ok!=='boolean')continue;
  const old=out[date][w.day]||{date,day:w.day,firstAt:when,items:{}};
  // A legacy completed first round has only aggregate data and confirmed wrong IDs.
  // Do not change its score by guessing which of its unobserved correct IDs it contained.
  if(old.recovered||Object.hasOwn(old.items||{},w.id))continue;
  const items={...(old.items||{}),[w.id]:{id:w.id,ok:r.ok,skip:!!r.skip,input:String(r.input??''),meaningUnknown:typeof r.meaningUnknown==='boolean'?r.meaningUnknown:null,errorType:r.errorType||'',at:when}};
  out[date][w.day]={...old,items};
 }
 return out;
}
export function firstErrorIds(daily){
 const ids=new Set();
 for(const groups of Object.values(daily||{}))for(const g of Object.values(groups||{})){
  if(g.recovered?.verified)for(const id of g.recovered.wrongIds)ids.add(id);
  for(const r of Object.values(g.items||{}))if(!r.ok||r.meaningUnknown===true)ids.add(r.id);
 }
 return ids;
}
export function dailySummary(daily,date,words){
 const byId=new Map(words.map(w=>[w.id,w]));
 return Object.values(daily?.[date]||{}).sort((a,b)=>a.day-b.day).map(g=>{
  let total,ok,combined=null,unfamiliar=[],errorsKnown=true,meaningKnown=false;
  if(g.recovered){total=g.recovered.total;ok=g.recovered.ok;errorsKnown=!!g.recovered.verified;unfamiliar=g.recovered.wrongIds||[]}
  else{
   const items=Object.values(g.items||{});total=items.length;ok=items.filter(r=>r.ok).length;
   unfamiliar=items.filter(r=>!r.ok||r.meaningUnknown===true).map(r=>r.id);
   meaningKnown=items.every(r=>typeof r.meaningUnknown==='boolean');
   if(meaningKnown)combined=items.filter(r=>r.ok&&!r.meaningUnknown).length;
  }
  const list=unfamiliar.map(id=>byId.get(id)).filter(Boolean).sort((a,b)=>a.no-b.no);
  return {day:g.day,total,ok,combined,errorsKnown,meaningKnown,legacy:!!g.recovered,list};
 });
}
export function dailyText(dayGroups,date){
 if(!dayGroups.length)return '日期：'+date+'\n暂无已完成的首次听写记录。';
 return dayGroups.map(g=>{
  const pct=(n,t)=>t?(100*n/t).toFixed(1)+'%':'—';
  const names=g.errorsKnown?(g.list.length?g.list.map(w=>w.word).join(', '):'无'):'旧版本未保留完整首次错词，暂不能核实';
  const lines=['日期：'+date,'21 天词汇复习：Day '+g.day,'不熟悉词汇：'+names,'首次听写（拼写）：'+g.ok+'/'+g.total+'（'+pct(g.ok,g.total)+'）'];
  if(g.meaningKnown)lines.push('拼写及自报词义均正确：'+g.combined+'/'+g.total+'（'+pct(g.combined,g.total)+'）');
  else lines.push(g.legacy?'注：旧版未保存首次词义标记，不能计算拼写及词义双项正确率。':'注：部分首次词义状态缺失，不能计算双项正确率。');
  return lines.join('\n');
 }).join('\n\n');
}

export function firstDaySummary(daily,history,words){
 const earliest=new Map();
 for(const date of Object.keys(daily||{}).sort()){
  for(const g of dailySummary(daily,date,words)){
   if(g.total>0&&!earliest.has(g.day))earliest.set(g.day,{day:g.day,total:g.total,ok:g.ok,date});
  }
 }
 // Older history stores only the aggregate result. It remains a valid
 // first-round spelling score even when the exact wrong-word list is uncertain.
 for(const h of [...(history||[])].sort((a,b)=>new Date(a.date)-new Date(b.date))){
  const d=baseDay(h),date=chinaDate(h.date),ok=Number(h.ok),total=Number(h.total);
  if(!d||!date||!Number.isInteger(total)||!Number.isInteger(ok)||total<=0||ok<0||ok>total)continue;
  const prev=earliest.get(d);
  if(!prev||date<prev.date)earliest.set(d,{day:d,total,ok,date});
 }
 return Array.from({length:21},(_,i)=>{
  const day=i+1,record=earliest.get(day);
  return record?{...record,pct:Math.round(100*record.ok/record.total)}:{day,total:null,ok:null,pct:null};
 });
}


// Group existing book entries without altering their IDs, vocabulary or day order.
export function sceneGroups(words,day=0,category='',search=''){
 const q=String(search).trim().toLowerCase();
 const groups=new Map();
 for(const w of [...words].sort((a,b)=>a.day-b.day||a.no-b.no)){
  if(day&&w.day!==day)continue;
  if(category&&w.category!==category)continue;
  if(q&&![w.word,w.meaning,w.note,w.no,w.id,w.category,dayNames[w.day],...(w.aliases||[])].some(v=>String(v??'').toLowerCase().includes(q)))continue;
  const key=w.day+'|'+w.category;
  if(!groups.has(key))groups.set(key,{day:w.day,category:w.category,words:[]});
  groups.get(key).words.push(w);
 }
 return [...groups.values()];
}
