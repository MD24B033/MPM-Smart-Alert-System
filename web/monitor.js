const B=Bedside, $=id=>document.getElementById(id)
const beds=B.patients.map((_,i)=>B.create(i))
const names=['ECG · HR','Pleth · SpO₂','Respiration','Arterial · SYS','Mean BP']
const fmt=v=>Number.isFinite(v)?v.toFixed(1):'—'
const minutes=t=>(t<0?'−':'')+String(Math.floor(Math.abs(t)/60)).padStart(2,'0')+':'+String(Math.abs(t)%60).padStart(2,'0')
let p=beds[0], playing=true, elapsed=0, last=performance.now()
const values=[], traces=[], phases=[0,0,0,0,0]
B.patients.forEach(([name])=>$('bed').add(new Option(name)))
B.labels.forEach((name,j)=>{
  $('signal').add(new Option(name))
  const row=document.createElement('div')
  row.className='trace'
  row.style.color=B.colors[j]
  row.innerHTML='<canvas aria-label="'+names[j]+' illustrative trace"></canvas><div><small>'+names[j]+'</small><b></b><small>'+B.units[j]+'</small></div>'
  $('waves').append(row)
  values.push(row.querySelector('b'))
  traces.push(row.querySelector('canvas'))
  const field=document.createElement('div')
  field.innerHTML='<span>'+name+' '+B.units[j]+'</span><label>Fixed<input type="number" step="0.1" min="0" max="'+(j===1?100:999)+'" id="f'+j+'"></label><label>± Tolerance<input type="number" min="0.1" max="999" step="0.1" id="w'+j+'"></label>'
  $('fields').append(field)
})
function surface(canvas){
  const ratio=window.devicePixelRatio||1
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
  }
  const ctx=canvas.getContext('2d')
  ctx.setTransform(ratio,0,0,ratio,0,0)
  ctx.clearRect(0,0,w,h)
  ctx.strokeStyle='#15303b';ctx.lineWidth=.6
  ctx.beginPath()
  for(let x=0;x<w;x+=w/12){ctx.moveTo(x,0);ctx.lineTo(x,h)}
  for(let y=h/4;y<h;y+=h/4){ctx.moveTo(0,y);ctx.lineTo(w,y)}
  ctx.stroke()
  return {ctx,w,h}
}
function pulse(j,u){
  const bell=(center,s)=>Math.exp(-(((u-center)/s)**2))
  if(j===0)return .12*bell(.13,.035)-.13*bell(.255,.015)+.86*bell(.28,.012)-.25*bell(.31,.017)+.24*bell(.53,.07)
  if(j===2)return .39*Math.sin(u*6.283-.6)+.06*Math.sin(u*12.566)
  if(j===4)return .07*Math.sin(u*6.283)+.22*Math.cos(u*1.57)
  const t=(u+.45)%1
  return (1-Math.exp(-t*32))*Math.exp(-t*4)*1.22+.14*Math.exp(-(((t-.36)/.055)**2))-.31
}
function drawWaves(dt){
  traces.forEach((canvas,j)=>{
    const {ctx,w,h}=surface(canvas)
    if(!w||p.now[j]===null)return
    const hz=j===2?p.now[2]/60:j===4?.18:p.now[0]/60
    phases[j]+=dt*hz
    ctx.strokeStyle=B.colors[j];ctx.lineWidth=1.6;ctx.beginPath()
    for(let x=0;x<w;x++){
      const phase=phases[j]-(1-x/w)*6*hz
      const u=j===4?phase:phase-Math.floor(phase)
      const v=pulse(j,u)
      ctx.lineTo(x,h*((j===0?.72:.55)-.73*v))
    }
    ctx.stroke()
  })
}
function historyChart(){
  const {ctx,w,h}=surface($('history'))
  const j=$('signal').selectedIndex
  const series=p.trend.map(f=>[f.readings[j].value,...f.readings[j].refs])
  const vals=series.flat().filter(Number.isFinite)
  const lo=Math.min(...vals)-.5,hi=Math.max(...vals)+.5
  ctx.font='11px system-ui';ctx.fillStyle='#b3c9d6'
  for(let k=0;k<3;k++)ctx.fillText(fmt(hi-(hi-lo)*k/2),6,13+(h-20)*k/2)
  const colors=['#f5f9ff','#d0a4ff','#66b9ff','#ffce75']
  for(const col of [1,2,3,0]){
    let active=false
    ctx.beginPath();ctx.strokeStyle=colors[col];ctx.lineWidth=col?1.7:2.2
    ctx.setLineDash([[],[8,4],[4,4],[]][col])
    series.forEach((r,i)=>{
      if(r[col]===null){active=false;return}
      const x=46+i*(w-60)/Math.max(1,series.length-1),y=10+(hi-r[col])*(h-20)/(hi-lo)
      if(active)ctx.lineTo(x,y)
      else {ctx.moveTo(x,y);ctx.lineTo(x+.5,y)}
      active=true
    })
    ctx.stroke()
  }
  $('span').textContent=minutes(p.trend[0].minute)+' — '+minutes(p.time)+' elapsed · '+B.units[j]+' · latest 180 minutes'
}
function render(){
  $('condition').textContent=p.settings.condition
  $('notes').textContent=p.settings.note
  $('notes').hidden=!p.settings.note
  $('course').value=p.mode
  $('source').textContent=p.settings.fixed.some(Number.isFinite)?'Fixed overrides active':'Fixed from initial history'
  $('state').textContent=playing?'● LIVE SIM':'Ⅱ PAUSED'
  $('pause').textContent=playing?'Pause':'Resume'
  $('refs').innerHTML=p.readings.map((r,j)=>{
    values[j].textContent=fmt(r.value)
    return '<tr><td style="color:'+B.colors[j]+'">'+B.labels[j]+'</td><td>'+fmt(r.value)+'</td>'+r.refs.map((v,k)=>
      '<td class="'+(r.flags[k]?'flag':'')+'">'+fmt(v)+'<small>'+(r.delta[k]>0?'+':'')+fmt(r.delta[k])+'</small></td>').join('')+'</tr>'
  }).join('')
  $('status').textContent=p.status?'Review · '+p.status:'No current deviation flags'
  $('status').className=p.status?'alert':''
  $('events').replaceChildren()
  for(const e of p.events){
    const row=document.createElement('div'),time=document.createElement('small')
    time.textContent=minutes(e.minute)
    row.append(time,e.message)
    $('events').append(row)
  }
  historyChart()
}
function fill(settings){
  $('diagnosis').value=settings.condition
  $('note').value=settings.note
  B.labels.forEach((_,j)=>{
    $('f'+j).value=settings.fixed[j]??''
    $('f'+j).placeholder=fmt(p.anchor[j])
    $('w'+j).value=settings.width[j]??''
    $('w'+j).placeholder=B.scales[j]
  })
}
$('settings').onclick=()=>{fill(p.settings);$('editor').showModal()}
$('clear').onclick=()=>fill(B.defaults(p.id))
$('cancel').onclick=()=>$('editor').close()
$('form').onsubmit=e=>{
  e.preventDefault()
  const numbers=prefix=>B.labels.map((_,j)=>$(prefix+j).value===''?null:$(prefix+j).valueAsNumber)
  B.configure(p,{condition:$('diagnosis').value.trim()||B.patients[p.id][1],note:$('note').value.trim(),fixed:numbers('f'),width:numbers('w')})
  $('editor').close();render()
}
$('bed').onchange=()=>{p=beds[$('bed').selectedIndex];elapsed=0;render()}
$('course').onchange=()=>{B.scenario(p,$('course').value);render()}
$('signal').onchange=historyChart
$('pause').onclick=()=>{playing=!playing;render()}
$('step').onclick=()=>{playing=false;elapsed=0;B.advance(p);render()}
$('restart').onclick=()=>{
  const settings=p.settings
  p=beds[p.id]=B.create(p.id)
  B.configure(p,settings);elapsed=0;render()
}
$('export').onclick=()=>{
  const lines=['minute,signal,observed,fixed,long_6h,short_20m,flag_fixed,flag_long,flag_short']
  for(const f of p.trend)f.readings.forEach((r,j)=>lines.push([f.minute,B.labels[j],r.value,...r.refs,...r.flags.map(Number)].join(',')))
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv;charset=utf-8'}))
  link.download='mpm-sim-'+(p.id+1)+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
window.addEventListener('resize',historyChart)
function frame(now){
  const dt=Math.min(1,(now-last)/1000)
  if(dt>=1/30){
    last=now
    if(playing){
      elapsed+=dt*Number($('speed').value)
      while(elapsed>=60){B.advance(p);elapsed-=60;render()}
    }
    $('clock').textContent=minutes(p.time)+':'+String(Math.floor(elapsed)).padStart(2,'0')
    drawWaves(playing?dt:0)
  }
  requestAnimationFrame(frame)
}
render()
requestAnimationFrame(frame)
