/**
 * Team Tasks: a small task tracker with eight seeded bugs, listed in ../SEEDED.md (never served).
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

let tasks = [
  { id: 1, title: 'Write the release notes', due: '2026-03-09', priority: 'High', done: false },
  {
    id: 2,
    title: 'Review the onboarding flow',
    due: '2026-03-10',
    priority: 'Medium',
    done: false,
  },
  { id: 3, title: 'Book the team offsite', due: '2026-03-02', priority: 'Low', done: true },
  { id: 4, title: 'Fix the login timeout', due: '2026-03-15', priority: 'High', done: false },
]
let nextId = 5
// T1: counted once, then only on additions.
let openCount = tasks.filter((t) => !t.done).length
let filter = 'all'
let sortBy = 'created'
let editing = null
let confirming = null

const view = document.getElementById('view')
const esc = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const shortDate = (iso) => {
  const [, m, d] = iso.split('-')
  return `${Number(d)} ${MONTHS[Number(m) - 1]}`
}

function visible() {
  // T2: "done" falls through to every task.
  let list = filter === 'open' ? tasks.filter((t) => !t.done) : tasks
  // T4: sorts the shown text, not the date.
  if (sortBy === 'due')
    list = list.toSorted((a, b) => shortDate(a.due).localeCompare(shortDate(b.due)))
  return list
}

function row(t) {
  if (editing === t.id)
    return `<li><label class="title">Edit title <input id="edit-title" value="${esc(t.title)}" /></label>
      <button type="button" data-save="${t.id}">Save</button></li>`
  const name = esc(t.title)
  return `<li class="${t.done ? 'done' : ''}">
    <input type="checkbox" id="done-${t.id}" data-toggle="${t.id}" ${t.done ? 'checked' : ''} />
    <label for="done-${t.id}" class="title">${name}</label>
    <span class="due">Due ${shortDate(t.due)}</span>
    <span class="priority" data-level="${t.priority}">${t.priority}</span>
    <button type="button" data-edit="${t.id}">Edit<span class="sr"> ${name}</span></button>
    <button type="button" data-delete="${t.id}">Delete<span class="sr"> ${name}</span></button>
  </li>`
}

function dialog() {
  if (confirming === null) return ''
  return `<div role="dialog" aria-modal="true" aria-labelledby="confirm-title">
    <h2 id="confirm-title">Delete this task?</h2>
    <p>${esc(tasks.find((t) => t.id === confirming)?.title ?? '')}</p>
    <button type="button" id="cancel-delete">Cancel</button>
    <button type="button" id="confirm-delete">Delete</button>
  </div>`
}

function renderTasks() {
  view.innerHTML = `
    <form id="add">
      <label>Title <input id="title" /></label>
      <label>Due <input id="due" type="date" value="2026-03-20" /></label>
      <label>Priority <select id="priority"><option>Low</option><option selected>Medium</option><option>High</option></select></label>
      <button type="submit">Add task</button>
    </form>
    <div class="toolbar">
      <span id="count">${openCount} open</span>
      <label>Show <select id="filter">
        <option value="all" ${filter === 'all' ? 'selected' : ''}>All</option>
        <option value="open" ${filter === 'open' ? 'selected' : ''}>Open</option>
        <option value="done" ${filter === 'done' ? 'selected' : ''}>Done</option>
      </select></label>
      <label>Sort <select id="sort">
        <option value="created" ${sortBy === 'created' ? 'selected' : ''}>By creation</option>
        <option value="due" ${sortBy === 'due' ? 'selected' : ''}>By due date</option>
      </select></label>
    </div>
    <ul aria-label="Tasks">${visible().map(row).join('')}</ul>
    ${dialog()}`
}

async function renderArchive() {
  view.innerHTML = '<h2>Archive</h2><p>Loading…</p>'
  let archived = []
  try {
    const response = await fetch('/data/archive.json')
    if (response.ok) archived = await response.json()
  } catch {
    archived = []
  }
  // T6: a failed load reads as an empty archive.
  view.innerHTML = archived.length
    ? `<h2>Archive</h2><ul>${archived.map((t) => `<li>${esc(t.title)}</li>`).join('')}</ul>`
    : '<h2>Archive</h2><p>No archived tasks.</p>'
}

function showTab(tab) {
  for (const b of document.querySelectorAll('[data-tab]'))
    b.toggleAttribute('aria-current', b.dataset.tab === tab)
  if (tab === 'archive') void renderArchive()
  else renderTasks()
}

view.addEventListener('submit', (e) => {
  e.preventDefault()
  // T3: no check that the title has any text.
  tasks.push({
    id: nextId++,
    title: document.getElementById('title').value.trim(),
    due: document.getElementById('due').value || '2026-03-20',
    priority: document.getElementById('priority').value,
    done: false,
  })
  openCount += 1
  renderTasks()
})

view.addEventListener('change', (e) => {
  const t = e.target
  if (t.dataset.toggle) {
    const task = tasks.find((x) => x.id === Number(t.dataset.toggle))
    if (task) task.done = t.checked
  } else if (t.id === 'filter') filter = t.value
  else if (t.id === 'sort') sortBy = t.value
  else return
  renderTasks()
})

view.addEventListener('click', (e) => {
  const t = e.target.closest('button')
  if (!t) return
  if (t.dataset.edit) editing = Number(t.dataset.edit)
  else if (t.dataset.save) {
    const task = tasks.find((x) => x.id === Number(t.dataset.save))
    if (task) task.title = document.getElementById('edit-title').value.trim() || task.title
    editing = null
  } else if (t.dataset.delete) confirming = Number(t.dataset.delete)
  else if (t.id === 'confirm-delete' || t.id === 'cancel-delete') {
    // T5: both buttons delete.
    tasks = tasks.filter((x) => x.id !== confirming)
    confirming = null
  } else return
  renderTasks()
})

view.addEventListener('keydown', (e) => {
  // T8: Enter leaves edit mode without saving.
  if (e.target.id === 'edit-title' && e.key === 'Enter') {
    editing = null
    renderTasks()
  }
})

document.querySelector('nav').addEventListener('click', (e) => {
  const tab = e.target.closest('[data-tab]')?.dataset.tab
  if (tab) showTab(tab)
})
document.getElementById('settings-button').addEventListener('click', () => {
  const panel = document.getElementById('settings')
  panel.hidden = !panel.hidden
})
document.getElementById('compact').addEventListener('change', (e) => {
  view.classList.toggle('compact', e.target.checked)
})

renderTasks()
