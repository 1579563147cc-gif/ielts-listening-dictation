import {dayNames,correct,pick,updateStat,score,isError,isPending,isMastered,isMeaningUnknown,markMeaning,chinaDate,isBaseListening,recoverDailyFirst,recordDailyFirst,firstErrorIds,dailySummary,dailyText,firstDaySummary,sceneGroups} from './quiz-core.js';
const $=id=>document.getElementById(id);
const words=await fetch('./words.json').then(r=>{if(!r.ok)throw Error('词库载入失败');return r.json()});
const KEY='ielts-listening-scene-v1';let saved={stats:{},history:[],active:null};try{const v=JSON.parse(localStorage.getItem(KEY)||'null');if(v&&v.stats&&Array.isArray(v.history))saved=v}catch{}
saved.dailyFirst=recoverDailyFirst(saved,words);let firstIds=firstErrorIds(saved.dailyFirst);
let day=0,queue=[],position=0,results=[],graded=false,current=null,voiceAudio=null,voiceToken=0,sessionRange='',meaningMode=false,sessionEligible=false;
const audioFor=w=>w?.aiAudio?.clips?.length?w.aiAudio:w?.cambridge;
const hasAudio=w=>!!audioFor(w)?.clips?.length;
const audioLabel=w=>w?.aiAudio?.clips?.length?'Emma · Kokoro AI 英音':w?.cambridge?.kind==='components'?'剑桥 UK 真人分词原声':'剑桥 UK 真人原声';
const available=words.filter(hasAudio);
const legacyCount=words.filter(w=>w.legacy).length;
if(legacyCount){
 $('legacy-summary').hidden=false;
 $('legacy-option').hidden=false;
 $('legacy-toggle').checked=true;
 $('legacy-label').textContent='包含历史'+legacyCount+'重点词';
 $('errors-title').textContent='错题本 · 历史重点与个人记录';
 $('errors-intro').textContent='历史重点和本人首次／重练错词均保留。重练答对只改变掌握状态，不会让首次错词消失。个人记录仅保存在此设备。';
 $('errors-zero-label').textContent='0 次（历史重点／词义）';
}else{
 $('error-summary').classList.add('personal-only');
}

