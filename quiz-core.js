export const dayNames={1:'参观旅游 · 国家城市与景点',2:'参观旅游 · 交通与物品',3:'租房住宿（上）',4:'租房住宿（下）',5:'求职申请',6:'运动健身',7:'保险维修',8:'医疗',9:'活动安排',10:'餐饮',11:'购物消费（上）',12:'购物消费（下）',13:'新生入学',14:'选课登记',15:'图书馆',16:'论文写作',17:'生态与动物',18:'环境与资源',19:'商业经济',20:'工业科技',21:'健康文化'};
export const normalize=s=>String(s??'').trim().toLowerCase().normalize('NFKC').replace(/[‐‑‒–—−]/g,'-').replace(/[’‘]/g,"'").replace(/\s+/g,' ');
const variants={'d1-74':['harbor'],'d1-77':['car-park'],'d1-94':['theater'],'d2-11':['double decker bus'],'d2-17':['tire'],'d3-32':['ensuite','en suite'],'d3-34':['bed and breakfast','b & b','b and b']};
const synonyms=new Set(['d1-83','d4-52','d6-16','d8-15','d12-52','d13-76','d14-54','d14-60','d18-55','d19-33','d19-58']);
export const correct=(word,input,meaningMode=false)=>[word.word,...((meaningMode||!synonyms.has(word.id))?(word.aliases||[]):[]),...(variants[word.id]||[])].map(normalize).includes(normalize(input));
export const isMastered=(w,stats)=>stats[w.id]?.lastCorrect===true&&!stats[w.id]?.meaningUnknown;
export const isError=(w,stats,includeLegacy=true)=>!!(stats[w.id]?.meaningUnknown||stats[w.id]?.wrong>0||(includeLegacy&&w.legacy));
export const isPending=(w,stats,includeLegacy=true)=>isError(w,stats,includeLegacy)&&!isMastered(w,stats);
export function pick(words,day,mode,stats,shuffle=false,includeLegacy=true){
 const q=words.filter(w=>(!day||w.day===day)&&(mode==='all'||isPending(w,stats,includeLegacy)));
 if(mode==='frequent'){q.sort((a,b)=>(stats[b.id]?.wrong||0)-(stats[a.id]?.wrong||0)||a.day-b.day||a.no-b.no);return q}
 if(shuffle)for(let i=q.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[q[i],q[j]]=[q[j],q[i]]}
 return q
}
export function markMeaningUnknown(stats,id,unknown){
 return {...stats,[id]:{...stats[id],meaningUnknown:unknown}};
}
export function updateStat(stats,id,ok,date=new Date().toISOString(),input=''){
 const s={attempts:0,wrong:0,correct:0,...stats[id]};
 return {...stats,[id]:{...s,attempts:s.attempts+1,wrong:s.wrong+Number(!ok),correct:s.correct+Number(ok),lastCorrect:ok,lastAt:date,...(!ok?{lastWrongInput:input,lastWrongAt:date}:{})}}
}
export function score(results){const total=results.length,ok=results.filter(x=>x.ok).length;return {total,ok,wrong:total-ok,pct:total?Math.round(ok*100/total):0}}
