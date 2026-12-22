// Run after forecast.py to exercise the real local report.
const assert=require('node:assert/strict')
global.window={}
require('../icu-data/forecast.js')
const {records,keys,scores,horizon}=window.study
const totals=Object.fromEntries(Object.keys(scores).map(k=>[k,keys.map(()=>0)]))
let count=0
for(const r of records){
  const source=require('../icu-data/'+r.id+'.json')
  r.times.forEach((t,i)=>{
    count++
    keys.forEach((key,j)=>{
      assert.equal(r.actual[i][j],source.channels[key][t+horizon])
      assert.equal(r.forecasts['Last value'][i][j],source.channels[key][t])
      for(const [name,values] of Object.entries(r.forecasts)){
        totals[name][j]+=Math.abs(values[i][j]-r.actual[i][j])
      }
    })
  })
}
for(const name of Object.keys(scores))keys.forEach((_,j)=>{
  assert.ok(Math.abs(totals[name][j]/count-scores[name][j])<.000056)
})
const elements={}
global.Option=class{constructor(value){this.value=value}}
function get(id){
  return elements[id]??={list:[],selectedIndex:0,replaceChildren(){this.list=[]},add(opt){this.list.push(opt.value)},
    get value(){return this.list.length?this.list[this.selectedIndex]:this.raw||0},
    set value(v){this.raw=v}}
}
let csv
global.document={getElementById:get,createElement:()=>({click(){}})}
URL.createObjectURL=blob=>{csv=blob;return 'blob:mock'}
require('../web/study')
assert.equal(get('content').hidden,false)
for(let i=0;i<records.length;i++){
  get('case').selectedIndex=i
  get('cursor').value=records[i].times.length-1
  for(let j=0;j<keys.length;j++){
    get('metric').selectedIndex=j
    for(let k=0;k<Object.keys(scores).length;k++){
      get('method').selectedIndex=k
      get('method').onchange()
      assert.ok(!get('chart').innerHTML.includes('NaN'))
      assert.equal(get('actual').textContent,records[i].actual.at(-1)[j].toFixed(2))
      if(!get('nextChange').disabled){
        get('nextChange').onclick()
        assert.match(get('changeDetail').textContent,/Outside recent range/)
        get('cursor').value=records[i].times.length-1
      }
    }
  }
}
get('csv').onclick()
csv.text().then(text=>{
  assert.equal(text.split('\n').length,count*keys.length+1)
  console.log(count,'origins verified, dashboard selectors and export passed')
})
