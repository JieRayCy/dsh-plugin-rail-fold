import assert from 'node:assert/strict'
import test from 'node:test'
import { clearSubcallDiffs, deriveSubcallDiffs, syncSubcallDiffs } from '../src/client/subcall-diff.js'

function createEl(tag, attrs = {}, textContent = '') {
  const attributes = new Map(Object.entries(attrs))
  const children = []
  return {
    tagName: tag.toUpperCase(),
    parentNode: null,
    children,
    textContent,
    className: attrs.class || '',
    get firstChild() {
      return children[0] || null
    },
    appendChild(child) {
      child.parentNode = this
      children.push(child)
      return child
    },
    insertBefore(child, ref) {
      child.parentNode = this
      const idx = children.indexOf(ref)
      if (idx >= 0) children.splice(idx, 0, child)
      else children.push(child)
      return child
    },
    remove() {
      if (!this.parentNode) return
      const idx = this.parentNode.children.indexOf(this)
      if (idx >= 0) this.parentNode.children.splice(idx, 1)
      this.parentNode = null
    },
    hasAttribute(name) { return attributes.has(name) },
    getAttribute(name) { return attributes.has(name) ? attributes.get(name) : null },
    setAttribute(name, value) {
      attributes.set(name, String(value))
      if (name === 'class') this.className = String(value)
    },
    matches(selector) {
      return selector.split(',').some((part) => {
        let rest = part.trim()
        const notMatch = rest.match(/:not\(\[([^\]]+)\]\)$/)
        if (notMatch) {
          if (this.hasAttribute(notMatch[1])) return false
          rest = rest.slice(0, -notMatch[0].length)
        }
        if (rest.startsWith('.')) {
          return this.className.split(/\s+/).includes(rest.slice(1))
        }
        const attrRegex = /\[([^\]=*]+)(?:(\*?=)"([^"]*)")?\]/g
        let m
        while ((m = attrRegex.exec(rest)) !== null) {
          const [, attr, op, val] = m
          if (!this.hasAttribute(attr)) return false
          if (op === '=' && this.getAttribute(attr) !== val) return false
          if (op === '*=' && !this.getAttribute(attr).includes(val)) return false
        }
        return true
      })
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null },
    querySelectorAll(selector) {
      const parts = selector.trim().split(/\s+/)
      if (parts.length > 1) {
        let current = [this]
        for (const p of parts) {
          const next = []
          for (const root of current) next.push(...root.querySelectorAll(p))
          current = next
        }
        return current
      }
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
  }
}

test('deriveSubcallDiffs computes line diff from edit args when meta.diffs is absent', () => {
  const diffs = deriveSubcallDiffs({
    callId: 'sub-1',
    kind: 'tool-result',
    isError: false,
    call: {
      name: 'edit',
      argsRaw: JSON.stringify({
        file_path: 'src/app.ts',
        old_string: 'const a = 1\nconst b = 2\nconst c = 3',
        new_string: 'const a = 1\nconst b = 20\nconst c = 3',
      }),
    },
  }, 'edit')

  assert.equal(diffs.length, 1)
  assert.equal(diffs[0].path, 'src/app.ts')
  assert.deepEqual(diffs[0].lines, [
    { kind: 'context', text: 'const a = 1' },
    { kind: 'del', text: 'const b = 2' },
    { kind: 'add', text: 'const b = 20' },
    { kind: 'context', text: 'const c = 3' },
  ])
})

test('deriveSubcallDiffs supports apply_patch and meta.diffs', () => {
  const patchDiffs = deriveSubcallDiffs({
    callId: 'sub-2',
    phase: 'start',
    name: 'apply_patch',
    argsRaw: JSON.stringify({
      input: '*** Begin Patch\n*** Update File: foo.js\n@@\n-old()\n+new()\n*** End Patch',
    }),
  }, 'apply_patch')

  assert.equal(patchDiffs[0].path, 'foo.js')
  assert.deepEqual(patchDiffs[0].lines, [
    { kind: 'gap', text: '@@' },
    { kind: 'del', text: 'old()' },
    { kind: 'add', text: 'new()' },
  ])

  const metaDiffs = deriveSubcallDiffs({
    callId: 'sub-3',
    kind: 'tool-result',
    isError: false,
    meta: { diffs: [{ path: 'bar.ts', oldText: 'x', newText: 'y' }] },
  }, 'edit')
  assert.equal(metaDiffs[0].path, 'bar.ts')
  assert.deepEqual(metaDiffs[0].lines, [
    { kind: 'del', text: 'x' },
    { kind: 'add', text: 'y' },
  ])
})

test('syncSubcallDiffs mounts diff DOM into expanded Codemode subcall without native diff', () => {
  globalThis.document = {
    createElement(tag) { return createEl(tag) },
  }

  const wrapper = createEl('div')
  const subcalls = createEl('div', { 'data-subcalls': '' })
  const holder = createEl('div', { 'data-chat-call-id': 'sub-1' })
  const scope = createEl('div', { 'data-inspect-scope': '', 'data-tool': 'edit' })
  const openRoot = createEl('div', { 'data-open': 'true' })
  const bodyWrap = createEl('div', { class: 'ToolRow_bodyWrap__xyz' })
  const ioCard = createEl('div', { class: 'ToolRow_ioCard__xyz' })

  bodyWrap.appendChild(ioCard)
  openRoot.appendChild(bodyWrap)
  scope.appendChild(openRoot)
  holder.appendChild(scope)
  subcalls.appendChild(holder)
  wrapper.appendChild(subcalls)

  const node = {
    kind: 'tool-call',
    data: {
      root: {
        callId: 'prog-1',
        subCalls: [{
          callId: 'sub-1',
          kind: 'tool-result',
          isError: false,
          call: {
            name: 'edit',
            argsRaw: JSON.stringify({
              file_path: 'a.ts',
              old_string: 'oldLine',
              new_string: 'newLine',
            }),
          },
        }],
      },
    },
  }

  syncSubcallDiffs(wrapper, node)
  const mounted = bodyWrap.querySelector('[data-rail-fold-subdiff]')
  assert.ok(mounted, 'should insert subcall diff inside bodyWrap')
  assert.equal(bodyWrap.children[0], mounted, 'should appear before ioCard')
  assert.equal(mounted.querySelectorAll('.dsh-rail-fold-subdiff-line').length, 2)

  clearSubcallDiffs(wrapper)
  assert.equal(bodyWrap.querySelector('[data-rail-fold-subdiff]'), null)
})
