// The tracker's page: signs in, lists projects, draws the board and the issue detail, all
// through the JSON API and without reloading. Everything people typed is set as text
// (textContent, Option), never as HTML; comments alone get their marks from marks.js.

const $ = (sel) => document.querySelector(sel)
const NEXT = { todo: 'doing', doing: 'review', review: 'done' }
const BACK = { done: 'review', review: 'doing', doing: 'todo' }
const state = { user: null, projects: [], projectId: '', issues: [], open: null }

async function api(method, path, body) {
  const r = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  })
  const data = r.status === 204 ? null : await r.json().catch(() => null)
  if (!r.ok) throw Object.assign(new Error(data?.error ?? `error ${r.status}`), { status: r.status })
  return data
}

const showError = (where, error) => ($(where).textContent = error ? error.message : '')

function showSignedIn(signedIn) {
  $('#signed-out').hidden = signedIn
  $('#signed-in').hidden = !signedIn
}

async function enter(user) {
  state.user = user
  $('#user-name').textContent = user.name
  showSignedIn(true)
  await loadProjects()
}

async function loadProjects(select) {
  state.projects = await api('GET', '/api/projects')
  const s = $('#project')
  s.replaceChildren(...state.projects.map((p) => new Option(`${p.name} (${p.key})`, p.id)))
  const keep = select ?? (state.projects.some((p) => p.id === state.projectId) ? state.projectId : state.projects[0]?.id ?? '')
  state.projectId = keep
  s.value = keep
  await loadIssues()
}

async function loadIssues() {
  closeDetail()
  state.issues = state.projectId ? (await api('GET', `/api/projects/${state.projectId}/issues?sort=created&limit=100`)).items : []
  drawBoard()
}

function drawBoard() {
  const filter = $('#filter').value.toLowerCase()
  for (const column of document.querySelectorAll('.board [data-status]')) {
    const cards = state.issues.filter((i) => i.status === column.dataset.status).map((issue) => {
      const card = document.createElement('div')
      card.className = 'issue'
      card.dataset.issueKey = issue.key
      card.hidden = !issue.title.toLowerCase().includes(filter)
      const title = document.createElement('span')
      title.className = 'issue-title'
      title.textContent = issue.title
      title.addEventListener('click', () => openDetail(issue.key))
      const back = button('move-back', '←', () => move(issue, BACK[issue.status]))
      const next = button('move-next', '→', () => move(issue, NEXT[issue.status]))
      card.append(title, document.createTextNode(` ${issue.key} `), back, next)
      return card
    })
    column.querySelector('.cards').replaceChildren(...cards)
  }
}

function button(cls, label, onClick) {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = cls
  b.textContent = label
  b.addEventListener('click', onClick)
  return b
}

async function move(issue, status) {
  if (!status) return
  try {
    const changed = await api('PATCH', `/api/issues/${issue.key}`, { status })
    state.issues = state.issues.map((i) => (i.key === changed.key ? changed : i))
    drawBoard()
    showError('#app-error')
  } catch (error) {
    showError('#app-error', error)
  }
}

async function openDetail(key) {
  state.open = key
  const issue = state.issues.find((i) => i.key === key)
  $('#detail-title').textContent = `${key} ${issue?.title ?? ''}`
  $('#issue-detail').hidden = false
  await drawComments()
}

function closeDetail() {
  state.open = null
  $('#issue-detail').hidden = true
}

async function drawComments() {
  if (!state.open) return
  const list = await api('GET', `/api/issues/${state.open}/comments`)
  $('#comments').replaceChildren(...list.map((c) => {
    const el = document.createElement('div')
    el.className = 'comment'
    el.replaceChildren(...renderMarks(c.body))
    return el
  }))
}

function onSubmit(sel, where, fn) {
  $(sel).addEventListener('submit', async (event) => {
    event.preventDefault()
    try {
      await fn(event.target)
      showError(where)
    } catch (error) {
      showError(where, error)
    }
  })
}

onSubmit('#login', '#auth-error', async (form) => {
  const user = await api('POST', '/api/login', { email: $('#login-email').value, password: $('#login-password').value })
  form.reset()
  await enter(user)
})
onSubmit('#signup', '#auth-error', async (form) => {
  const user = await api('POST', '/api/signup', { name: $('#signup-name').value, email: $('#signup-email').value, password: $('#signup-password').value })
  form.reset()
  await enter(user)
})
onSubmit('#new-project', '#app-error', async (form) => {
  const project = await api('POST', '/api/projects', { name: $('#project-name').value, key: $('#project-key').value })
  form.reset()
  await loadProjects(project.id)
})
onSubmit('#new-issue', '#app-error', async (form) => {
  if (!state.projectId) throw new Error('make a project first')
  const issue = await api('POST', `/api/projects/${state.projectId}/issues`, { title: $('#issue-title').value })
  form.reset()
  state.issues.push(issue)
  drawBoard()
})
onSubmit('#comment-form', '#app-error', async (form) => {
  await api('POST', `/api/issues/${state.open}/comments`, { body: $('#comment-body').value })
  form.reset()
  await drawComments()
})

$('#project').addEventListener('change', (event) => {
  state.projectId = event.target.value
  loadIssues().catch((error) => showError('#app-error', error))
})
$('#filter').addEventListener('input', drawBoard)
$('#detail-close').addEventListener('click', closeDetail)
$('#logout').addEventListener('click', async () => {
  await api('POST', '/api/logout').catch(() => {})
  Object.assign(state, { user: null, projects: [], projectId: '', issues: [] })
  closeDetail()
  // Nothing of the last user stays in the page, not even hidden.
  $('#filter').value = ''
  $('#user-name').textContent = ''
  $('#project').replaceChildren()
  drawBoard()
  showSignedIn(false)
})

api('GET', '/api/me').then(enter, () => showSignedIn(false))
