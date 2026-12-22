/** Buggy Shop: a small store, rendered from a hash route, state in memory. */
const VARIANT = 'none'

const PRODUCTS = [
  { id: 'mug', name: 'Coffee mug', price: VARIANT === 'price' ? 13 : 12 },
  { id: 'tee', name: 'T-shirt', price: 20 },
  { id: 'lamp', name: 'Desk lamp', price: 35 },
  { id: 'note', name: 'Notebook', price: 6.5 },
]
const cart = new Map()
const view = document.getElementById('view')
const money = (n) => `$${n.toFixed(2)}`
const byId = (id) => PRODUCTS.find((p) => p.id === id)

function cartCount() {
  let n = 0
  for (const qty of cart.values()) n += qty
  return n
}

function cartTotal() {
  let total = 0
  for (const id of cart.keys()) total += byId(id).price
  return total
}

function refreshCartLink() {
  document.getElementById('cart-link').textContent = `Cart (${cartCount()})`
}

function productsView() {
  const cards = PRODUCTS.map(
    (p) => `
    <article aria-labelledby="h-${p.id}">
      <h3 id="h-${p.id}">${p.name}</h3>
      <p>${money(p.price)}</p>
      <button type="button" data-add="${p.id}">Add to cart</button>
      <button type="button" data-reviews="${p.id}">Show reviews</button>
      <div id="reviews-${p.id}"></div>
    </article>`,
  ).join('')
  view.innerHTML = `
    <p class="promo">Free shipping on orders over $50 this week only, no code needed, just add to cart.</p>
    <h2>Products</h2>
    <label class="field">Search products <input id="search" type="search" /></label>
    <div class="grid" id="grid">${cards}</div>`
  document.getElementById('search').addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase()
    for (const card of document.querySelectorAll('#grid article')) {
      card.hidden = !card.textContent.toLowerCase().includes(q)
    }
  })
}

function showReviews(id) {
  const box = document.getElementById(`reviews-${id}`)
  box.innerHTML = '<p role="status">Loading reviews…</p>'
  if (id === 'lamp') return
  setTimeout(() => {
    box.innerHTML = '<p>★★★★☆ "Does the job." — Sam</p>'
  }, 400)
}

function cartRows() {
  return [...cart.entries()]
    .map(([id, qty]) => {
      const p = byId(id)
      return `<tr>
        <td>${p.name}</td>
        <td><label><span class="sr">Quantity for ${p.name}</span>
          <input type="number" min="1" value="${qty}" data-qty="${id}" /></label></td>
        <td>${money(p.price * qty)}</td>
        <td><button type="button" data-remove="${id}">Remove<span class="sr"> ${p.name}</span></button></td>
      </tr>`
    })
    .join('')
}

function cartView() {
  const checkoutLabel = VARIANT === 'rename' ? 'Continue' : 'Checkout'
  const body =
    cart.size === 0
      ? '<p>Your cart is empty.</p>'
      : `<table><thead><tr><th>Item</th><th>Quantity</th><th>Price</th><th></th></tr></thead>
         <tbody>${cartRows()}</tbody></table>
         <p><strong>Total: ${money(cartTotal())}</strong></p>`
  view.innerHTML = `
    <h2>Your cart</h2>
    ${body}
    <label class="field">Coupon code <input id="coupon" type="text" /></label>
    <button type="button" id="apply">Apply</button>
    <p><button type="button" id="checkout">${checkoutLabel}</button></p>`
  document.getElementById('checkout').addEventListener('click', () => {
    const first = cart.keys().next().value
    if (byId(first).price >= 0) location.hash = '#/checkout'
  })
}

function checkoutView() {
  view.innerHTML = `
    <h2>Checkout</h2>
    <form id="order" novalidate>
      <label class="field">Full name <input id="name" type="text" required /></label>
      <label class="field">Email <input id="email" type="text" required /></label>
      <label class="field">Address <input id="address" type="text" required /></label>
      <p id="form-error" class="error" role="alert"></p>
      <button type="submit">Place order</button>
    </form>`
  document.getElementById('order').addEventListener('submit', (e) => {
    e.preventDefault()
    const name = document.getElementById('name').value.trim()
    const email = document.getElementById('email').value.trim()
    const address = document.getElementById('address').value.trim()
    const error = document.getElementById('form-error')
    if (!name || !address) {
      error.textContent = 'Please fill in your name and address.'
      return
    }
    if (!/^\S+$/.test(email)) {
      error.textContent = 'Please enter a valid email.'
      return
    }
    cart.clear()
    refreshCartLink()
    view.innerHTML = `<h2>Thank you, ${name}!</h2><p role="status">Order #1042 confirmed.</p>`
  })
}

const ROUTES = { '#/': productsView, '#/cart': cartView, '#/checkout': checkoutView }

function render() {
  ;(ROUTES[location.hash] ?? productsView)()
}

document.addEventListener('click', (e) => {
  const t = e.target
  if (!(t instanceof HTMLElement)) return
  if (t.dataset.add) {
    cart.set(t.dataset.add, (cart.get(t.dataset.add) ?? 0) + 1)
    refreshCartLink()
    t.textContent = 'Added ✓'
    setTimeout(() => (t.textContent = 'Add to cart'), 900)
  } else if (t.dataset.reviews) showReviews(t.dataset.reviews)
  else if (t.dataset.remove) {
    cart.delete(t.dataset.remove)
    refreshCartLink()
    cartView()
  } else if (t.id === 'subscribe') {
    const value = document.getElementById('newsletter').value
    document.getElementById('newsletter-status').textContent = value.includes('@')
      ? 'Subscribed. Thank you!'
      : 'Please enter an email address.'
  }
})

document.addEventListener('change', (e) => {
  const t = e.target
  if (!(t instanceof HTMLInputElement) || !t.dataset.qty) return
  const qty = Math.max(1, Number.parseInt(t.value, 10) || 1)
  cart.set(t.dataset.qty, qty)
  refreshCartLink()
  cartView()
})

window.addEventListener('hashchange', render)
render()
