// Shared by the browser and the held-out evaluation. Minutes are zero-based.
const MPM = (() => {
  const metrics = [['Heart rate','bpm',4],['SpO₂','%',1],['Systolic BP','mmHg',5],['Respiration','/min',2]]
  const contexts = ['Postoperative recovery','Stable baseline','Treatment response']
  const scenarios = ['Expected course','Gradual shift','Abrupt shift','Sensor dropout']
  const population = [86,96,120,17]
  const effects = [[24,-2,10,5],[0,0,0,0],[30,-4,-18,7]]
  function simulate(seed, context, scenario) {
    let s=seed
    const rand=()=> ((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
    for(let i=0;i<8;i++) rand()
    const offset=[28,3,32,8].map(x=>x*(rand()-.5))
    const start=60+Math.floor(rand()*30), speed=60+rand()*70
    const amplitude=.65+rand()*.7
    let noise=0
    const rows=Array.from({length:181},(_,t)=>{
      noise=.7*noise+rand()-.5
      const shift=t<start?0:scenario===1?Math.min(1,(t-start)/40):scenario===2?1:0
      return population.map((v,j)=>{
        if(scenario===3 && t>=start && t<start+12 && j===1) return null
        const x=v+offset[j]+effects[context][j]*Math.exp(-t/speed)
          +shift*amplitude*[26,-6,-23,10][j]+metrics[j][2]*(rand()-.5+noise*(j===1?-.5:.5))
        return +Math.min(j===1?100:Infinity,x).toFixed(1)
      })
    })
    return {seed,context,scenario,rows,start}
  }
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
  // Learn context-specific changes relative to each training subject's first 20 minutes.
  function train(){
    const curves=contexts.map((_,c)=>{
      const subjects=Array.from({length:40},(_,i)=>simulate(1000+c*40+i,c,0).rows)
      const anchors=subjects.map(r=>metrics.map((_,j)=>mean(r.slice(0,20).map(x=>x[j]))))
      return subjects[0].map((_,t)=>metrics.map((_,j)=>mean(subjects.map((r,i)=>r[t][j]-anchors[i][j]))))
    })
    return curves
  }
  const curves=train()
  function assess(p,t,personal=true){
    if(t<20||t>=p.rows.length) throw RangeError('Insufficient history or invalid minute')
    const signals=metrics.map(([name,unit,scale],j)=>{
      const ref=personal?mean(p.rows.slice(0,20).map(r=>r[j])):population[j]
      const expected=k=>ref+(personal?curves[p.context][k][j]:0)
      const prior=p.rows.slice(t-10,t).map((r,i)=>r[j]===null?null:r[j]-expected(t-10+i)).filter(x=>x!==null)
      const base=expected(t), value=p.rows[t][j]
      const forecast=base+(prior.length>=5?.45*mean(prior):0)
      const score=value===null?null:Math.max(Math.abs(value-forecast),.75*Math.abs(value-base))/scale
      return {name,unit,value,base,forecast,score}
    })
    const valid=signals.filter(x=>x.score!==null).sort((a,b)=>b.score-a.score)
    return {signals,top:valid[0],partial:valid.length<4,score:valid[0]?.score??null}
  }
  return {simulate,assess,metrics,contexts,scenarios}
})()
if(typeof module!=='undefined') module.exports=MPM
