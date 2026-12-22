const el=id=>document.getElementById(id)
function options(id,values){values.forEach(v=>el(id).add(new Option(v)))}
options('patient',['SIM 001','SIM 002','SIM 003','SIM 004'])
options('context',MPM.contexts)
options('scenario',MPM.scenarios)
el('scenario').selectedIndex=1
let selected=0,historyData,timer
const index=id=>el(id).selectedIndex
function load(){
  stop()
  const p=MPM.simulate(201+index('patient'),index('context'),index('scenario'))
  historyData=p.rows.slice(20).map((_,i)=>MPM.assess(p,i+20,!index('mode')))
  render()
}
const fmt=x=>x===null?'—':x.toFixed(1)
MPM.metrics.forEach((_,i)=>{
  const b=document.createElement('button')
  b.onclick=()=>{selected=i;render()}
  el('cards').append(b)
})
function render(){
  const t=+el('time').value, a=historyData[t-20]
  el('clock').textContent=t+' / 180 min'
  a.signals.forEach(({name,value,unit,forecast},i)=>{
    const b=el('cards').children[i]
    b.className=i===selected?'active':''
    b.setAttribute('aria-pressed',i===selected)
    b.innerHTML='<small>'+name+'</small><br><strong>'+fmt(value)+'</strong> '+unit+'<br><small>Forecast '+fmt(forecast)+'</small>'
  })
  const data=historyData.slice(0,t-19).map(x=>x.signals[selected])
  el('title').textContent=data[0].name+' · '+data[0].unit
  const values=data.flatMap(d=>[d.value,d.forecast,d.base]).filter(x=>x!==null)
  const low=Math.floor(Math.min(...values))-1,high=Math.ceil(Math.max(...values))+1
  const y=v=>195-170*(v-low)/(high-low),x=i=>52+865*i/Math.max(1,data.length-1)
  let svg=''
  for(let i=0;i<=4;i++){
    const v=low+(high-low)*i/4
    svg+='<path stroke="#e1eaec" d="M50 '+y(v)+'h870"/><text x="3" y="'+(y(v)+5)+'">'+fmt(v)+'</text>'
  }
  for(let i=0;i<data.length;i+=Math.max(1,Math.ceil(data.length/8)))svg+='<text x="'+(x(i)-10)+'" y="223">'+(20+i)+'m</text>'
  for(const [key,color,dash] of [['base','#526575','2 5'],['forecast','#7951ad','7 5'],['value','#007b73','none']]){
    let pen='M',path=''
    data.forEach((d,i)=>{
      if(d[key]===null){pen='M';return}
      path+=pen+x(i)+' '+y(d[key]);pen='L'
      if(i===data.length-1)svg+='<circle fill="'+color+'" cx="'+x(i)+'" cy="'+y(d[key])+'" r="4"/>'
    })
    svg+='<path fill="none" stroke="'+color+'" stroke-width="2.6" stroke-dasharray="'+dash+'" d="'+path+'"/>'
  }
  document.querySelector('svg').innerHTML='<g fill="#516776" font-size="13">'+svg+'</g>'
  el('summary').textContent=(a.partial?'Incomplete data · SpO₂ unavailable. ':'')+(a.score>=3?'Research flag':'Below research threshold')+' · Score '+a.score.toFixed(2)+' · Largest deviation in '+a.top.name+' ('+fmt(a.top.value)+' observed vs '+fmt(a.top.forecast)+' forecast, reference '+fmt(a.top.base)+').'
  el('note').textContent='Selected reference at minute '+t+' · '+fmt(data.at(-1).base)+' '+data[0].unit
}
function stop(){clearInterval(timer);timer=null;el('play').textContent='▶ Play'}
el('play').onclick=()=>{
  if(timer)return stop()
  if(+el('time').value===180)el('time').value=20
  el('play').textContent='Ⅱ Pause'
  timer=setInterval(()=>{el('time').stepUp();render();if(+el('time').value===180)stop()},250)
}
el('reset').onclick=()=>{stop();el('time').value=20;render()}
el('time').oninput=render
for(const id of ['patient','context','scenario','mode'])el(id).onchange=load
el('export').onclick=()=>{
  const rows=['patient,context,scenario,mode,minute,signal,unit,value,forecast,reference,deviation']
  historyData.slice(0,+el('time').value-19).forEach((a,i)=>a.signals.forEach(s=>rows.push(['patient','context','scenario','mode'].map(id=>el(id).value).concat(i+20,s.name,s.unit,s.value,s.forecast,s.base,s.score).join(','))))
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}))
  link.download='synthetic-replay.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
load()