const el=(tag,txt,attrs={})=>{const x=document.createElement(tag);if(txt!==null)x.textContent=txt;for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);return x};
function persist(){try{localStorage.setItem(KEY,JSON.stringify(saved))}catch{$('setting-status').textContent='浏览器限制本地存储，本轮仍可继续。'}}
const days=[0,...Array.from({length:21},(_,i)=>i+1)];
const errorTypes={spelling:'拼写错误',sound:'辨音错误',unknown:'生词',meaning:'意思错误'};
function populateDays(id){const select=$(id);select.replaceChildren(...days.map(d=>el('option',d?'Day '+d+' · '+dayNames[d]:'全部21天',{value:String(d)})))}
for(const id of ['day-select','bank-day','scenes-day','errors-day'])populateDays(id);
const notebookHas=(w,includeLegacy=true)=>isError(w,saved.stats,includeLegacy)||firstIds.has(w.id);
function master(){const n=words.filter(w=>isMastered(w,saved.stats)).length;$('mastered').textContent=n+' / '+words.length;$('masterbar').style.width=(n/words.length*100)+'%';$('error-count').textContent=words.filter(w=>notebookHas(w)).length;renderDays()}
function renderDays(){const select=$('day-select');select.value=String(day);const ws=words.filter(w=>!day||w.day===day),n=ws.filter(w=>isMastered(w,saved.stats)).length,a=ws.filter(w=>hasAudio(w)).length;$('day-summary').textContent=(day?dayNames[day]:'共21天')+' · '+n+' / '+ws.length+' 已掌握 · '+a+' 条音频可听写'}
function getPool(){return $('meaning-mode').checked?words:available}
function limitRound(q){const size=Number($('round-size').value);return size>0?q.slice(0,size):q}
function updateAvailable(){const mode=document.querySelector('input[name="mode"]:checked').value;const count=pick(getPool(),day,mode,saved.stats).length;const total=pick(words,day,mode,saved.stats).length;$('setting-status').textContent='可练 '+count+' / '+total+' 条'+(!$('meaning-mode').checked&&count<total?' · '+(total-count)+' 条暂缺录音':'');$('start').disabled=count===0;$('quick-start').disabled=count===0}
$('day-select').onchange=()=>{day=Number($('day-select').value);renderDays();updateAvailable()};
$('meaning-mode').onchange=updateAvailable;
const aiCount=words.filter(w=>w.aiAudio?.clips?.length).length;
const humanCount=available.length-aiCount;
$('audio-coverage').textContent='可听写 '+available.length+'/'+words.length+' 条（剑桥真人 '+humanCount+'，Emma AI '+aiCount+'）。';
for(const radio of document.querySelectorAll('input[name="mode"]'))radio.addEventListener('change',updateAvailable);
$('rate').addEventListener('input',()=>{$('rate-label').textContent=Number($('rate').value).toFixed(2)+'×'});
function tab(name){audioStop();['practice','bank','scenes','errors','history'].forEach(t=>{$(t).hidden=t!==name;$('tab-'+t).classList.toggle('active',t===name);$('tab-'+t).setAttribute('aria-selected',String(t===name))});if(name==='bank')renderBank();if(name==='scenes')renderScenes();if(name==='errors')renderErrors();if(name==='history')renderHistory()}
for(const t of ['practice','bank','scenes','errors','history'])$('tab-'+t).addEventListener('click',()=>tab(t));
function audioStop(){voiceToken++;if(voiceAudio){voiceAudio.pause();voiceAudio=null}}
function sourceLinks(word){const wrapper=el('div',null,{class:'source-label'});const audio=audioFor(word),clips=audio?.clips||[];if(word.aiAudio?.clips?.length){wrapper.append(document.createTextNode('Kokoro Emma · AI 英音（完整连读） · '),el('a','模型来源',{class:'source-link',href:'https://huggingface.co/hexgrad/Kokoro-82M',target:'_blank',rel:'noopener noreferrer'}));return wrapper}if(!clips.length){wrapper.append(document.createTextNode('暂无经核实的剑桥 UK 原声 · '),el('a','剑桥词典检索',{class:'source-link',href:'https://dictionary.cambridge.org/dictionary/english/'+encodeURIComponent(word.word.toLowerCase().replace(/\s+/g,'-')),target:'_blank',rel:'noopener noreferrer'}));return wrapper}wrapper.append(document.createTextNode(word.cambridge.kind==='components'?'剑桥 UK 真人分词原声：':'剑桥 UK 真人原声：'));for(const clip of clips){const a=el('a',clip.term,{class:'source-link',href:clip.source,target:'_blank',rel:'noopener noreferrer'});wrapper.append(a,document.createTextNode('  '))}return wrapper}
function speak(word){
 audioStop();const token=voiceToken,clips=audioFor(word)?.clips||[],statusEl=!$('bank').hidden?$('bank-audio-status'):!$('scenes').hidden?$('scenes-audio-status'):!$('errors').hidden?$('errors-audio-status'):!$('history').hidden?$('history-audio-status'):$('audio-status');
 if(!clips.length){statusEl.textContent='该词暂缺词汇录音';return}
 function playOne(index){
  if(token!==voiceToken)return;
  if(index>=clips.length){statusEl.textContent='播放完毕 · 可重听';voiceAudio=null;return}
  const clip=clips[index],a=new Audio(clip.url);voiceAudio=a;
  a.playbackRate=Number($('rate').value);a.preload='auto';
  let failed=false;
  const fail=()=>{if(token===voiceToken&&!failed){failed=true;statusEl.textContent=audioLabel(word)+'未能加载，请再次点击播放。'}};
  a.addEventListener('playing',()=>{if(token===voiceToken)statusEl.textContent='正在播放 · '+audioLabel(word)+(clips.length>1?' ('+(index+1)+'/'+clips.length+')':'')},{once:true});
  a.addEventListener('ended',()=>{if(token===voiceToken){if(index+1<clips.length)setTimeout(()=>playOne(index+1),70);else playOne(index+1)}},{once:true});
  a.addEventListener('error',fail,{once:true});
  a.play().catch(fail);
 }
 statusEl.textContent='正在加载 '+audioLabel(word)+'…';
 playOne(0);
}
function saveSession(nextPosition=position){saved.active={ids:queue.map(w=>w.id),position:nextPosition,results:results.slice(),range:sessionRange,day,mode:document.querySelector('input[name=mode]:checked').value,meaningMode,roundSize:$('round-size').value,shuffle:$('shuffle').checked,rate:$('rate').value,firstEligible:sessionEligible};persist()}
function showResume(){const x=saved.active;$('resume').hidden=!(x&&Array.isArray(x.ids)&&x.ids.length&&x.position>=0);if(!$('resume').hidden)$('resume').textContent='继续上次练习 ('+Math.min(x.position,x.ids.length)+'/'+x.ids.length+')'}
$('resume').onclick=()=>{const x=saved.active;if(!x)return;queue=x.ids.map(id=>words.find(w=>w.id===id)).filter(Boolean);meaningMode=!!x.meaningMode;$('meaning-mode').checked=meaningMode;if(x.roundSize)$('round-size').value=x.roundSize;position=x.position;results=Array.isArray(x.results)?x.results:[];graded=false;sessionRange=x.range||'上次练习';sessionEligible=typeof x.firstEligible==='boolean'?x.firstEligible:(!meaningMode&&isBaseListening(sessionRange)&&(!x.mode||x.mode==='all'));day=x.day??(queue.every(w=>w.day===queue[0]?.day)?queue[0]?.day||0:0);if(x.mode){const modeRadio=document.querySelector('input[name=mode][value='+x.mode+']');if(modeRadio)modeRadio.checked=true}if(typeof x.shuffle==='boolean')$('shuffle').checked=x.shuffle;if(x.rate){$('rate').value=x.rate;$('rate-label').textContent=Number(x.rate).toFixed(2)+'×'}renderDays();updateAvailable();if(!queue.length){saved.active=null;persist();showResume();return}tab('practice');$('welcome').hidden=true;$('result').hidden=true;$('quiz').hidden=false;if(position>=queue.length)finish();else showQuestion(true)};
function start(q,range,autoPlay=true,useMeaning=$('meaning-mode').checked,eligible=false){meaningMode=useMeaning;sessionEligible=eligible&&!useMeaning;if(!q.length){$('setting-status').textContent='这个范围暂时没有未掌握词。';return}audioStop();queue=q;position=0;results=[];graded=false;sessionRange=range;saveSession(0);tab('practice');$('welcome').hidden=true;$('result').hidden=true;$('quiz').hidden=false;showQuestion(autoPlay)}
function renderMeaningFlag(){const unknown=current&&isMeaningUnknown(current,saved.stats);$('mark-meaning').setAttribute('aria-pressed',String(!!unknown));$('mark-meaning').textContent=unknown?'已标记意思不熟 · 撤销':'不知道意思';$('meaning-status').textContent=unknown?'已加入错题本；不影响拼写正确率。':''}
function setMeaning(w,unknown){saved.stats=markMeaning(saved.stats,w.id,unknown);persist();master();updateAvailable()}
function showQuestion(autoPlay=false){audioStop();current=queue[position];graded=false;$('q-category').textContent='DAY '+current.day+' · '+current.category;$('q-heading').textContent=meaningMode?'看中文拼写':'听音拼写';$('q-num').textContent=(position+1)+' / '+queue.length;$('q-progress').style.width=(position/queue.length*100)+'%';$('answer').disabled=false;$('answer').value='';$('feedback').className='feedback';$('feedback').replaceChildren();$('hint-box').hidden=!meaningMode;$('hint-box').textContent=meaningMode?current.meaning:'';$('hint').textContent=meaningMode?'中文提示已开启':'显示中文提示';$('hint').disabled=meaningMode;$('error-type-row').hidden=true;$('error-type').value='';$('check').disabled=false;$('skip').disabled=false;$('skip-sound').disabled=false;$('skip-spelling').disabled=false;renderMeaningFlag();$('next').hidden=true;$('play').disabled=!hasAudio(current)||meaningMode;$('audio-status').textContent=meaningMode?'中文提示拼写 · 不计为纯听写':!hasAudio(current)?'录音待补':audioLabel(current)+' · 可重听';updateScore();$('answer').focus();if(autoPlay&&!meaningMode)speak(current)}
function updateScore(){const s=score(results);$('s-correct').textContent=s.ok;$('s-wrong').textContent=s.wrong;$('s-pct').textContent=s.total?s.pct+'%':'—'}
function grade(skip=false,reason=''){if(!current||graded)return;const input=$('answer').value.trim();if(!input&&!skip){$('feedback').textContent='请先输入你的答案，或点击不会跳过。';return}graded=true;const ok=!skip&&correct(current,input,meaningMode);results.push({id:current.id,input,ok,skip,meaningUnknown:isMeaningUnknown(current,saved.stats),errorType:reason||''});saved.stats=updateStat(saved.stats,current.id,ok,new Date().toISOString(),input);if(!ok){if(reason)saved.stats[current.id].errorType=reason;$('error-type-row').hidden=false;$('error-type').value=reason||''}saveSession(position+1);master();updateScore();$('q-progress').style.width=((position+1)/queue.length*100)+'%';$('answer').disabled=true;$('check').disabled=true;$('skip').disabled=true;$('skip-sound').disabled=true;$('skip-spelling').disabled=true;$('next').hidden=false;$('next').textContent=position===queue.length-1?'查看结果':'下一题';const f=$('feedback');f.className='feedback '+(ok?'good':'bad');f.replaceChildren(el('strong',(ok?'正确！ ':'正确答案：')+current.word),el('small',[current.meaning,current.note,...(current.aliases||[]).map(a=>'别写：'+a)].filter(Boolean).join(' · ')),sourceLinks(current));$('next').focus()}
function next(){if(!graded)return;position++;if(position>=queue.length){finish();return}showQuestion(true)}
function finish(){audioStop();current=null;const s=score(results),when=new Date().toISOString();if(sessionEligible&&results.length===queue.length){saved.dailyFirst=recordDailyFirst(saved.dailyFirst,words,results,when);firstIds=firstErrorIds(saved.dailyFirst)}saved.history.unshift({date:when,range:sessionRange,total:s.total,ok:s.ok,pct:s.pct,firstLedgerVersion:1,firstEligible:sessionEligible});saved.history=saved.history.slice(0,100);saved.active=null;persist();$('quiz').hidden=true;$('result').hidden=false;$('q-category').textContent='回顾本轮';$('q-heading').textContent='听写结果';$('q-num').textContent=s.total+' / '+s.total;$('q-progress').style.width='100%';$('final-score').textContent=s.ok+' / '+s.total+' · '+s.pct+'%';const marked=results.filter(r=>isMeaningUnknown({id:r.id},saved.stats)).length;const review=results.filter(r=>!r.ok||isMeaningUnknown({id:r.id},saved.stats));$('final-caption').textContent=(s.wrong?'拼写错误 / 跳过 '+s.wrong+' 词。':'本轮全部拼写正确！')+(marked?' 另有 '+marked+' 词意思不熟（可能与错词重叠）。':'');$('retry').disabled=!review.length;const list=$('wrong-list');list.replaceChildren();review.forEach(r=>{const w=words.find(x=>x.id===r.id);const row=el('div',null,{class:'result-error'});const b=el('button','▶',{class:'mini-play','aria-label':'播放 '+w.word});b.onclick=()=>speak(w);const content=el('div',null);content.append(el('strong',w.word),el('small',w.meaning+' · '+w.note),el('code','你的答案：'+(r.input||'未作答')),el('small',isMeaningUnknown(w,saved.stats)?'意思不熟 · 待复习':''),sourceLinks(w));row.append(b,content);list.append(row)});master();updateAvailable()}
function startSelected(){const mode=document.querySelector('input[name="mode"]:checked').value;const label=(day?'Day '+day:'全部')+(mode==='wrong'?' · 错词未掌握':mode==='frequent'?' · 高频错词':mode==='meaning'?' · 意思不熟':'')+($('meaning-mode').checked?' · 中文拼写':' · 听写');start(limitRound(pick(getPool(),day,mode,saved.stats,$('shuffle').checked)),label,true,$('meaning-mode').checked,mode==='all')}
$('start').onclick=startSelected;
$('quick-start').onclick=startSelected;
$('error-type').onchange=()=>{if(!current||!saved.stats[current.id]?.wrong)return;saved.stats[current.id].errorType=$('error-type').value;if(graded&&results[position]?.id===current.id){results[position].errorType=$('error-type').value;saveSession(position+1)}else persist()};
$('play').onclick=()=>{if(current)speak(current)};
$('hint').onclick=()=>{if(!current)return;const box=$('hint-box');box.hidden=!box.hidden;box.textContent=box.hidden?'':current.meaning;$('hint').textContent=box.hidden?'显示中文提示':'隐藏提示'};
$('mark-meaning').onclick=()=>{if(!current)return;setMeaning(current,!isMeaningUnknown(current,saved.stats));if(graded&&results[position]?.id===current.id){results[position].meaningUnknown=isMeaningUnknown(current,saved.stats);saveSession(position+1)}renderMeaningFlag()};$('skip-sound').onclick=()=>grade(true,'sound');$('skip-spelling').onclick=()=>grade(true,'spelling');$('check').onclick=()=>grade();$('skip').onclick=()=>grade(true);$('next').onclick=next;$('answer').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();grade()}});
$('retry').onclick=()=>{const wrongIds=new Set(results.filter(r=>!r.ok||isMeaningUnknown({id:r.id},saved.stats)).map(r=>r.id));start(queue.filter(w=>wrongIds.has(w.id)),sessionRange+' · 错词重练',true,meaningMode)};$('again').onclick=()=>start([...queue],sessionRange,true,meaningMode);
function renderBank(){const f=$('search').value.trim().toLowerCase(),d=Number($('bank-day').value);const rows=$('bank-rows');rows.replaceChildren();const visible=words.filter(w=>(!d||w.day===d)&&(!f||[w.word,w.meaning,w.note,w.no,w.id,w.category].some(v=>String(v).toLowerCase().includes(f))));visible.forEach(w=>{const tr=el('tr',null);const td=el('td','Day '+w.day+' / '+w.no);const word=el('td',null);const line=el('div',null,{class:'wordline'});const audio=el('button','▶',{class:'mini-play','aria-label':'播放 '+w.word});audio.onclick=()=>speak(w);line.append(audio,el('strong',w.word));word.append(line,sourceLinks(w));if(!hasAudio(w))audio.disabled=true;const s=saved.stats[w.id];tr.append(td,word,el('td',w.meaning),el('td',[...(w.aliases||[]),w.note].filter(Boolean).join('；')||'—'),el('td',s?isMastered(w,saved.stats)?'已掌握':s.meaningUnknown?'意思不熟':'待复习':'未练',{class:s?isMastered(w,saved.stats)?'state-correct':'state-wrong':''}));rows.append(tr)});$('bank-count').textContent='显示 '+visible.length+' / '+words.length+' 词'}
$('search').oninput=renderBank;$('bank-day').onchange=renderBank;
// An independently browsable scene index grouped exactly as in the book.
const sceneIndex=sceneGroups(words);
$('scenes-day').value='1';
$('scenes-total').textContent='21 天 · '+sceneIndex.length+' 类 · '+words.length+' 词';
function setSceneDay(d){
 $('scenes-day').value=String(d);
 $('scenes-category').value='';
 renderSceneFilters();renderScenes();
}
function renderSceneFilters(){
 const d=Number($('scenes-day').value),sel=$('scenes-category'),selected=sel.value;
 const cats=[...new Set(sceneIndex.filter(g=>!d||g.day===d).map(g=>g.category))];
 sel.replaceChildren(el('option','全部细分类',{value:''}),...cats.map(c=>el('option',c,{value:c})));
 sel.value=cats.includes(selected)?selected:'';
 const dir=$('scenes-directory');
 dir.replaceChildren(...days.slice(1).map(i=>{
  const dayGroups=sceneIndex.filter(g=>g.day===i),n=dayGroups.reduce((total,g)=>total+g.words.length,0);
  const b=el('button',null,{type:'button',class:'scene-day'+(d===i?' selected':''),'aria-pressed':String(d===i),title:dayGroups.map(g=>g.category).join('、')});
  b.append(el('strong','Day '+i),el('span',dayNames[i]),el('small',n+' 词 · '+dayGroups.length+' 类'));
  b.onclick=()=>setSceneDay(i);return b;
 }));
}
function renderScenes(){
 const d=Number($('scenes-day').value),cat=$('scenes-category').value,q=$('scenes-search').value;
 const groups=sceneGroups(words,d,cat,q),n=groups.reduce((total,g)=>total+g.words.length,0),root=$('scenes-groups');
 $('scenes-summary').textContent=(d?'Day '+d+' · '+dayNames[d]:'全部21天')+' · '+groups.length+' 个原书细分类 · '+n+' 条词汇';
 root.replaceChildren();
 if(!n){root.append(el('p','没有匹配词汇，请更换场景或搜索词。',{class:'scene-empty'}));return}
 for(const g of groups){
  const card=el('section',null,{class:'scene-group'});
  const head=el('div',null,{class:'scene-group-head'});
  const caption=el('div',null);caption.append(el('small','DAY '+g.day+' · '+dayNames[g.day]),el('h3',g.category));
  head.append(caption,el('span',g.words.length+' 词',{class:'scene-group-count'}));
  const list=el('div',null,{class:'scene-word-list'});
  for(const w of g.words){
   const row=el('div',null,{class:'scene-word','data-word-id':w.id});
   const play=el('button','▶',{type:'button',class:'mini-play','aria-label':'播放 '+w.word});play.disabled=!hasAudio(w);play.onclick=()=>speak(w);
   const detail=el('div',null,{class:'scene-word-detail'});
   const english=el('div',null,{class:'scene-english'});english.append(el('span',String(w.no).padStart(2,'0'),{class:'scene-no'}),el('strong',w.word));
   detail.append(english,el('span',w.ipa||'—',{class:'ipa-text'}),el('span',w.meaning,{class:'scene-meaning'}));
   if(w.note)detail.append(el('small',w.note,{class:'scene-note'}));
   row.append(play,detail);list.append(row);
  }
  card.append(head,list);root.append(card);
 }
}
$('scenes-day').onchange=()=>setSceneDay(Number($('scenes-day').value));
$('scenes-category').onchange=renderScenes;
$('scenes-search').oninput=renderScenes;
renderSceneFilters();

