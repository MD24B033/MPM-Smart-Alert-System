const {simulate,assess}=require('../web/engine')
const assert=require('node:assert/strict')
const p=simulate(201,0,1)
assert.deepEqual(p,simulate(201,0,1))
const before=assess(p,100)
p.rows[100][0]+=50
p.rows.splice(101)
assert.equal(assess(p,100).signals[0].forecast,before.signals[0].forecast)
assert.equal(assess(p,100).signals[0].base,before.signals[0].base)
assert.throws(()=>assess(p,19))
const gap=simulate(202,1,3)
assert.equal(assess(gap,gap.start).signals[1].score,null)
assert.ok(assess(gap,gap.start+11).partial)
assert.ok(!assess(gap,gap.start+12).partial)
for(const personal of [false,true]){
  let falseMinutes=0,normal=0,hits=0,events=0,delay=0
  for(let i=0;i<300;i++){
    const scenario=Math.floor(i/3)%4
    const patient=simulate(3000+i,i%3,scenario)
    const event=scenario===1||scenario===2
    let first=null
    for(let t=20;t<=180;t++){
      const a=assess(patient,t,personal)
      assert.ok(Number.isFinite(a.score))
      if(!event||t<patient.start){
        normal++
        if(a.score>=3)falseMinutes++
      }else if(a.score>=3 && first===null)first=t-patient.start
    }
    if(event){events++;if(first!==null){hits++;delay+=first}}
  }
  console.log({personal,falseMinutes,normal,hits,events,meanDelay:delay/hits})
}
