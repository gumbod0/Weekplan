import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {plan} from '../src/planner.js'

const read = path => readFileSync(path, 'utf8')
const {revision, input, output} = JSON.parse(read('dist/plan.json'))
assert.equal(revision, process.env.REVISION || 'local')
assert.deepEqual(input, JSON.parse(read(process.argv[2] || 'data/week.json')))
assert.deepEqual(output, plan(input))
const html = read('dist/index.html')
const [, code] = html.match(/<script>([\s\S]+?)<\/script>/)
new Script(code)
assert.ok(code.includes(JSON.stringify({input, revision}).replaceAll('<', '\\u003c')))
console.log('HTML и JSON соответствуют входным данным и версии', revision)
const counts = input.tasks.map(() => 0)
for (const [i, day] of output.days.entries()) {
  let left = input.hours[i]
  for (const block of day.blocks) {
    assert.ok(block.hours > 0 && i < input.tasks[block.id].due, 'Нарушен срок или длительность')
    left -= block.hours
    counts[block.id] += block.hours
  }
  assert.ok(left >= 0 && left === day.free, 'Нарушен лимит дня ' + (i+1))
}
for (const t of output.tasks) assert.equal(counts[t.id] + t.missing, input.tasks[t.id].hours)
console.log('Проверены сроки и баланс часов для задач:', counts.length)
