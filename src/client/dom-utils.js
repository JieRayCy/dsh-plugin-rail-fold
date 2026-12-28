import { englishTurnProcessText } from './labels.js'

export function directChild(parent, className) {
  var children = parent.children
  for (var index = 0; index < children.length; index += 1) {
    var child = children[index]
    if (child.classList && child.classList.contains(className)) return child
  }
  return null
}

export function findChatFlow(sessionId) {
  var containers = document.querySelectorAll('[data-conversation-session]')
  for (var index = 0; index < containers.length; index += 1) {
    var container = containers[index]
    if (container.getAttribute('data-conversation-session') !== sessionId) continue
    return container.querySelector('[data-chat-flow]')
  }
  return null
}

export function chatTurnOf(element) {
  if (!element) return null
  if (element.hasAttribute('data-chat-turn')) return element.getAttribute('data-chat-turn')
  var holder = element.closest('[data-chat-turn]')
  return holder ? holder.getAttribute('data-chat-turn') : null
}

export function escapeAttr(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

export function turnClosedTitle(root, turn) {
  var button = root.querySelector('button[data-turn-process="' + escapeAttr(turn) + '"]')
  if (!button) return null
  var label = button.querySelector('span')
  if (!label) return null
  var text = englishTurnProcessText(label.textContent)
  if (!/^(?:Thought|Stopped|Failed)/.test(text)) return null
  return { button: button, text: text }
}

export function bindToggle(preview) {
  if (preview.__railFoldToggleBound) return
  preview.__railFoldToggleBound = true
  preview.addEventListener('click', function (event) {
    event.preventDefault()
    event.stopPropagation()
    var holder = preview.parentElement
    if (!holder) return
    var header = holder.querySelector('[data-disclosure-row]')
    if (header) header.click()
  })
}

export function setTitleLabel(title, label) {
  var leaves = title.hasAttribute('data-shimmer-text') || title.matches('[class*="_text"]')
    ? [title]
    : title.querySelectorAll('[class*="_text"]')
  for (var leafIndex = 0; leafIndex < leaves.length; leafIndex += 1) {
    var leaf = leaves[leafIndex]
    if (!leaf.hasAttribute('data-rail-fold-original-text')) {
      var original = leaf.hasAttribute('data-shimmer-text')
        ? leaf.getAttribute('data-shimmer-text')
        : leaf.textContent
      leaf.setAttribute('data-rail-fold-original-text', original)
    }
    if (leaf.hasAttribute('data-shimmer-text')) {
      if (leaf.getAttribute('data-shimmer-text') !== label) leaf.setAttribute('data-shimmer-text', label)
    } else if (leaf.textContent !== label) {
      leaf.textContent = label
    }
  }
}

export function applyTitleLabel(root, label) {
  var titles = root.querySelectorAll('[class*="_title"]')
  for (var index = 0; index < titles.length; index += 1) setTitleLabel(titles[index], label)
}

export function clickProgramRowSafely(program, row) {
  var previousFocus = document.activeElement
  try {
    program.__railFoldSynthesizing = true
    row.click()
  } finally {
    program.__railFoldSynthesizing = false
  }
  if (previousFocus && previousFocus !== row && !program.contains(previousFocus)
      && previousFocus.isConnected && typeof previousFocus.focus === 'function') {
    previousFocus.focus({ preventScroll: true })
  }
}
