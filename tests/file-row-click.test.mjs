import assert from 'node:assert/strict'
import test from 'node:test'
import { bindFileRowActions, syncOpenFileButton, unbindFileRowActions } from '../src/client/file-row-actions.js'
import { enhanceTool } from '../src/client/node-enhancers.js'

function createElement(tag, attrs = {}, textContent = '') {
  const attributes = new Map(Object.entries(attrs))
  const listeners = { capture: new Map(), bubble: new Map() }
  const children = []
  const el = {
    tagName: tag.toUpperCase(),
    isConnected: true,
    parentElement: null,
    parentNode: null,
    children,
    textContent,
    className: attrs.class || '',
    ownerDocument: null,
    get nextElementSibling() {
      if (!this.parentNode) return null
      const siblings = this.parentNode.children
      const idx = siblings.indexOf(this)
      return idx >= 0 && idx + 1 < siblings.length ? siblings[idx + 1] : null
    },
    appendChild(child) {
      child.parentElement = this
      child.parentNode = this
      child.ownerDocument = this.ownerDocument
      children.push(child)
      return child
    },
    remove() {
      if (!this.parentNode) return
      const idx = this.parentNode.children.indexOf(this)
      if (idx >= 0) this.parentNode.children.splice(idx, 1)
      this.parentElement = null
      this.parentNode = null
    },
    hasAttribute(name) {
      return attributes.has(name)
    },
    getAttribute(name) {
      return attributes.has(name) ? attributes.get(name) : null
    },
    setAttribute(name, value) {
      attributes.set(name, String(value))
      if (name === 'class') this.className = String(value)
    },
    removeAttribute(name) {
      attributes.delete(name)
    },
    contains(node) {
      let cur = node
      while (cur) {
        if (cur === this) return true
        cur = cur.parentElement
      }
      return false
    },
    matches(selector) {
      return selector.split(',').some(part => matchCompound(this, part.trim()))
    },
    closest(selector) {
      let cur = this
      while (cur) {
        if (cur.matches(selector)) return cur
        cur = cur.parentElement
      }
      return null
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null
    },
    querySelectorAll(selector) {
      const out = []
      const visit = (node) => {
        for (const child of node.children) {
          if (child.matches(selector)) out.push(child)
          visit(child)
        }
      }
      visit(this)
      return out
    },
    addEventListener(type, fn, capture = false) {
      const bucket = capture ? listeners.capture : listeners.bubble
      if (!bucket.has(type)) bucket.set(type, [])
      bucket.get(type).push(fn)
    },
    removeEventListener(type, fn, capture = false) {
      const bucket = capture ? listeners.capture : listeners.bubble
      const list = bucket.get(type)
      if (!list) return
      const idx = list.indexOf(fn)
      if (idx >= 0) list.splice(idx, 1)
    },
    dispatchClick(opts = {}) {
      return this.dispatchEvent('click', {
        detail: opts.detail ?? 1,
        metaKey: !!opts.metaKey,
        ctrlKey: !!opts.ctrlKey,
      })
    },
    dispatchEvent(type, extra = {}) {
      const path = []
      let cur = this
      while (cur) {
        path.unshift(cur)
        cur = cur.parentElement
      }
      const event = {
        type,
        target: this,
        ...extra,
        defaultPrevented: false,
        stopped: false,
        preventDefault() { this.defaultPrevented = true },
        stopPropagation() { this.stopped = true },
      }
      for (const node of path) {
        if (event.stopped) break
        for (const fn of node._listeners.capture.get(type) || []) {
          fn(event)
          if (event.stopped) break
        }
      }
      for (let i = path.length - 1; i >= 0; i -= 1) {
        if (event.stopped) break
        const node = path[i]
        for (const fn of node._listeners.bubble.get(type) || []) {
          fn(event)
          if (event.stopped) break
        }
      }
      return event
    },
    click() {
      return this.dispatchClick({ detail: 0 })
    },
    _listeners: listeners,
  }
  return el
}

function matchCompound(el, compound) {
  let rest = compound
  const tagMatch = rest.match(/^([a-zA-Z0-9_-]+)/)
  if (tagMatch) {
    if (el.tagName.toLowerCase() !== tagMatch[1].toLowerCase()) return false
    rest = rest.slice(tagMatch[1].length)
  }
  const attrRegex = /\[([^\]=*~|^$]+)(?:(\*?=)"([^"]*)")?\]/g
  let m
  while ((m = attrRegex.exec(rest)) !== null) {
    const [, attr, op, val] = m
    if (!el.hasAttribute(attr)) return false
    if (op === '=') {
      if (el.getAttribute(attr) !== val) return false
    } else if (op === '*=') {
      if (!el.getAttribute(attr).includes(val)) return false
    }
  }
  return true
}

function setupDoc(selectionCollapsed = true) {
  const doc = {
    getSelection() {
      return { isCollapsed: selectionCollapsed, anchorNode: null }
    },
    createElement(tag) {
      const el = createElement(tag)
      el.ownerDocument = doc
      return el
    },
  }
  globalThis.document = doc
  return doc
}

