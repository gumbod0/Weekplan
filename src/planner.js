function weekDates(start) {
  const first = new Date(start + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isFinite(+first) ||
      first.toISOString().slice(0, 10) !== start) return []
  return Array.from({length: 7}, (_, i) =>
    new Date(+first + i * 86400000).toISOString().slice(0, 10))
}

export function plan({start, hours, tasks}) {
  const dates = weekDates(start)
  if (!dates.length) throw Error('Проверьте начальную дату')
  const within = (n, min, max) => Number.isInteger(n) && n >= min && n <= max
  if (!Array.isArray(hours) || hours.length !== 7 || hours.some(h => !within(h, 0, 24)))
    throw Error('Укажите от 0 до 24 целых часов на каждый из семи дней')
  if (!Array.isArray(tasks)) throw Error('Нужен список задач')
  const days = hours.map((capacity, i) => ({
    date: dates[i],
    capacity, free: capacity, blocks: []
  }))
  const queue = tasks.map(({name, due, hours}, id) => {
    if (typeof name !== 'string' || !name.trim() || !within(due, 1, 7) || !within(hours, 1, 168))
      throw Error('Задача №' + (id + 1) + ' — нужны название, день сдачи (1–7) и часы (1–168)')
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
