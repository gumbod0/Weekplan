import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {plan} from '../src/planner.js'

const read = path => readFileSync(path, 'utf8')
const input = JSON.parse(read(process.argv[2] || 'data/week.json'))
const revision = process.env.REVISION || 'local'
const output = plan(input)
const seed = JSON.stringify({input, revision}).replaceAll('<', '\\u003c')
const html = read('src/page.html')
  .replace('/*PLANNER*/', () => read('src/planner.js').replace('export function plan', 'function plan'))
  .replace('/*SEED*/', () => seed)
mkdirSync('dist', {recursive:true})
writeFileSync('dist/index.html', html)
writeFileSync('dist/plan.json', JSON.stringify({revision, input, output}, null, 2))
console.log(revision, input.start, 'Запланировано', output.scheduled, 'из', output.total, 'ч. Дефицит', output.missing, 'ч.')
