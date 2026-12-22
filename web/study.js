if (window.study) {
  const {records, scores, horizon} = window.study
  const $ = id => document.getElementById(id)
  const names = ['Heart rate','SpO₂','Respiration','Systolic BP','Mean BP']
  const units = ['bpm','%','breaths/min','mmHg','mmHg']
  const models = Object.keys(scores)
  const notes = [
    'Last value repeats the most recent observation.',
    'Rolling mean averages the last 20 observations.',
    'Global GRU uses a common reference learned from the other recordings.',
    'Personal GRU centers each signal on its own recent mean and predicts the offset from that mean.',
    'Change GRU uses the same centered history to predict a change from the latest reading.'
  ]
  const options = (id,labels) => labels.forEach(v => $(id).add(new Option(v)))
  options('case',records.map(r=>r.id))
  options('method',models)
  options('metric',names)
  $('method').selectedIndex = models.indexOf('Personal GRU')
  const slider = $('cursor')
  const fmt = x => x.toFixed(2)
  let timer
  let queue=[]
  function refreshQueue(){
    const r=records[$('case').selectedIndex], j=$('metric').selectedIndex
    queue=[]
    let previous=-Infinity
    r.times.forEach((t,i)=>{
      const diff=Math.abs(r.actual[i][j]-r.forecasts['Last value'][i][j])
      if(diff>r.recent[i][j]){
        if(t!==previous+1)queue.push(i)
        previous=t
      }
    })
    $('changes').replaceChildren()
    options('changes',['Select an episode',...queue.map(i=>'Minute '+(r.times[i]+horizon)+' · '+fmt(r.forecasts['Last value'][i][j])+' → '+fmt(r.actual[i][j])+' '+units[j])])
    $('changeSummary').textContent=queue.length+' review episodes for '+names[j]+' in '+r.id+'. Flags use observations only and stay the same across methods.'
    $('nextChange').disabled=$('changes').disabled=!queue.length
  }
  $('changes').onchange=()=>{
    if($('changes').selectedIndex===0)return
    stopReplay()
    slider.value=queue[$('changes').selectedIndex-1]
    render()
  }
  $('nextChange').onclick=()=>{
    stopReplay()
    slider.value=queue.find(i=>i>Number(slider.value))??queue[0]
    render()
  }
  function stopReplay(){
    clearInterval(timer)
    timer=null
    $('play').textContent='Play'
  }
  function render(){
    const r=records[$('case').selectedIndex]
    const j=$('metric').selectedIndex, name=$('method').value
    slider.max=r.times.length-1
    const i=Number(slider.value)
    const actual=r.actual.map(row=>row[j]), forecast=r.forecasts[name].map(row=>row[j])
    const last=r.forecasts['Last value'][i][j]
    const diff=Math.abs(actual[i]-last), limit=r.recent[i][j]
    $('changes').selectedIndex=queue.indexOf(i)+1
    $('changeDetail').textContent='Minute '+(r.times[i]+horizon)+' · Absolute change '+fmt(diff)+' '+units[j]+' · Previous maximum '+fmt(limit)+' · '+(diff>limit?'Outside recent range':'Within recent range')
    $('latest').textContent=fmt(last)
    $('prediction').textContent=fmt(forecast[i])
    $('actual').textContent=fmt(actual[i])
    $('error').textContent=fmt(Math.abs(actual[i]-forecast[i]))
    $('minute').textContent='Minute '+r.times[i]+' → '+(r.times[i]+horizon)
    $('unit').textContent=names[j]+' ('+units[j]+') · target minute'
    $('explain').textContent=notes[$('method').selectedIndex]
    const mae=actual.reduce((sum,v,k)=>sum+Math.abs(forecast[k]-v),0)/actual.length
    $('detail').textContent='This recording · '+actual.length+' forecasts · mean absolute error '+fmt(mae)+' '+units[j]
    const lo=Math.min(...actual,...forecast)-.25, hi=Math.max(...actual,...forecast)+.25
    const x=k=>65+882*(r.times[k]-r.times[0])/Math.max(1,r.times.at(-1)-r.times[0])
    const y=v=>185-165*(v-lo)/(hi-lo)
    let svg=''
    for(let n=0;n<=4;n++){
      const v=lo+(hi-lo)*n/4, k=Math.round(n*(actual.length-1)/4)
      svg+='<path stroke="#dce8eb" d="M65 '+y(v)+'h882"/><text x="4" y="'+(y(v)+4)+'">'+fmt(v)+'</text><text text-anchor="middle" x="'+x(k)+'" y="212">'+(r.times[k]+horizon)+'</text>'
    }
    svg+='<path stroke="#395867" d="M'+x(i)+' 10v181"/>'
    for(const [values,color,dash] of [[actual,'#00796e','none'],[forecast,'#7e52be','7 4']]){
      const path=values.map((v,k)=>(k&&r.times[k]===r.times[k-1]+1?'L':'M')+x(k)+' '+y(v)).join('')
      svg+='<path fill="none" stroke="'+color+'" stroke-width="2.5" stroke-dasharray="'+dash+'" d="'+path+'"/><circle fill="'+color+'" cx="'+x(i)+'" cy="'+y(values[i])+'" r="5"/>'
    }
    $('chart').innerHTML='<g font-size="13" fill="#496775">'+svg+'</g>'
  }
  for(const id of ['case','method','metric']) $(id).onchange=()=>{stopReplay();refreshQueue();render()}
  slider.oninput=render
  $('play').onclick=()=>{
    if(timer)return stopReplay()
    if(slider.value===slider.max)slider.value=0
    $('play').textContent='Pause'
    timer=setInterval(()=>{slider.stepUp();render();if(slider.value===slider.max)stopReplay()},300)
  }
  const count=records.reduce((n,r)=>n+r.times.length,0)
  $('scope').textContent=count+' forecast times across '+records.length+' held-out recordings. Errors use each signal’s units. SpO₂ errors are percentage points.'
  const minima=names.map((_,j)=>Math.min(...models.map(m=>scores[m][j])))
  $('scores').innerHTML='<tr><th>Method</th>'+names.map(n=>'<th>'+n+'</th>').join('')+'</tr>'+models.map(m=>'<tr><td>'+m+'</td>'+scores[m].map((v,j)=>'<td class="'+(v===minima[j]?'best':'')+'">'+v.toFixed(3)+'</td>').join('')+'</tr>').join('')
  const wins=minima.filter((v,j)=>v===scores['Last value'][j]).length
  $('finding').textContent='Repeating the last reading matched or beat every other method on '+wins+' of '+names.length+' measurements.'
  $('csv').onclick=()=>{
    const lines=['record,origin_min,target_min,signal,actual,prior_max_change,outside_range,'+models.join(',')]
    for(const r of records) r.times.forEach((t,i)=>window.study.keys.forEach((k,j)=>{
      const changed=Math.abs(r.actual[i][j]-r.forecasts['Last value'][i][j])>r.recent[i][j]
      lines.push([r.id.replace(/[^a-z0-9_]/gi,''),t,t+horizon,k,r.actual[i][j],r.recent[i][j],Number(changed),...models.map(m=>r.forecasts[m][i][j])].join(','))
    }))
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv'}))
    a.download='mpm-forecasts.csv'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  refreshQueue()
  render()
  $('empty').hidden=true
  $('content').hidden=false
}
