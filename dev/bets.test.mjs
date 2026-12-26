import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {localServer} from './test-server.mjs'
const {post,admin}=localServer(false)
test('ставка одна с устройства, ученик видит только доли, преподаватель видит число голосов',async()=>{
 const a=randomUUID(),b=randomUUID(),bet=(sid,choice)=>post('bet',{choice},sid)
 const bets=async()=>(await(await admin('/api/admin?data=1')).json()).bets
 assert.deepEqual(await bet(a,''),{choice:null})
 assert.deepEqual(await bet(a,'yes'),{choice:'yes',percent:100})
 assert.deepEqual(await bet(a,'yes'),{choice:'yes',percent:100})
 assert.deepEqual(await bet(randomUUID(),''),{choice:null})
 assert.deepEqual(await bet(b,'no'),{choice:'no',percent:50})
 assert.deepEqual(await bets(),{yes:1,no:1,mine:null})
 assert.deepEqual(await bet(a,'no'),{choice:'no',percent:0})
 assert.deepEqual(await bets(),{yes:0,no:2,mine:null})
 assert.equal((await bet(a,'maybe')).error,'request')
 assert.equal((await bet('нет','yes')).error,'request')
})
