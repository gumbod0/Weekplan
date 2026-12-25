import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

import {plan, parsePlan} from '../src/planner.js'

const sample = JSON.parse(readFileSync(new URL('../data/week.json', import.meta.url), 'utf8'))

const task = (name,due,hours) => ({name,due,hours})
const base = {start:'2028-02-28', hours:[1,2,0,1,1,1,1], tasks:[]}

test('Импорт сохраняет порядок ввода и игнорирует старые итоги',()=>{
  const input = {...base,tasks:[task('Б',7,2),task('А',2,3)]}
  const restored = parsePlan(JSON.stringify({input,output:{scheduled:999},revision:'old'}))
  assert.deepEqual(restored,input)
  assert.equal(plan(restored).scheduled,5)
  assert.deepEqual(parsePlan(JSON.stringify({input:base})),base)
})
test('Импорт отклоняет повреждённый файл и ошибки внутри недели',()=>{
  assert.throws(()=>parsePlan('{'),/JSON/)
  for(const text of ['null','{}','{"input":[]}',JSON.stringify(sample)])
    assert.throws(()=>parsePlan(text),/input/)
  for(const patch of [{start:'2027-02-29'}, {hours:[2]}, {tasks:[null]},
    {tasks:[task('А',1,1),task('Б',8,3)]}])
    assert.throws(()=>parsePlan(JSON.stringify({input:{...base,...patch}})),/дату|часов|Задача/)
})
test('Демо — поздние часы не закрывают ранний дефицит',()=>{
  const result = plan(sample)
  assert.equal(result.scheduled,12)
  assert.equal(result.missing,1)
  assert.equal(result.free,2)
  assert.equal(result.tasks[0].name,'Дискретная математика')
})
test('Срочное задание идёт первым и может закончиться в день сдачи',()=>{
  const result=plan({...base,tasks:[task('Б',7,2),task('А',2,3)]})
  assert.deepEqual(result.days.slice(0,2).map(d=>d.blocks[0].name),['А','А'])
  assert.equal(result.missing,0)
  assert.equal(result.days[2].blocks.length,0)
})
test('Равные сроки и одинаковые названия сохраняют порядок ввода',()=>{
  const result=plan({...base,tasks:[task('А',1,1),task('А',1,1)]})
  assert.deepEqual(result.tasks.map(t=>t.missing),[0,1])
})
test('Високосный год и пустая неделя',()=>{
  const result=plan(base)
  assert.equal(result.days[1].date,'2028-02-29')
  assert.equal(result.days[2].date,'2028-03-01')
  assert.equal(result.total,0)
  assert.equal(result.free,7)
})
test('Если все часы заняты, остаток равен нулю даже при дефиците',()=>{
  const result=plan({...base,tasks:[task('А',7,8)]})
  assert.equal(result.free,0)
  assert.equal(result.missing,1)
})
test('Ошибки при неверной дате, длительности или сроке',()=>{
  for(const patch of [{start:'2027-02-29'},{hours:[1]}, {hours:Array(7).fill(-1)},
    {tasks:[task(' ',1,2)]},{tasks:[task('А',8,2)]},{tasks:[task('А',2,0.5)]}])
    assert.throws(()=>plan({...base,...patch}),/дату|часов|Задача/)
})
test('Ошибка указывает на конкретное поле в порядке ввода',()=>{
  const first = task('А',7,1)
  for(const [patch,field,message] of [
    [{hours:[1,2,NaN,0,0,0,0]},'day-2',/День 3.*0 до 24/],
    [{tasks:[first,task(' ',1,2)]},'name-1',/№2.*название/],
    [{tasks:[first,task('Б',0,2)]},'due-1',/№2.*день сдачи/],
    [{tasks:[first,task('Б',1,1.5)]},'hours-1',/№2.*1 до 168/]
  ]) assert.throws(()=>plan({...base,...patch}),{field,message})
})
test('Каждая дата недели должна иметь четырёхзначный год',()=>{
  assert.equal(plan({...base,start:'9999-12-25'}).days[6].date,'9999-12-31')
  for(const start of ['0000-01-01','9999-12-26',''])
    assert.throws(()=>plan({...base,start}),{field:'start'})
})
test('Смена года и високосные столетия не сдвигают календарь',()=>{
  for(const [start,next] of [
    ['2027-12-31','2028-01-01'],
    ['2000-02-28','2000-02-29'],
    ['2100-02-28','2100-03-01']
  ]) assert.equal(plan({...base,start}).days[1].date,next)
  assert.throws(()=>plan({...base,start:'2100-02-29'}),{field:'start'})
})
test('168 часов заполняют неделю ровно по 24 часа в день',()=>{
  const input={...base,hours:Array(7).fill(24),tasks:[task('А',7,168)]}
  const result=plan(parsePlan(JSON.stringify({input})))
  assert.deepEqual(result.days.map(d=>d.blocks.map(b=>b.hours)),Array.from({length:7},()=>[24]))
  assert.equal(result.scheduled,168)
  assert.equal(result.missing,0)
  assert.equal(result.free,0)
})
test('Импорт отклоняет превышение лимитов и числа в виде строк',()=>{
  for(const [patch,field] of [
    [{hours:[0,0,0,0,0,0,25]},'day-6'],
    [{hours:['0',0,0,0,0,0,0]},'day-0'],
    [{tasks:[task('А',7,169)]},'hours-0'],
    [{tasks:[task('А','7',1)]},'due-0'],
    [{tasks:[task('А',1,'1')]},'hours-0']
  ]) assert.throws(()=>parsePlan(JSON.stringify({input:{...base,...patch}})),{field})
})
test('128 вариантов доступности — баланс времени, сроки и сохранность входа',()=>{
  for(let mask=0;mask<128;mask++){
    const input={...base,hours:base.hours.map((_,i)=>mask>>i&1),
      tasks:[task('А',6,3),task('Б',3,2),task('В',7,1)]}
    const copy=structuredClone(input)
    const result=plan(input)
    // К каждому сроку считаем всю требуемую работу и весь доступный ресурс.
    // Поздние часы не могут уменьшить уже возникшую нехватку.
    let available=0, minimumMissing=0
    input.hours.forEach((hours,i)=>{
      available+=hours
      const required=input.tasks.filter(t=>t.due<=i+1).reduce((sum,t)=>sum+t.hours,0)
      minimumMissing=Math.max(minimumMissing,required-available)
    })
    assert.equal(result.missing,minimumMissing,'Лимиты по дням: '+input.hours.join(', '))
    assert.equal(result.scheduled,input.tasks.reduce((sum,t)=>sum+t.hours,0)-minimumMissing)
    const used=[0,0,0]
    result.days.forEach((day,i)=>{
      let sum=0
      for(const b of day.blocks){
        assert.ok(i<input.tasks[b.id].due && b.hours>0)
        used[b.id]+=b.hours
        sum+=b.hours
      }
      assert.ok(day.free>=0)
      assert.equal(sum+day.free,input.hours[i])
    })
    for(const t of result.tasks) assert.equal(used[t.id]+t.missing,input.tasks[t.id].hours)
    assert.equal(result.scheduled + result.free, input.hours.reduce((a,b)=>a+b,0))
    assert.deepEqual(input,copy)
  }
})

