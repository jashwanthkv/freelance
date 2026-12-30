// Shared rule definitions and evaluator for both builders and the simulator.
// Input candles use epoch seconds and are already closed.
(() => {
  'use strict';
  if (window.StrategyRules) return;
const fmt = n => Number.isFinite(n) ? n.toLocaleString('en-IN',{maximumFractionDigits:3}) : '—';
const categories=['Market trend','Market structure','Support & resistance','Candlestick price action','Breakout & breakdown','Fair value gap','Order block','Liquidity','Volume','Range & consolidation','Multiple timeframes','Time & session','Advanced / composite']
const op={'>':(a,b)=>a>b,'≥':(a,b)=>a>=b,'<':(a,b)=>a<b,'≤':(a,b)=>a<=b,'=':(a,b)=>a===b}
const fields={open:'Open',high:'High',low:'Low',close:'Close',volume:'Volume',body:'Candle body',range:'High − low',strength:'Body strength %',upper:'Upper wick',lower:'Lower wick'}
const n=(label,v,min=0,max=1000000000,step='any')=>[label,v,min,max,step],choices=(label,v,opts)=>[label,v,opts],look=n('Previous candles',5,1,500,1),buf=n('Price buffer (₹)',0.2),side=choices('Direction','Up',['Up','Down']),mult=n('Volume multiplier',1.5,.01,100),level=n('Reference level (₹)',200,.01),pivot=n('Bars on each side',1,1,10,1),fieldsList=Object.keys(fields)
const templates={
 trend:[1,'Higher highs and lows',{side,pivot},'Compare the last two confirmed swing highs and lows. Each swing needs completed bars on both sides.'],
 structure:[2,'Break of structure',{side,pivot,buf},'The close must clear a confirmed swing point. The current bar cannot confirm its own swing.'],
 zone:[3,'Zone touch',{floor:n('Zone low (₹)',197),ceiling:n('Zone high (₹)',199)},'Test whether the completed candle intersects a trainer-defined zone.'],
 strong:[4,'Strong directional candle',{side,pct:n('Minimum body strength (%)',60,0,100)},'Compare the candle body with its high-to-low range.'],
 pin:[4,'Pin bar',{direction:choices('Long wick','Lower',['Lower','Upper']),long:n('Minimum long wick × body',2,.01),short:n('Maximum short wick × body',.5)},'Compare each wick with the candle body. The candle must have a body.'],
 doji:[4,'Doji',{pct:n('Maximum body strength (%)',10,0,100)},'Check for a small body relative to the candle range.'],
 break:[5,'Buffered price break',{side,look:n('Previous candles',1,1,500,1),buf},'Compare the close with the highest high or lowest low of the previous completed candles.'],
 gap:[6,'New fair value gap',{side,width:n('Minimum gap width (₹)',.25)},'Compare this bar with the bar two places earlier. This checks formation only. A later retest needs a saved zone.'],
 block:[7,'Order block overlap',{side,floor:n('Confirmed block low (₹)',194),ceiling:n('Confirmed block high (₹)',198),age:n('Bars since formation',2,1,500,1),expiry:n('Expiry in bars',8,1,500,1)},'Enter a previously confirmed block. This checks one later overlap and closing-price invalidation. Automatic block discovery is outside this demo.'],
 sweep:[8,'Liquidity sweep',{type:choices('Liquidity side','Above high',['Above high','Below low']),level,buf},'The wick must cross the level plus the buffer and the candle must close back inside.'],
 volume:[9,'Volume expansion',{look,mult},'The average excludes the candle being tested.'],
 quiet:[9,'Volume contraction',{look,mult:n('Volume multiplier',.8,.01,100)},'Volume must be below the prior average multiplied by your factor.'],
 width:[10,'Consolidation width',{look,pct:n('Maximum range width (%)',6,0,1000)},'Calculate (highest high − lowest low) ÷ lowest low × 100 for the previous bars.'],
 mtf:[11,'Aligned candle direction',{side,higher:choices('Higher timeframe','15 min',['15 min','30 min'])},'Compare the direction of the last fully closed higher-timeframe candle with the last five-minute candle at 09:45 IST.'],
 time:[12,'Session window',{start:choices('Start (IST)','09:30',['09:15','09:30','09:45','10:00','11:00','13:00']),end:choices('End (IST)','15:15',['09:30','09:45','10:00','12:00','14:00','15:15'])},'Check the signal time against the selected inclusive window on this simulated trading day.'],
 raw:[13,'Custom comparison',{left:choices('Current field','close',fieldsList),operator:choices('Comparison','>',Object.keys(op)),source:choices('Compare with','Previous candle',['Fixed value','Current candle','Previous candle','Prior average','Prior maximum','Prior minimum']),right:choices('Reference field','high',fieldsList),value:n('Fixed value',200,-1e9),look,scale:n('Multiply reference by',1,-1e6),add:n('Add to reference',.2,-1e6)},'Compare raw candle fields or derived values. Add more comparisons in this rule, or combine rules into groups in the strategy editor.']
}
function cond(kind,over={}){let params=Object.fromEntries(Object.entries(templates[kind][2]).map(([k,v])=>[k,v[1]]));return {kind,params:{...params,...over}}}
function rule(id,title,kind){return {id,title,category:templates[kind][0],description:'',revision:1,previous_id:null,state:'published',join:'AND',conditions:[cond(kind)]}}
const leaf=rule_id=>({rule_id,weight:1,required:false}),group=(type,...children)=>({type,children,minimum:2})
function initial(){return {rules:[rule(1,'Price breakout','break'),rule(2,'Volume expansion','volume'),rule(3,'Strong green candle','strong'),rule(4,'Pin bar','pin')],strategies:[],next:5}}
function makeStrategy(){return {title:'Breakout with confirmation',direction:'Buy',timeframe:'5 min',trigger:'Next candle open',quantity:10,stop:2,target:4,expiry:2,entry:group('AND',leaf(1),leaf(2),group('OR',leaf(3),leaf(4))),exit:null}}
function activeFields(c){
let d={...templates[c.kind][2]}
if(c.kind==='raw'){const p=c.params
if(p.source!=='Fixed value')delete d.value
else{delete d.right;delete d.add;delete d.scale}
if(!p.source.startsWith('Prior'))delete d.look}
return d}
function test(c,a,seconds){
const p=c.params,k=c.kind,b=a.at(-1),prior=a.slice(0,-1),up=p.side==='Up',N=p.look,win=prior.slice(-N),av=v=>v.reduce((s,x)=>s+x,0)/v.length,hi=Math.max(...win.map(x=>x.high)),lo=Math.min(...win.map(x=>x.low)),sign=up?'>':'<',threshold=up?hi+p.buf:lo-p.buf
const f=(ok,formula,detail)=>({ok,formula,detail}),wait=(s,formula='More data needed')=>f(null,formula,s),cmp=(x,o,y)=>op[o](+x.toFixed(8),+y.toFixed(8)),chs=(x,o,y,formula)=>f(cmp(x,o,y),formula,fmt(x)+' '+o+' '+fmt(y))
if(!b || ![b.open,b.high,b.low,b.close].every(Number.isFinite))return wait('Check high, low, open, close and volume.','Invalid candle')
for(const [id,d] of Object.entries(activeFields(c)))if(!Array.isArray(d[2])&&(!Number.isFinite(p[id])||p[id]<d[2]||p[id]>d[3]||(d[4]===1&&!Number.isInteger(p[id]))))return wait('Check '+d[0]+'.','Invalid input')
if((k!=='raw'||p.source.startsWith('Prior'))&&N>prior.length)return wait('Need '+N+' prior bars. Only '+prior.length+' available.','Waiting for completed bars')
if(['zone','block'].includes(k)&&p.floor>p.ceiling)return wait('Zone low must be at most zone high.','Invalid input')
if ((['volume','quiet'].includes(k) && [b,...win].some(x => !Number.isFinite(x.volume))) ||
    (k === 'raw' && (p.left === 'volume' && !Number.isFinite(b.volume)
       || p.source !== 'Fixed value' && p.right === 'volume' && (
          p.source === 'Current candle' ? !Number.isFinite(b.volume) :
          p.source === 'Previous candle' ? !Number.isFinite(prior.at(-1)?.volume) :
          win.some(x => !Number.isFinite(x.volume)))))) return wait('Volume is unavailable.');
if (k === 'raw' && p.source === 'Previous candle' && !prior.length) return wait('Need a previous candle.');
if (k === 'gap' && a.length < 3) return wait('Need three completed candles.');
switch(k){
case 'break':return chs(b.close,sign,threshold,'Close '+sign+' '+(up?'highest high':'lowest low')+' of prior '+N+' '+(up?'+':'−')+' ₹'+fmt(p.buf))
case 'volume':case 'quiet':{let m=av(win.map(x=>x.volume)),o=k==='volume'?'≥':'<',r=chs(b.volume,o,m*p.mult,'Volume '+o+' average of prior '+N+' volumes × '+fmt(p.mult));r.detail+=' · Average '+fmt(m);return r}
case 'strong':return f(b.range>0&&cmp(b.close,sign,b.open)&&cmp(b.strength,'≥',p.pct),'Close '+sign+' open AND body strength ≥ '+fmt(p.pct)+'%',fmt(b.close)+' '+sign+' '+fmt(b.open)+' · Body '+fmt(b.strength)+'% ≥ '+fmt(p.pct)+'%')
case 'pin':{const L=p.direction==='Lower',w=L?b.lower:b.upper,z=L?b.upper:b.lower
return f(b.body>0&&cmp(w,'≥',p.long*b.body)&&cmp(z,'≤',p.short*b.body),p.direction+' wick ≥ '+fmt(p.long)+' × body AND opposite wick ≤ '+fmt(p.short)+' × body','Long wick '+fmt(w)+' (min '+fmt(p.long*b.body)+') · Other wick '+fmt(z)+' (max '+fmt(p.short*b.body)+')'+(b.body?'':' · Zero body excluded'))}
case 'doji':return b.range?chs(b.strength,'≤',p.pct,'Body strength ≤ '+fmt(p.pct)+'%'):wait('No candle range')
case 'width':return chs((hi-lo)/lo*100,'≤',p.pct,'Previous '+N+' bars · range width ≤ '+fmt(p.pct)+'%')
case 'time': {
const closeTime = new Date((b.time + seconds + 19800) * 1000).toISOString().slice(11,16);
return p.start>=p.end?wait('End must follow start.','Invalid input'):f(p.start<=closeTime&&p.end>=closeTime,'Signal between '+p.start+' and '+p.end+' IST','Signal at '+closeTime+' IST')}
case 'sweep':{let high=p.type==='Above high';return f(high?b.high>p.level+p.buf&&b.close<p.level:b.low<p.level-p.buf&&b.close>p.level,(high?'High > ':'Low < ')+fmt(p.level+(high?p.buf:-p.buf))+' AND close '+(high?'<':'>')+' '+fmt(p.level),'Wick end '+fmt(high?b.high:b.low)+' · Close '+fmt(b.close))}
case 'zone':case 'block':{let touch=b.high>=p.floor&&b.low<=p.ceiling,on=k==='zone'||(p.age<=p.expiry&&(up?b.close>=p.floor:b.close<=p.ceiling));return f(touch&&on,'Candle overlaps '+fmt(p.floor)+' – '+fmt(p.ceiling)+(k==='block'?' AND block is valid':''),'Range '+fmt(b.low)+' – '+fmt(b.high)+(on?'':' · Expired or invalidated'))}
case 'mtf': {
const higher = parseInt(p.higher,10) * 60;
const count = higher / seconds;
if (!Number.isInteger(count) || count < 2) return wait('Select a shorter base timeframe.');
const anchor = Math.floor((b.time + 19800) / 86400) * 86400 - 19800 + (9 * 60 + 15) * 60;
const end = anchor + Math.floor((b.time + seconds - anchor) / higher) * higher;
const window = a.filter(bar => bar.time >= end - higher && bar.time < end);
if (window.length !== count || window.some((bar,i) => bar.time !== end - higher + i * seconds)) {
  return wait('Need a fully closed higher-timeframe candle.');
}
return f(cmp(window.at(-1).close,sign,window[0].open) && cmp(b.close,sign,b.open),
  p.higher+' and current candle aligned','Higher-timeframe open '+fmt(window[0].open)+' and close '+fmt(window.at(-1).close));
}
case 'gap':{let old=a.at(-3),gap=up?b.low-old.high:old.low-b.high;return f(gap>0&&cmp(gap,'≥',p.width),(up?'Low − high two bars ago':'Low two bars ago − high')+' ≥ '+fmt(p.width)+' with a positive gap','Difference '+fmt(gap))}
case 'trend':case 'structure':{
let m=p.pivot,H=[],L=[]
for(let i=m;i<prior.length-m;i++){let around=prior.slice(i-m,i+m+1).filter(x=>x!==prior[i]);if(around.every(o=>o.high<prior[i].high))H.push(prior[i].high);if(around.every(o=>o.low>prior[i].low))L.push(prior[i].low)}
if(k==='structure'){let s=up?H:L;if(!s.length)return wait('No confirmed swing '+(up?'high':'low')+' before the last bar. Try the Confirmed swings sample.','Close '+sign+' confirmed swing with buffer');return chs(b.close,sign,s.at(-1)+(up?p.buf:-p.buf),'Break of structure')}
if(H.length<2||L.length<2)return wait('Need two confirmed highs and two confirmed lows. Try the Confirmed swings sample.','Confirmed '+(up?'higher':'lower')+' highs and lows')
return f(cmp(H.at(-1),sign,H.at(-2))&&cmp(L.at(-1),sign,L.at(-2)),p.side+' trend','Swings confirmed')
}
case 'raw':{let right,meaning
const unit=f=>f==='volume'?'volume':f==='strength'?'percent':'price'
if(p.source!=='Fixed value'&&unit(p.left)!==unit(p.right))return wait('Use fields with matching units, or compare against a fixed value.','Invalid input')
if(p.source==='Fixed value'){right=p.value;meaning=fmt(p.value)}
else{let vs=win.map(x=>x[p.right]);right=({'Current candle':b[p.right],'Previous candle':prior.at(-1)[p.right],'Prior average':av(vs),'Prior maximum':Math.max(...vs),'Prior minimum':Math.min(...vs)})[p.source]*p.scale+p.add
meaning=p.source.toLowerCase()+(p.source.startsWith('Prior')?' ('+N+')':'')+' '+fields[p.right].toLowerCase()+(p.scale!==1?' × '+fmt(p.scale):'')+(p.add?' '+(p.add>0?'+ ':'− ')+fmt(Math.abs(p.add)):'')}
return chs(b[p.left],p.operator,right,fields[p.left]+' '+p.operator+' '+meaning)}
}}
function combine(type,rs){if(!rs.length||rs.some(x=>x.ok===null))return null;return type==='AND'?rs.every(x=>x.ok):rs.some(x=>x.ok)}
function ruleResult(r,a,seconds){let rows=r.conditions.map(c=>test(c,a,seconds));return {ok:combine(r.join,rows),rows,formula:rows.map(x=>x.formula).join(' '+r.join+' ')}}
function treeValue(g,find,a,seconds){
if('rule_id' in g){let r=find(g.rule_id);return r&&r.state==='published'?{...ruleResult(r,a,seconds),desc:r.title}:{ok:null,desc:'Missing published rule'}}
let items=g.children.map(child=>treeValue(child,find,a,seconds)),suffix='',ok=combine(g.type,items)
if(g.type==='SCORE'){
const pts=items.reduce((a,x,i)=>a+(x.ok?g.children[i].weight:0),0)
const missed=items.some((x,i)=>g.children[i].required&&!x.ok)
ok=ok===null?null:pts>=g.minimum&&!missed
suffix=' · '+pts+' / '+g.minimum+' required points'+(missed?' · mandatory rule missing':'')
}
let desc=g.type==='SCORE'?'Score ≥ '+g.minimum+' ['+items.map((x,i)=>x.desc+' × '+g.children[i].weight+(g.children[i].required?' required':'')).join(', ')+']':'('+items.map(x=>x.desc).join(' '+g.type+' ')+')'
return {desc,ok,items,suffix}}

function withDerived(candle) {
  const {open, high, low, close} = candle;
  const body = Math.abs(close - open);
  const range = high - low;
  return {...candle, body, range, strength: range > 0 ? body / range * 100 : 0,
    upper: high - Math.max(open,close), lower: Math.min(open,close) - low};
}

const storageKey = 'dda.strategy.studio.v1';
function readLibrary() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved?.strategies) && Array.isArray(saved.rules)) return saved;
  } catch {
    // The default library works when storage is unavailable.
  }
  return initial();
}

window.StrategyRules = {
  categories, fields, templates, cond, rule, leaf, group, initial, makeStrategy,
  activeFields, storageKey, readLibrary,
  evaluateRule(rule, candles, seconds = 300) {
    return ruleResult(rule, candles.map(withDerived), seconds);
  },
  evaluateTree(tree, rules, candles, seconds = 300) {
    const byId = new Map(rules.map(rule => [rule.id,rule]));
    return treeValue(tree,id => byId.get(Number(id)),candles.map(withDerived),seconds);
  }
};
})();
