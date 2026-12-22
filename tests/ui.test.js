// Minimal DOM smoke test for the replay controls
const assert=require('node:assert/strict')
global.MPM=require('../web/engine')
global.Option=class{constructor(value){this.value=value}}
const nodes={}
function element(){
  return {children:[],selectedIndex:0,value:112,add(){},append(child){this.children.push(child)},setAttribute(){}}
}
const get=id=>nodes[id]??=element()
global.document={getElementById:get,createElement:element,querySelector:get}
require('../web/app')
assert.equal(get('cards').children.length,4)
assert.match(get('svg').innerHTML,/path/)
get('cards').children[1].onclick()
assert.match(get('title').textContent,/SpO/)
get('scenario').selectedIndex=3
get('time').value=90
get('scenario').onchange()
assert.match(get('summary').textContent,/Incomplete/)
get('mode').selectedIndex=1
get('mode').onchange()
get('reset').onclick()
assert.equal(get('time').value,20)
console.log('Replay controls passed')