function buildEditRow(doc, { expandable = true, multiTarget = false } = {}) {
  const root = createElement('div', { 'data-chat-flow': '' })
  root.ownerDocument = doc
  const scope = createElement('div', { 'data-inspect-scope': '', 'data-tool': 'edit', 'data-variant': 'edit', 'data-state': 'ok' })
  const rowAttrs = { 'data-disclosure-row': '' }
  if (expandable) rowAttrs['data-expandable'] = 'true'
  const row = createElement('div', rowAttrs)
  const title = createElement('span', { class: 'ToolRow_title__abc' })
  const titleText = createElement('span', { class: 'TextShimmer_text__xyz' }, 'Edit')
  title.appendChild(titleText)
  const sep = createElement('span', { 'data-shimmer-decoration': '' })
  row.appendChild(title)
  row.appendChild(sep)

  let link
  if (multiTarget) {
    const links = createElement('span', { class: 'ToolRow_fileLinks__abc' })
    link = createElement('button', { type: 'button', class: 'ToolRow_fileTargetLink__abc' })
    link.appendChild(createElement('span', {}, 'a.ts'))
    links.appendChild(link)
    row.appendChild(links)
  } else {
    link = createElement('button', { type: 'button', class: 'ToolRow_fileLink__abc' })
    link.appendChild(createElement('span', {}, 'src/app.ts'))
    row.appendChild(link)
  }

  scope.appendChild(row)
  root.appendChild(scope)
  for (const el of [root, scope, row, title, titleText, sep, link]) {
    el.ownerDocument = doc
  }
  if (link.children[0]) link.children[0].ownerDocument = doc

  let diffExpanded = 0
  let fileOpened = 0
  row.addEventListener('click', () => {
    diffExpanded += 1
  })
  link.addEventListener('click', (e) => {
    e.stopPropagation()
    fileOpened += 1
  })

  bindFileRowActions(root)
  enhanceTool(scope)

  return {
    root,
    scope,
    row,
    link,
    linkText: link.children[0],
    counts: () => ({ diffExpanded, fileOpened }),
  }
}

test('clicking filename on expandable Edit row expands diff instead of opening full file', async () => {
  const doc = setupDoc()
  const { linkText, counts } = buildEditRow(doc, { expandable: true })

  linkText.dispatchClick({ detail: 1 })
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.deepEqual(counts(), { diffExpanded: 1, fileOpened: 0 })
})

test('clicking fileTargetLink on expandable multi-file patch row expands diff instead of opening full file', async () => {
  const doc = setupDoc()
  const { linkText, counts } = buildEditRow(doc, { expandable: true, multiTarget: true })

  linkText.dispatchClick({ detail: 1 })
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.deepEqual(counts(), { diffExpanded: 1, fileOpened: 0 })
})

test('clicking injected open-file button or Ctrl/Cmd+Click opens full file without toggling diff', () => {
  const doc = setupDoc()
  const { row, linkText, counts } = buildEditRow(doc, { expandable: true })

  const openBtn = row.querySelector('[data-rail-fold-open-file]')
  assert.ok(openBtn, 'open-file button should be added to expandable single-file row')

  openBtn.dispatchClick({ detail: 1 })
  assert.deepEqual(counts(), { diffExpanded: 0, fileOpened: 1 })

  linkText.dispatchClick({ detail: 1, ctrlKey: true })
  assert.deepEqual(counts(), { diffExpanded: 0, fileOpened: 2 })

  linkText.dispatchClick({ detail: 1, metaKey: true })
  assert.deepEqual(counts(), { diffExpanded: 0, fileOpened: 3 })
})

test('non-expandable file row keeps native open-file click and omits open-file button', () => {
  const doc = setupDoc()
  const { row, linkText, counts } = buildEditRow(doc, { expandable: false })

  assert.equal(row.querySelector('[data-rail-fold-open-file]'), null)
  linkText.dispatchClick({ detail: 1 })
  assert.deepEqual(counts(), { diffExpanded: 0, fileOpened: 1 })
})

test('enhanceTool removes open-file button if row is no longer expandable', () => {
  const doc = setupDoc()
  const { scope, row } = buildEditRow(doc, { expandable: true })
  assert.ok(row.querySelector('[data-rail-fold-open-file]'))

  row.removeAttribute('data-expandable')
  enhanceTool(scope)
  assert.equal(row.querySelector('[data-rail-fold-open-file]'), null)
})

test('unbindFileRowActions removes listener and injected open-file buttons cleanly', () => {
  const doc = setupDoc()
  const { root, row, linkText, counts } = buildEditRow(doc, { expandable: true })

  unbindFileRowActions(root)
  assert.equal(row.querySelector('[data-rail-fold-open-file]'), null)

  linkText.dispatchClick({ detail: 1 })
  assert.deepEqual(counts(), { diffExpanded: 0, fileOpened: 1 })
})

test('syncOpenFileButton works standalone on a row without turn-folding', () => {
  const doc = setupDoc()
  const row = createElement('div', { 'data-disclosure-row': '', 'data-expandable': 'true' })
  row.ownerDocument = doc
  const link = createElement('button', { type: 'button', class: 'ToolRow_fileLink__abc' })
  row.appendChild(link)

  syncOpenFileButton(row)
  assert.ok(row.querySelector('[data-rail-fold-open-file]'))
})

test('Enter or Space keydown on open-file button does not bubble to DisclosureRow toggle', () => {
  const doc = setupDoc()
  const { row, counts } = buildEditRow(doc, { expandable: true })
  const openBtn = row.querySelector('[data-rail-fold-open-file]')

  let rowKeydownCount = 0
  row.addEventListener('keydown', () => {
    rowKeydownCount += 1
  })

  const enterEv = openBtn.dispatchEvent('keydown', { key: 'Enter' })
  const spaceEv = openBtn.dispatchEvent('keydown', { key: ' ' })

  assert.equal(enterEv.defaultPrevented, false)
  assert.equal(spaceEv.defaultPrevented, false)
  assert.equal(rowKeydownCount, 0)
  assert.deepEqual(counts(), { diffExpanded: 0, fileOpened: 0 })
})
