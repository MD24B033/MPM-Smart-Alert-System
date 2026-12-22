// Synthetic research monitor. Values are demonstration settings, not treatment targets.
const Bedside = (() => {
  const labels = ['HR','SpO₂','RR','SYS','MAP']
  const units = ['bpm','%','/min','mmHg','mmHg']
  const colors = ['#75e6a8','#5cd9fa','#ffdb83','#ff9389','#c0a6ff']
  const patients = [
    ['SIM 01','Cardiac surgery recovery',[97,97,19,119,83]],
    ['SIM 02','General observation',[75,98,15,125,88]],
    ['SIM 03','Other postoperative care',[87,96,17,112,79]]
  ]
  const scales=[10,3,5,12,9]
  const round=v=>Math.round(v*10)/10
  function mean(rows,j){
    const vals=rows.map(row=>row[j]).filter(Number.isFinite)
    return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null
  }
  function references(p,j){
    return [p.settings.fixed[j]??p.anchor[j],mean(p.history,j),mean(p.history.slice(-20),j)]
  }
  function assess(p,j){
    const value=p.now[j], refs=references(p,j)
    const delta=refs.map(ref=>Number.isFinite(value)&&Number.isFinite(ref)?value-ref:null)
    const flags=delta.map((d,i)=>d!==null&&Math.abs(d)>=(i===0?p.settings.width[j]??scales[j]:scales[j]))
    return {value,refs,delta,flags}
  }
  function sample(p,t){
    const drift=[22,-7,10,-25,-19]
    const change=p.mode==='step'?1:p.mode==='drift'?Math.min(1,(t-p.since)/50):0
    return patients[p.id][2].map((base,j)=>{
      if(j===1&&p.mode==='gap')return null
      const wave=.19*Math.sin(t*.51+j)+.14*Math.sin(t*.083+j*3+p.id)
      const result=base+wave*scales[j]+change*drift[j]
      return round(Math.min(j===1?100:Infinity,result))
    })
  }
  function defaults(id){
    return {condition:patients[id][1],note:'',fixed:labels.map(()=>null),width:labels.map(()=>null)}
  }
  function create(id){
    const p={id,settings:defaults(id),time:0,history:[],mode:'steady',since:0,events:[],trend:[]}
    for(let t=-540;t<-180;t++)p.history.push(sample(p,t))
    p.anchor=labels.map((_,j)=>mean(p.history.slice(0,20),j))
    p.time=-180
    p.now=sample(p,p.time)
    update(p)
    while(p.time<0)advance(p)
    p.events=[]
    p.status=undefined
    update(p)
    return p
  }
  function log(p,message){
    p.events.unshift({minute:p.time,message})
    p.events.length=Math.min(40,p.events.length)
  }
  function update(p){
    const readings=labels.map((_,j)=>assess(p,j))
    const last=p.trend.at(-1)
    const frame={minute:p.time,readings}
    if(last?.minute===p.time)p.trend.pop()
    p.trend.push(frame)
    if(p.trend.length>181)p.trend.shift()
    const signature=readings.map((r,j)=>{
      if(r.value===null)return labels[j]+' signal missing'
      const active=['fixed','6 h','20 min'].filter((_,k)=>r.flags[k])
      return active.length?labels[j]+' ('+active.join(', ')+')':''
    }).filter(Boolean).join(' · ')
    if(signature!==p.status)log(p,signature||'No current deviation flags')
    p.status=signature
    p.readings=readings
  }
  function advance(p){
    p.history.push(p.now)
    p.history.shift()
    p.time++
    p.now=sample(p,p.time)
    update(p)
  }
  function scenario(p,mode){
    p.mode=mode
    p.since=p.time
    p.now=sample(p,p.time)
    log(p,'Scenario changed to '+mode)
    update(p)
  }
  function configure(p,settings){
    p.settings=settings
    log(p,'Reference settings updated')
    update(p)
  }
  return {patients,labels,units,colors,scales,create,defaults,configure,scenario,advance,assess}
})()
if(typeof module!=='undefined')module.exports=Bedside
