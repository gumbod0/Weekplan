function weekDates(start) {
  // Все семь дат должны помещаться в формат ГГГГ-ММ-ДД.
  if (typeof start !== 'string' || start < '0001-01-01' || start > '9999-12-25') return []
  const first = new Date(start + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isFinite(+first) ||
      first.toISOString().slice(0, 10) !== start) return []
  return Array.from({length: 7}, (_, i) =>
    new Date(+first + i * 86400000).toISOString().slice(0, 10))
}

function invalid(field, message) {
  throw Object.assign(new Error(message), {field})
}

export function parsePlan(text) {
  let input
  try { input = JSON.parse(text)?.input }
  catch { throw Error('Некорректный JSON') }
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw Error('В файле нет раздела input с данными недели')
  // Проверяем всю неделю до замены формы. Сохранённые итоги могут устареть.
  plan(input)
  const {start, hours, tasks} = input
  return {start, hours, tasks: tasks.map(({name, due, hours}) => ({name, due, hours}))}
}

export function plan({start, hours, tasks}) {
  const dates = weekDates(start)
  if (!dates.length) invalid('start', 'Укажите дату начала недели с 01.01.0001 по 25.12.9999')
  const within = (n, min, max) => Number.isInteger(n) && n >= min && n <= max
  if (!Array.isArray(hours) || hours.length !== 7)
    throw Error('Укажите лимиты часов для семи дней')
  const dayIndex = hours.findIndex(h => !within(h, 0, 24))
  if (dayIndex !== -1)
    invalid('day-' + dayIndex, 'День ' + (dayIndex + 1) + ' — укажите целое число часов от 0 до 24')
  if (!Array.isArray(tasks)) throw Error('Нужен список задач')
  const days = hours.map((capacity, i) => ({
    date: dates[i],
    capacity, free: capacity, blocks: []
  }))
  const queue = tasks.map((task, id) => {
    const {name, due, hours} = task ?? {}
    const label = 'Задача №' + (id + 1) + ' — '
    if (typeof name !== 'string' || !name.trim())
      invalid('name-' + id, label + 'введите название')
    if (!within(due, 1, 7))
      invalid('due-' + id, label + 'выберите день сдачи от 1 до 7')
    if (!within(hours, 1, 168))
      invalid('hours-' + id, label + 'укажите целое число часов от 1 до 168')
    return {id, name: name.trim(), due, hours, missing: hours}
  }).sort((a,b) => a.due - b.due)

  // Все задачи доступны сразу. При равном сроке сохраняем порядок ввода.
  for (const task of queue) {
    for (let i = 0; i < task.due && task.missing; i++) {
      const day = days[i]
      const used = Math.min(task.missing, day.free)
      if (!used) continue
      day.blocks.push({id: task.id, name: task.name, hours: used})
      day.free -= used
      task.missing -= used
    }
  }
  const total = queue.reduce((sum,t) => sum + t.hours, 0)
  const missing = queue.reduce((sum,t) => sum + t.missing, 0)
  const free = days.reduce((sum, day) => sum + day.free, 0)
  return {days, tasks: queue, total, scheduled: total - missing, missing, free}
}
