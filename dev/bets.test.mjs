import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {localServer} from './test-server.mjs'
const {post}=localServer(false)
test('ставка одна с устройства, её можно передвинуть, доли общие',async()=>{
 const a=randomUUID(),b=randomUUID(),bet=(sid,choice)=>post('bet',{choice},sid)
 assert.deepEqual(await bet(a,''),{yes:0,no:0,mine:null})
 assert.deepEqual(await bet(a,'yes'),{yes:1,no:0,mine:'yes'})
 assert.deepEqual(await bet(a,'yes'),{yes:1,no:0,mine:'yes'})
 assert.deepEqual(await bet(b,'no'),{yes:1,no:1,mine:'no'})
 assert.deepEqual(await bet(a,'no'),{yes:0,no:2,mine:'no'})
 assert.deepEqual(await bet(b,''),{yes:0,no:2,mine:'no'})
 assert.equal((await bet(a,'maybe')).error,'request')
 assert.equal((await bet('нет','yes')).error,'request')
})