function exportCsv(name,rows){const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const blob=new Blob(['\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});const a=el('a',null,{download:name,href:URL.createObjectURL(blob)});document.body.append(a);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);a.remove()}
$('csv').onclick=()=>exportCsv('雅思21天听力场景词.csv',[['Day','原书编号','单词','词性及中文','同义/易混'],...words.map(w=>[w.day,w.no,w.word,w.meaning,w.note])]);
$('download-progress').onclick=()=>exportCsv('雅思听写进度.csv',[['Day','原书编号','单词','练习次数','错词次数','最近答对'],...words.map(w=>{const s=saved.stats[w.id];return [w.day,w.no,w.word,s?.attempts||0,s?.wrong||0,s?s.lastCorrect?'是':'否':'未练']})]);
function renderDaily(){
 const date=$('daily-date').value||chinaDate(),groups=dailySummary(saved.dailyFirst,date,words);
 $('daily-text').value=dailyText(groups,date);
 $('daily-export').disabled=!groups.length;$('daily-copy').disabled=!groups.length;
 const total=groups.reduce((n,g)=>n+g.list.length,0);
 $('daily-status').textContent=groups.length?groups.length+' 个 Day · '+total+' 个已核实首次不熟悉词': '此日期暂无首次完成记录';
}
$('daily-date').onchange=renderDaily;
function exportDaily(date,statusId){
 const groups=dailySummary(saved.dailyFirst,date,words);
 if(!groups.length){$(statusId).textContent='今天暂无已完成的首次听写记录。';return;}
 const a=el('a',null,{download:'21天词汇复习_'+date+'.txt',href:URL.createObjectURL(new Blob(['\uFEFF'+dailyText(groups,date).replace(/\n/g,'\r\n')],{type:'text/plain;charset=utf-8'}))});
 document.body.append(a);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);a.remove();$(statusId).textContent='已生成 '+date+' 首次错题记录（原书清单格式）';
}
$('daily-export').onclick=()=>exportDaily($('daily-date').value||chinaDate(),'daily-status');
$('history-daily-export').onclick=()=>exportDaily(chinaDate(),'history-export-status');
$('daily-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('daily-text').value);$('daily-status').textContent='已复制，可直接粘贴'}catch{$('daily-text').focus();$('daily-text').select();$('daily-status').textContent='已选中文字，请按 Ctrl+C 复制'}};
function errorRows(){
 const d=Number($('errors-day').value),f=$('errors-search').value.trim().toLowerCase(),scope=$('errors-filter').value,include=$('legacy-toggle').checked,countFilter=$('errors-count-filter').value,sort=$('errors-sort').value;
 const wrongCount=w=>Number(saved.stats[w.id]?.wrong||0),matchesCount=w=>countFilter==='all'||(countFilter==='3+'?wrongCount(w)>=3:wrongCount(w)===Number(countFilter));
 const list=words.filter(w=>(!d||w.day===d)&&matchesCount(w)&&notebookHas(w,include)&&(scope==='all'||(scope==='first'&&(firstIds.has(w.id)||(include&&w.legacy)))||(scope==='pending'&&isPending(w,saved.stats,include))||(scope==='mastered'&&isMastered(w,saved.stats))||(scope==='meaning'&&isMeaningUnknown(w,saved.stats)))&&(!f||[w.word,w.meaning,w.no,w.id,w.category].some(v=>String(v).toLowerCase().includes(f))));
 if(sort==='wrong-desc')list.sort((a,b)=>wrongCount(b)-wrongCount(a)||a.day-b.day||a.no-b.no);else if(sort==='wrong-asc')list.sort((a,b)=>wrongCount(a)-wrongCount(b)||a.day-b.day||a.no-b.no);return list;
}
function renderErrors(){
 renderDaily();const include=$('legacy-toggle').checked,visible=errorRows(),rows=$('errors-rows');rows.replaceChildren();
 $('legacy-total').textContent=words.filter(w=>w.legacy).length;
 $('personal-total').textContent=words.filter(w=>saved.stats[w.id]?.wrong>0).length;
 $('pending-total').textContent=words.filter(w=>isPending(w,saved.stats,include)).length;
 $('meaning-total').textContent=words.filter(w=>isMeaningUnknown(w,saved.stats)).length;
 visible.forEach(w=>{
  const s=saved.stats[w.id],tr=el('tr',null),word=el('td',null),line=el('div',null,{class:'wordline'}),audio=el('button','▶',{class:'mini-play','aria-label':'播放 '+w.word});audio.disabled=!hasAudio(w);audio.onclick=()=>speak(w);line.append(audio,el('strong',w.word));word.append(line,sourceLinks(w));
  const source=el('td',null);source.append(el('div',w.legacy&&s?.wrong?'历史重点 · 本机错过':w.legacy?'历史重点词':s?.wrong?'本机新增错词':'词义标记'));if(firstIds.has(w.id))source.append(el('small','首次完成错词',{class:'first-tag'}));if(s?.errorType)source.append(el('small',errorTypes[s.errorType]||s.errorType));if(s?.meaningUnknown){source.append(el('small','意思不熟'));const clear=el('button','已记住意思',{class:'quiet meaning-clear',type:'button'});clear.onclick=()=>{setMeaning(w,false);renderErrors()};source.append(clear)}if(s?.lastWrongInput)source.append(el('small','最近错答：'+s.lastWrongInput));
  tr.append(el('td','Day '+w.day+' / '+w.no),word,el('td',w.meaning),source,el('td',s?.wrong?String(s.wrong):'—'),el('td',isMastered(w,saved.stats)?'已掌握':s?.meaningUnknown?'意思不熟':'待复习',{class:isMastered(w,saved.stats)?'state-correct':'state-wrong'}));rows.append(tr)
 });
 const audioCount=visible.filter(w=>hasAudio(w)).length;
 $('errors-count-status').textContent='显示 '+visible.length+' 条（包含已掌握的历史错词）；其中 '+audioCount+' 条可直接听写。'+(visible.length===0?' 暂无符合条件的错题。':'');
 $('errors-practice').disabled=!visible.some(w=>hasAudio(w)&&isPending(w,saved.stats,include));$('errors-repractice').disabled=!visible.some(hasAudio);
}
for(const id of ['errors-day','errors-filter','legacy-toggle','errors-count-filter','errors-sort'])$(id).onchange=renderErrors;
$('errors-search').oninput=renderErrors;
$('errors-practice').onclick=()=>{const q=errorRows().filter(w=>hasAudio(w)&&isPending(w,saved.stats,$('legacy-toggle').checked));const r=pick(q,0,'all',saved.stats,$('errors-shuffle').checked);start(limitRound(r),'错题本 · 听写',true,false)};
$('errors-repractice').onclick=()=>{const q=errorRows().filter(hasAudio);const r=pick(q,0,'all',saved.stats,$('errors-shuffle').checked);start(limitRound(r),'错题本 · 所筛选错词重练',true,false)};
$('errors-csv').onclick=()=>exportCsv('雅思听力错题本.csv',[['Day','原书编号','单词','中文','来源','实际错次数','最近错答','错因','意思不熟','首次完成错词','状态'],...errorRows().map(w=>{const x=saved.stats[w.id];return [w.day,w.no,w.word,w.meaning,w.legacy?'历史重点词':'本机新增',x?.wrong||0,x?.lastWrongInput||'',errorTypes[x?.errorType]||'',x?.meaningUnknown?'是':'否',firstIds.has(w.id)?'是':'否',isMastered(w,saved.stats)?'已掌握':'待复习']})]);
function renderHistoryReview(){
 const date=$('history-review-date').value||chinaDate(),groups=dailySummary(saved.dailyFirst,date,words),rows=$('history-review-rows');
 rows.replaceChildren();let total=0,uncertain=0;
 for(const g of groups){
  if(!g.errorsKnown){uncertain++;continue}
  for(const w of g.list){
   total++;const tr=el('tr',null),audioCell=el('td',null),phon=el('td',null);
   const button=el('button','▶ 播放',{class:'quiet word-review-play','aria-label':'播放 '+w.word});
   button.disabled=!hasAudio(w);button.onclick=()=>speak(w);audioCell.append(button,el('small',w.aiAudio?'Emma AI':'Cambridge UK',{class:'review-audio-source'}));
   phon.append(el('span',w.ipa||'—',{class:'ipa-text'}),el('small',w.ipaSource||'',{class:'review-ipa-source'}));
   tr.append(el('td','Day '+w.day+' / '+w.no),el('td',w.word,{class:'review-word'}),audioCell,phon,el('td',w.meaning));rows.append(tr);
  }
 }
 $('history-review-count').textContent=date+' · '+total+' 个已核实首次错词'+(uncertain?'；'+uncertain+' 个旧 Day 缺首次明细，未猜测':'')+(!groups.length?' · 暂无已完成的首次听写记录。':'');
 if(!total){const tr=el('tr',null);tr.append(el('td','此日暂无可核实的首次错词。',{colspan:'5',class:'sub'}));rows.append(tr)}
}
$('history-review-date').onchange=renderHistoryReview;
function renderHistory(){
 if(!$('history-review-date').value)$('history-review-date').value=chinaDate();renderHistoryReview();
 const rows=$('history-rows');rows.replaceChildren();
 $('history-empty').textContent='只显示各 Day 最早完成的首次听写（拼写）成绩；重练成绩仍保存在本设备，不影响此表。';
 $('history-empty').className='history-summary';
 for(const h of firstDaySummary(saved.dailyFirst,saved.history,words)){
  const tr=el('tr',null);tr.append(el('td','Day '+h.day),el('td',h.total===null?'—':h.ok+' / '+h.total),el('td',h.pct===null?'—':h.pct+'%'));rows.append(tr);
 }
}

master();updateAvailable();showResume();$('daily-date').value=chinaDate();renderDaily();persist();
