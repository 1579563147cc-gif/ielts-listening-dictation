import {dayNames,correct,pick,updateStat,score,isError,isPending,isMastered,markMeaningUnknown} from './quiz-core.js';
const $=id=>document.getElementById(id);
const words=await fetch('./words.json').then(r=>{if(!r.ok)throw Error('词库载入失败');return r.json()});
const KEY='ielts-listening-scene-v1';let saved={stats:{},history:[],active:null};try{const v=JSON.parse(localStorage.getItem(KEY)||'null');if(v&&v.stats&&Array.isArray(v.history))saved=v}catch{}
let day=0,queue=[],position=0,results=[],graded=false,current=null,voiceAudio=null,voiceToken=0,sessionRange='',meaningMode=false;
const available=words.filter(w=>w.cambridge?.clips?.length);
const el=(tag,txt,attrs={})=>{const x=document.createElement(tag);if(txt!==null)x.textContent=txt;for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);return x};
function persist(){try{localStorage.setItem(KEY,JSON.stringify(saved))}catch{$('setting-status').textContent='浏览器限制本地存储，本轮仍可继续。'}}
const days=[0,...Array.from({length:21},(_,i)=>i+1)];
const errorTypes={spelling:'拼写错误',sound:'辨音错误',unknown:'生词',meaning:'意思错误'};
function populateDays(id){const select=$(id);select.replaceChildren(...days.map(d=>el('option',d?'Day '+d+' · '+dayNames[d]:'全部21天',{value:String(d)})))}
for(const id of ['day-select','bank-day','errors-day'])populateDays(id);
function master(){const n=words.filter(w=>isMastered(w,saved.stats)).length;$('mastered').textContent=n+' / '+words.length;$('masterbar').style.width=(n/words.length*100)+'%';$('error-count').textContent=words.filter(w=>isPending(w,saved.stats)).length;renderDays()}
function renderDays(){const select=$('day-select');select.value=String(day);const ws=words.filter(w=>!day||w.day===day),n=ws.filter(w=>saved.stats[w.id]?.lastCorrect).length,a=ws.filter(w=>w.cambridge?.clips?.length).length;$('day-summary').textContent=(day?dayNames[day]:'共21天')+' · '+n+' / '+ws.length+' 已掌握 · '+a+' 条音频可听写'}
function getPool(){return $('meaning-mode').checked?words:available}
function limitRound(q){const size=Number($('round-size').value);return size>0?q.slice(0,size):q}
function updateAvailable(){const mode=document.querySelector('input[name="mode"]:checked').value;const count=pick(getPool(),day,mode,saved.stats).length;const total=pick(words,day,mode,saved.stats).length;$('setting-status').textContent='可练 '+count+' / '+total+' 条'+(!$('meaning-mode').checked&&count<total?' · '+(total-count)+' 条待补真人音频':'');$('start').disabled=count===0;$('quick-start').disabled=count===0}
$('day-select').onchange=()=>{day=Number($('day-select').value);renderDays();updateAvailable()};
$('meaning-mode').onchange=updateAvailable;
const exact=words.filter(w=>w.cambridge?.kind==='exact').length;
$('audio-coverage').textContent='已核实 '+available.length+'/'+words.length+' 条录音（完整 '+exact+'，分词 '+(available.length-exact)+'）。';
for(const radio of document.querySelectorAll('input[name="mode"]'))radio.addEventListener('change',updateAvailable);
$('rate').addEventListener('input',()=>{$('rate-label').textContent=Number($('rate').value).toFixed(2)+'×'});
function tab(name){audioStop();['practice','bank','errors','history'].forEach(t=>{$(t).hidden=t!==name;$('tab-'+t).classList.toggle('active',t===name);$('tab-'+t).setAttribute('aria-selected',String(t===name))});if(name==='bank')renderBank();if(name==='errors')renderErrors();if(name==='history')renderHistory()}
for(const t of ['practice','bank','errors','history'])$('tab-'+t).addEventListener('click',()=>tab(t));
function audioStop(){voiceToken++;if(voiceAudio){voiceAudio.pause();voiceAudio=null}}
function sourceLinks(word) {
 const wrapper = el('div', null, { class: 'source-label' });
 const externalLink = (label, href) => el('a', label, {
  class: 'source-link', href, target: '_blank', rel: 'noopener noreferrer',
 });
 const clips = word.cambridge?.clips || [];
 if (clips.length) {
  wrapper.append(document.createTextNode(word.cambridge.kind === 'components'
    ? '剑桥 UK 真人分词原声：' : '剑桥 UK 真人原声：'));
  for (const clip of clips) {
   wrapper.append(externalLink(clip.term, clip.source), document.createTextNode('  '));
  }
 } else {
  const cambridgeTerm = encodeURIComponent(word.word.toLowerCase().replace(/\s+/g, '-'));
  wrapper.append(document.createTextNode('暂无经核实的剑桥 UK 原声 · '),
    externalLink('剑桥词典检索', 'https://dictionary.cambridge.org/dictionary/english/' + cambridgeTerm));
 }
 const youdao = new URL('https://dict.youdao.com/result');
 youdao.searchParams.set('word', word.word);
 youdao.searchParams.set('lang', 'en');
 wrapper.append(document.createTextNode(' · '), externalLink('有道词典 · 英音对照', youdao.href));
 return wrapper;
}
function speak(word){
 audioStop();const token=voiceToken,clips=word.cambridge?.clips||[],statusEl=!$('bank').hidden?$('bank-audio-status'):!$('errors').hidden?$('errors-audio-status'):!$('history').hidden?$('history-audio-status'):$('audio-status');
 if(!clips.length){statusEl.textContent='该词暂未找到剑桥 UK 真人录音';return}
 function playOne(index){
  if(token!==voiceToken)return;
  if(index>=clips.length){statusEl.textContent='播放完毕 · 可重听';voiceAudio=null;return}
  const clip=clips[index],a=new Audio(clip.url);voiceAudio=a;
  a.playbackRate=Number($('rate').value);a.preload='auto';
  let failed=false;
  const fail=()=>{if(token===voiceToken&&!failed){failed=true;statusEl.textContent='剑桥音频未能加载，请再次点击播放；不会改用合成语音。'}};
  a.addEventListener('playing',()=>{if(token===voiceToken)statusEl.textContent=clips.length===1?'正在播放 · Cambridge UK 真人英音':'正在播放 · Cambridge UK 分词原声 ('+(index+1)+'/'+clips.length+')'},{once:true});
  a.addEventListener('ended',()=>{if(token===voiceToken){if(index+1<clips.length)setTimeout(()=>playOne(index+1),70);else playOne(index+1)}},{once:true});
  a.addEventListener('error',fail,{once:true});
  a.play().catch(fail);
 }
 statusEl.textContent='正在连接剑桥原声…';
 playOne(0);
}
function saveSession(nextPosition=position){saved.active={ids:queue.map(w=>w.id),position:nextPosition,results:results.slice(),range:sessionRange,day,mode:document.querySelector('input[name=mode]:checked').value,meaningMode,roundSize:$('round-size').value,shuffle:$('shuffle').checked,rate:$('rate').value};persist()}
function showResume(){const x=saved.active;$('resume').hidden=!(x&&Array.isArray(x.ids)&&x.ids.length&&x.position>=0);if(!$('resume').hidden)$('resume').textContent='继续上次练习 ('+Math.min(x.position,x.ids.length)+'/'+x.ids.length+')'}
$('resume').onclick=()=>{const x=saved.active;if(!x)return;queue=x.ids.map(id=>words.find(w=>w.id===id)).filter(Boolean);meaningMode=!!x.meaningMode;$('meaning-mode').checked=meaningMode;if(x.roundSize)$('round-size').value=x.roundSize;position=x.position;results=Array.isArray(x.results)?x.results:[];graded=false;sessionRange=x.range||'上次练习';day=x.day??(queue.every(w=>w.day===queue[0]?.day)?queue[0]?.day||0:0);if(x.mode){const modeRadio=document.querySelector('input[name=mode][value='+x.mode+']');if(modeRadio)modeRadio.checked=true}if(typeof x.shuffle==='boolean')$('shuffle').checked=x.shuffle;if(x.rate){$('rate').value=x.rate;$('rate-label').textContent=Number(x.rate).toFixed(2)+'×'}renderDays();updateAvailable();if(!queue.length){saved.active=null;persist();showResume();return}tab('practice');$('welcome').hidden=true;$('result').hidden=true;$('quiz').hidden=false;if(position>=queue.length)finish();else showQuestion(true)};
function start(q,range,autoPlay=true,useMeaning=$('meaning-mode').checked){meaningMode=useMeaning;if(!q.length){$('setting-status').textContent='这个范围暂时没有未掌握词。';return}audioStop();queue=q;position=0;results=[];graded=false;sessionRange=range;saveSession(0);tab('practice');$('welcome').hidden=true;$('result').hidden=true;$('quiz').hidden=false;showQuestion(autoPlay)}
function showQuestion(autoPlay=false){audioStop();current=queue[position];graded=false;updateMeaningButton();$('q-category').textContent='DAY '+current.day+' · '+current.category;$('q-heading').textContent=meaningMode?'看中文拼写':'听音拼写';$('q-num').textContent=(position+1)+' / '+queue.length;$('q-progress').style.width=(position/queue.length*100)+'%';$('answer').disabled=false;$('answer').value='';$('feedback').className='feedback';$('feedback').replaceChildren();$('hint-box').hidden=!meaningMode;$('hint-box').textContent=meaningMode?current.meaning:'';$('hint').textContent=meaningMode?'中文提示已开启':'显示中文提示';$('hint').disabled=meaningMode;$('error-type-row').hidden=true;$('error-type').value='';$('check').disabled=false;$('skip').disabled=false;$('next').hidden=true;$('play').disabled=!current.cambridge?.clips?.length||meaningMode;$('audio-status').textContent=meaningMode?'中文提示拼写 · 不计为纯听写':!current.cambridge?.clips?.length?'录音待补':current.cambridge.kind==='components'?'剑桥 UK 真人分词发音 · 可重听':'剑桥 UK 真人英音 · 可重听';updateScore();$('answer').focus();if(autoPlay&&!meaningMode)speak(current)}
function updateScore(){const s=score(results);$('s-correct').textContent=s.ok;$('s-wrong').textContent=s.wrong;$('s-pct').textContent=s.total?s.pct+'%':'—'}
function grade(skip=false){if(!current||graded)return;const input=$('answer').value.trim();if(!input&&!skip){$('feedback').textContent='请先输入你的答案，或点击不会跳过。';return}graded=true;const ok=!skip&&correct(current,input,meaningMode);results.push({id:current.id,input,ok,skip});saved.stats=updateStat(saved.stats,current.id,ok,new Date().toISOString(),input);if(!ok){$('error-type-row').hidden=false;$('error-type').value=saved.stats[current.id].errorType||''}saveSession(position+1);master();updateScore();$('q-progress').style.width=((position+1)/queue.length*100)+'%';$('answer').disabled=true;$('check').disabled=true;$('skip').disabled=true;$('next').hidden=false;$('next').textContent=position===queue.length-1?'查看结果':'下一题';const f=$('feedback');f.className='feedback '+(ok?'good':'bad');f.replaceChildren(el('strong',(ok?'正确！ ':'正确答案：')+current.word),el('small',[current.meaning,current.note,...(current.aliases||[]).map(a=>'别写：'+a)].filter(Boolean).join(' · ')),sourceLinks(current));$('next').focus()}
function next(){if(!graded)return;position++;if(position>=queue.length){finish();return}showQuestion(true)}
function finish(){audioStop();current=null;const s=score(results);saved.history.unshift({date:new Date().toISOString(),range:sessionRange,total:s.total,ok:s.ok,pct:s.pct});saved.history=saved.history.slice(0,100);saved.active=null;persist();$('quiz').hidden=true;$('result').hidden=false;$('q-category').textContent='回顾本轮';$('q-heading').textContent='听写结果';$('q-num').textContent=s.total+' / '+s.total;$('q-progress').style.width='100%';$('final-score').textContent=s.ok+' / '+s.total+' · '+s.pct+'%';$('final-caption').textContent=s.wrong?'本轮还有 '+s.wrong+' 个需要重练的词。':'本轮全部拼写正确！';$('retry').disabled=!s.wrong;const list=$('wrong-list');list.replaceChildren();results.filter(r=>!r.ok).forEach(r=>{const w=words.find(x=>x.id===r.id);const row=el('div',null,{class:'result-error'});const b=el('button','▶',{class:'mini-play','aria-label':'播放 '+w.word});b.onclick=()=>speak(w);const content=el('div',null);content.append(el('strong',w.word),el('small',w.meaning+' · '+w.note),el('code','你的答案：'+(r.input||'未作答')),sourceLinks(w));row.append(b,content);list.append(row)});master();updateAvailable()}
function startSelected(){const mode=document.querySelector('input[name="mode"]:checked').value;const label=(day?'Day '+day:'全部')+(mode==='wrong'?' · 错词未掌握':mode==='frequent'?' · 高频错词':'')+($('meaning-mode').checked?' · 中文拼写':' · 听写');start(limitRound(pick(getPool(),day,mode,saved.stats,$('shuffle').checked)),label)}
$('start').onclick=startSelected;
$('quick-start').onclick=startSelected;
function updateMeaningButton(){
 const marked=Boolean(saved.stats[current.id]?.meaningUnknown);
 const button=$('meaning-unknown');
 button.setAttribute('aria-pressed',String(marked));
 button.textContent=marked?'已标记 · 撤销':'不知道意思';
}
function setMeaning(word,unknown){
 saved.stats=markMeaningUnknown(saved.stats,word.id,unknown);
 persist();master();updateAvailable();
 if(current?.id===word.id)updateMeaningButton();
}
$('meaning-unknown').onclick=()=>{if(current)setMeaning(current,!saved.stats[current.id]?.meaningUnknown)};
$('error-type').onchange=()=>{if(!current||!saved.stats[current.id]?.wrong)return;saved.stats[current.id].errorType=$('error-type').value;persist()};
$('play').onclick=()=>{if(current)speak(current)};
$('hint').onclick=()=>{if(!current)return;const box=$('hint-box');box.hidden=!box.hidden;box.textContent=box.hidden?'':current.meaning;$('hint').textContent=box.hidden?'显示中文提示':'隐藏提示'};
$('check').onclick=()=>grade();$('skip').onclick=()=>grade(true);$('next').onclick=next;$('answer').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();grade()}});
$('retry').onclick=()=>{const wrongIds=new Set(results.filter(r=>!r.ok).map(r=>r.id));start(queue.filter(w=>wrongIds.has(w.id)),sessionRange+' · 错词重练',true,meaningMode)};$('again').onclick=()=>start([...queue],sessionRange,true,meaningMode);
function renderBank(){const f=$('search').value.trim().toLowerCase(),d=Number($('bank-day').value);const rows=$('bank-rows');rows.replaceChildren();const visible=words.filter(w=>(!d||w.day===d)&&(!f||[w.word,w.meaning,w.note,w.no,w.id,w.category].some(v=>String(v).toLowerCase().includes(f))));visible.forEach(w=>{const tr=el('tr',null);const td=el('td','Day '+w.day+' / '+w.no);const word=el('td',null);const line=el('div',null,{class:'wordline'});const audio=el('button','▶',{class:'mini-play','aria-label':'播放 '+w.word});audio.onclick=()=>speak(w);line.append(audio,el('strong',w.word));word.append(line,sourceLinks(w));if(!w.cambridge?.clips?.length)audio.disabled=true;const s=saved.stats[w.id];tr.append(td,word,el('td',w.meaning),el('td',[...(w.aliases||[]),w.note].filter(Boolean).join('；')||'—'),el('td',s?.meaningUnknown?'不知道意思':isMastered(w,saved.stats)?'已掌握':s?.attempts?'待复习':'未练',{class:isMastered(w,saved.stats)?'state-correct':s?.meaningUnknown||s?.attempts?'state-wrong':''}));rows.append(tr)});$('bank-count').textContent='显示 '+visible.length+' / '+words.length+' 词'}
$('search').oninput=renderBank;$('bank-day').onchange=renderBank;
function exportCsv(name,rows){const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const blob=new Blob(['\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});const a=el('a',null,{download:name,href:URL.createObjectURL(blob)});document.body.append(a);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);a.remove()}
$('csv').onclick=()=>exportCsv('雅思21天听力场景词.csv',[['Day','原书编号','单词','词性及中文','同义/易混'],...words.map(w=>[w.day,w.no,w.word,w.meaning,w.note])]);
$('download-progress').onclick=()=>exportCsv('雅思听写进度.csv',[['Day','原书编号','单词','练习次数','错词次数','最近答对'],...words.map(w=>{const s=saved.stats[w.id];return [w.day,w.no,w.word,s?.attempts||0,s?.wrong||0,s?s.lastCorrect?'是':'否':'未练']})]);
function errorRows(){
 const d=Number($('errors-day').value),f=$('errors-search').value.trim().toLowerCase(),scope=$('errors-filter').value,include=$('legacy-toggle').checked;
 return words.filter(w=>(!d||w.day===d)&&isError(w,saved.stats,include)&&(scope==='all'||(scope==='pending'&&isPending(w,saved.stats,include))||(scope==='mastered'&&isMastered(w,saved.stats))||(scope==='meaning'&&saved.stats[w.id]?.meaningUnknown))&&(!f||[w.word,w.meaning,w.no,w.id,w.category].some(v=>String(v).toLowerCase().includes(f))));
}
function renderErrors(){
 const include=$('legacy-toggle').checked,visible=errorRows(),rows=$('errors-rows');rows.replaceChildren();
 $('legacy-total').textContent=words.filter(w=>w.legacy).length;
 $('personal-total').textContent=words.filter(w=>saved.stats[w.id]?.wrong>0||saved.stats[w.id]?.meaningUnknown).length;
 $('pending-total').textContent=words.filter(w=>isPending(w,saved.stats,include)).length;
 visible.forEach(w=>{
  const s=saved.stats[w.id],tr=el('tr',null),word=el('td',null),line=el('div',null,{class:'wordline'}),audio=el('button','▶',{class:'mini-play','aria-label':'播放 '+w.word});audio.disabled=!w.cambridge?.clips?.length;audio.onclick=()=>speak(w);line.append(audio,el('strong',w.word));word.append(line,sourceLinks(w));
  const source=el('td',null);source.append(el('div',w.legacy&&s?.wrong?'历史重点 · 本机错过':w.legacy?'历史重点词':'本机新增'));if(s?.meaningUnknown){
   const understood=el('button','已懂意思',{class:'quiet'});
   understood.onclick=()=>{setMeaning(w,false);renderErrors()};
   source.append(el('small','不知道意思'),understood);
  }
  if(s?.errorType)source.append(el('small',errorTypes[s.errorType]||s.errorType));if(s?.lastWrongInput)source.append(el('small','最近错答：'+s.lastWrongInput));
  tr.append(el('td','Day '+w.day+' / '+w.no),word,el('td',w.meaning),source,el('td',s?.wrong?String(s.wrong):'—'),el('td',isMastered(w,saved.stats)?'已掌握':'待复习',{class:isMastered(w,saved.stats)?'state-correct':'state-wrong'}));rows.append(tr)
 });
 const audioCount=visible.filter(w=>w.cambridge?.clips?.length).length;
 $('errors-count-status').textContent='显示 '+visible.length+' 条；其中 '+audioCount+' 条可直接听写。'+(visible.length===0?' 暂无符合条件的错题。':'');
 $('errors-practice').disabled=!visible.some(w=>w.cambridge?.clips?.length&&isPending(w,saved.stats));
}
for(const id of ['errors-day','errors-filter','legacy-toggle'])$(id).onchange=renderErrors;
$('errors-search').oninput=renderErrors;
$('errors-practice').onclick=()=>{const q=errorRows().filter(w=>w.cambridge?.clips?.length&&isPending(w,saved.stats));const r=pick(q,0,'all',saved.stats,$('errors-shuffle').checked);start(limitRound(r),'错题本 · 听写',true,false)};
$('errors-csv').onclick=()=>exportCsv('雅思听力错题本.csv',[['Day','原书编号','单词','中文','来源','实际错次数','最近错答','错因','状态'],...errorRows().map(w=>{const x=saved.stats[w.id];return [w.day,w.no,w.word,w.meaning,w.legacy?'历史重点词':'本机新增',x?.wrong||0,x?.lastWrongInput||'',[errorTypes[x?.errorType],x?.meaningUnknown?'不知道意思':''].filter(Boolean).join(' · '),isMastered(w,saved.stats)?'已掌握':'待复习']})]);
function renderHistory(){const rows=$('history-rows');rows.replaceChildren();$('history-empty').textContent=saved.history.length?'':'完成第一轮听写后，成绩会显示在这里。';$('history-empty').className='history-summary';saved.history.forEach(h=>{const tr=el('tr',null);tr.append(el('td',new Date(h.date).toLocaleString('zh-CN')),el('td',h.range),el('td',h.ok+' / '+h.total),el('td',h.pct+'%'));rows.append(tr)});const top=$('top-errors');top.replaceChildren();const list=words.filter(w=>saved.stats[w.id]?.wrong).sort((a,b)=>saved.stats[b.id].wrong-saved.stats[a.id].wrong).slice(0,15);if(list.length){top.append(el('h3','高频错词'));list.forEach(w=>{const row=el('div',null,{class:'result-error'});const b=el('button','▶',{class:'mini-play','aria-label':'播放 '+w.word});b.onclick=()=>speak(w);const d=el('div',null);d.append(el('strong',w.word),el('small',w.meaning));row.append(b,d,el('b','错 '+saved.stats[w.id].wrong+' 次'));top.append(row)})}}
master();updateAvailable();showResume();
