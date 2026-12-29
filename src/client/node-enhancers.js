import {
  CODEMODE_SETTLE_GRACE_MS,
  PROGRAM_DETAILS,
  PROGRAM_LABELS,
  THINK_PREVIEW_CLASS,
  THINK_PREVIEW_LINES,
} from './constants.js'
import {
  applyTitleLabel,
  bindToggle,
  chatTurnOf,
  clickProgramRowSafely,
  directChild,
  setTitleLabel,
  turnClosedTitle,
} from './dom-utils.js'
import { syncOpenFileButton } from './file-row-actions.js'
import { reasoningLines, toolLabelForScope } from './labels.js'
import { syncSubcallDiffs } from './subcall-diff.js'

function syncProgramCallCount(program, row) {
  var count = 0
  var countNode = row.querySelector('[class*="_count"]')
  if (countNode) {
    var match = String(countNode.textContent || '').match(/(\d+)/)
    if (match) {
      var parsed = parseInt(match[1], 10)
      if (isFinite(parsed) && parsed > 0) count = parsed
    }
  }
  if (count === 0) {
    var batch = program.querySelector('[data-rail-fold-batch], [class*="_nested"]')
    if (batch) {
      var subCalls = batch.querySelectorAll('[data-subcalls] > [data-chat-call-id]')
      for (var subIndex = 0; subIndex < subCalls.length; subIndex += 1) {
        if (subCalls[subIndex].closest('[data-program-call]') === program) count += 1
      }
      var omittedNodes = batch.querySelectorAll('[data-subcalls-omitted]')
      for (var omittedIndex = 0; omittedIndex < omittedNodes.length; omittedIndex += 1) {
        if (omittedNodes[omittedIndex].closest('[data-program-call]') !== program) continue
        var omittedCount = parseInt(omittedNodes[omittedIndex].getAttribute('data-subcalls-omitted') || '0', 10)
        if (isFinite(omittedCount) && omittedCount > 0) count += omittedCount
      }
    }
  }
  var existing = row.querySelector('[data-rail-fold-call-count]')
  if (count <= 1) {
    if (existing) existing.remove()
    return
  }
  if (!existing) {
    existing = document.createElement('span')
    existing.className = 'dsh-rail-fold-call-count'
    existing.setAttribute('data-rail-fold-call-count', '')
    row.appendChild(existing)
  }
  var label = '×' + count + ' calls'
  if (existing.textContent !== label) existing.textContent = label
}

export function enhanceProgramCall(program) {
  var row = program.querySelector('[data-disclosure-row]')
  if (!row) return
  row.setAttribute('data-rail-fold-tool-row', '')
  var progName = program.getAttribute('data-program-call')
  var isCodeProgram = progName === 'run_code' || progName === 'cua_run_code'
  var titles = row.querySelectorAll('[class*="_title"]')
  for (var titleIndex = 0; titleIndex < titles.length; titleIndex += 1) {
    var title = titles[titleIndex]
    title.setAttribute('data-rail-fold-tool-title', '')
    var sourceText = title.hasAttribute('data-rail-fold-original-text')
      ? title.getAttribute('data-rail-fold-original-text')
      : (title.hasAttribute('data-shimmer-text') ? title.getAttribute('data-shimmer-text') : title.textContent)
    var trimmed = String(sourceText || '').trim()
    var mapped = PROGRAM_LABELS[trimmed]
    if (isCodeProgram && (!title.matches('[class*="_description"]') || mapped !== undefined)) {
      title.removeAttribute('data-rail-fold-prog-desc')
      setTitleLabel(title, 'Codemode')
    } else if (isCodeProgram && title.matches('[class*="_description"]')) {
      title.setAttribute('data-rail-fold-prog-desc', '')
    } else if (mapped !== undefined) {
      title.removeAttribute('data-rail-fold-prog-desc')
      setTitleLabel(title, mapped)
    }
  }
  syncProgramCallCount(program, row)
  var details = row.querySelectorAll('[class*="_detail"]')
  for (var index = 0; index < details.length; index += 1) {
    var detail = details[index]
    var original = detail.hasAttribute('data-rail-fold-original-text')
      ? detail.getAttribute('data-rail-fold-original-text')
      : detail.textContent
    var text = PROGRAM_DETAILS[String(original || '').trim()]
    if (text === undefined) continue
    if (!detail.hasAttribute('data-rail-fold-original-text')) {
      detail.setAttribute('data-rail-fold-original-text', original)
    }
    if (detail.textContent !== text) detail.textContent = text
  }
}

function setPreviewLines(preview, lines, hint) {
  var wanted = lines.concat(hint ? [hint] : [])
  var key = wanted.join('\n')
  if (preview.__railFoldKey === key) return
  preview.__railFoldKey = key
  var nodes = []
  for (var index = 0; index < lines.length; index += 1) {
    var lineNode = document.createElement('div')
    lineNode.className = 'dsh-rail-fold-preview-line'
    lineNode.textContent = lines[index]
    nodes.push(lineNode)
  }
  if (hint) {
    var hintNode = document.createElement('div')
    hintNode.className = 'dsh-rail-fold-preview-hint'
    hintNode.textContent = hint
    nodes.push(hintNode)
  }
  preview.replaceChildren.apply(preview, nodes)
}

function hideBuiltInThinkSummary(thinkRoot, hidden) {
  var separators = thinkRoot.querySelectorAll('[data-disclosure-row] [data-shimmer-decoration]')
  for (var index = 0; index < separators.length; index += 1) {
    var separator = separators[index]
    var summary = separator.nextElementSibling
    if (hidden) {
      separator.setAttribute('data-rail-fold-hidden', '')
      if (summary) summary.setAttribute('data-rail-fold-hidden', '')
    } else {
      separator.removeAttribute('data-rail-fold-hidden')
      if (summary) summary.removeAttribute('data-rail-fold-hidden')
    }
  }
}

function syncThinkWave(header, running) {
  if (!header) return
  var existing = header.querySelector('.dsh-rail-fold-wave')
  if (!running) {
    if (existing) existing.remove()
    return
  }
  if (existing) return
  var title = header.querySelector('[data-rail-fold-think-title]')
  if (!title || !title.parentNode) return
  var wave = document.createElement('i')
  wave.className = 'dsh-rail-fold-wave'
  wave.setAttribute('aria-hidden', 'true')
  for (var bar = 0; bar < 3; bar += 1) wave.appendChild(document.createElement('i'))
  title.parentNode.insertBefore(wave, title.nextSibling)
}

export function enhanceThink(thinkRoot, text) {
  var lines = reasoningLines(text)
  var preview = directChild(thinkRoot, THINK_PREVIEW_CLASS)
  var header = thinkRoot.querySelector('[data-disclosure-row]')
  if (header) {
    var separator = header.querySelector('[data-shimmer-decoration]')
    var titles = header.querySelectorAll('[class*="_title"]')
    for (var titleIndex = 0; titleIndex < titles.length; titleIndex += 1) {
      titles[titleIndex].setAttribute('data-rail-fold-think-title', '')
    }
    applyTitleLabel(header, 'Thinking')
    if (separator) {
      var summary = separator.nextElementSibling
      if (summary) summary.setAttribute('data-rail-fold-think-summary', '')
    }
  }
  var running = thinkRoot.getAttribute('data-state') === 'running'
  syncThinkWave(header, running)
  if (!running || lines.length === 0) {
    if (preview) preview.remove()
    thinkRoot.classList.remove('dsh-rail-fold-has-preview')
    hideBuiltInThinkSummary(thinkRoot, false)
    return
  }
  hideBuiltInThinkSummary(thinkRoot, true)
  thinkRoot.classList.add('dsh-rail-fold-has-preview')
  var visible = lines.slice(-THINK_PREVIEW_LINES)
  var hiddenCount = lines.length - visible.length
  var hint = ''
  if (hiddenCount > 0) {
    hint = '… ' + hiddenCount + ' more ' + (hiddenCount === 1 ? 'line' : 'lines')
  }
  if (!preview) {
    preview = document.createElement('div')
    preview.className = THINK_PREVIEW_CLASS
    bindToggle(preview)
    thinkRoot.appendChild(preview)
  }
  setPreviewLines(preview, visible, hint)
}

export function enhanceTool(scope) {
  var row = scope.querySelector('[data-disclosure-row]')
  if (row) {
    row.setAttribute('data-rail-fold-tool-row', '')
    var separator = row.querySelector('[data-shimmer-decoration]')
    if (separator) separator.setAttribute('data-rail-fold-tool-sep', '')
    var titles = row.querySelectorAll('[class*="_title"]')
    for (var titleIndex = 0; titleIndex < titles.length; titleIndex += 1) {
      titles[titleIndex].setAttribute('data-rail-fold-tool-title', '')
    }
    applyTitleLabel(row, toolLabelForScope(scope))
    var summaryNode = separator ? separator.nextElementSibling : row.querySelector('[class*="_summary"]')
    if (summaryNode) summaryNode.setAttribute('data-rail-fold-tool-summary', '')
    syncOpenFileButton(row)
  }
  var labels = scope.querySelectorAll('[class*="_ioLabel"]')
  for (var labelIndex = 0; labelIndex < labels.length; labelIndex += 1) {
    var label = labels[labelIndex]
    var labelText = String(label.textContent || '').toLowerCase()
    var isOutput = labelText.indexOf('out') !== -1 || labelText.indexOf('输出') !== -1
    label.setAttribute('data-rail-fold-label', isOutput ? 'output' : 'input')
    if (!label.hasAttribute('data-rail-fold-original-text')) {
      label.setAttribute('data-rail-fold-original-text', label.textContent)
    }
    var displayLabel = isOutput ? 'Output' : 'Input'
    if (label.textContent !== displayLabel) label.textContent = displayLabel
  }
}

export function enhanceContextRows(wrapper) {
  var rows = wrapper.querySelectorAll('[data-step-process-content] [data-disclosure-row]')
  for (var index = 0; index < rows.length; index += 1) {
    var row = rows[index]
    if (row.closest('[data-variant="think"]')) continue
    var titles = row.querySelectorAll('[class*="_title"]')
    for (var titleIndex = 0; titleIndex < titles.length; titleIndex += 1) {
      var title = titles[titleIndex]
      var current = String(title.textContent || '').trim()
      var mapped = PROGRAM_LABELS[current]
      if (mapped !== undefined) {
        title.setAttribute('data-rail-fold-tool-title', '')
        setTitleLabel(title, mapped)
      }
    }
    var separator = row.querySelector('[data-shimmer-decoration]')
    var summaryNode = separator ? separator.nextElementSibling : row.querySelector('[class*="_summary"]')
    if (summaryNode) summaryNode.setAttribute('data-rail-fold-tool-summary', '')
  }
}

export function enhanceAssistantNode(wrapper, node) {
  var blocks = node.data && Array.isArray(node.data.blocks) ? node.data.blocks : []
  var reasoning = []
  var hasReply = false
  for (var index = 0; index < blocks.length; index += 1) {
    var block = blocks[index]
    if (block && block.kind === 'reasoning' && typeof block.text === 'string' && block.text.trim()) {
      reasoning.push(block.text)
    }
    if (block && block.kind !== 'reasoning' && block.kind !== 'tool-call') {
      if (block.kind !== 'text' || (typeof block.text === 'string' && block.text.trim() !== '')) {
        hasReply = true
      }
    }
  }
  var thinkRoots = wrapper.querySelectorAll('[data-variant="think"]')
  var limit = Math.min(thinkRoots.length, reasoning.length)
  for (var thinkIndex = 0; thinkIndex < limit; thinkIndex += 1) {
    enhanceThink(thinkRoots[thinkIndex], reasoning[thinkIndex])
  }
  enhanceContextRows(wrapper)
  if (wrapper.getAttribute('data-chat-group-part') === 'response' && hasReply) {
    wrapper.setAttribute('data-rail-fold-has-reply', '1')
  } else {
    wrapper.removeAttribute('data-rail-fold-has-reply')
    wrapper.removeAttribute('data-rail-fold-avatar')
    wrapper.removeAttribute('data-rail-fold-intermediate')
  }
}

export function enhanceNestedBatches(wrapper) {
  var batches = wrapper.querySelectorAll('[class*="_nested"]')
  for (var batchIndex = 0; batchIndex < batches.length; batchIndex += 1) {
    batches[batchIndex].setAttribute('data-rail-fold-batch', '')
  }
  var staleRows = wrapper.querySelectorAll('[data-rail-fold-batch-row]')
  for (var staleIndex = 0; staleIndex < staleRows.length; staleIndex += 1) {
    staleRows[staleIndex].removeAttribute('data-rail-fold-batch-row')
  }
  for (var index = 0; index < batches.length; index += 1) {
    var batch = batches[index]
    batch.removeAttribute('data-rail-fold-batch-meta')
    var rows = batch.querySelectorAll('[data-rail-fold-tool-row]')
    for (var rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
      var row = rows[rowIndex]
      if (row.closest('[data-rail-fold-batch]') !== batch) continue
      row.setAttribute('data-rail-fold-batch-row', '')
    }
  }
}

export function enhanceToolNode(wrapper, node) {
  var scopes = wrapper.querySelectorAll('[data-inspect-scope]')
  for (var index = 0; index < scopes.length; index += 1) enhanceTool(scopes[index])
  var programs = wrapper.querySelectorAll('[data-program-call]')
  for (var programIndex = 0; programIndex < programs.length; programIndex += 1) {
    enhanceProgramCall(programs[programIndex])
  }
  enhanceNestedBatches(wrapper)
  syncSubcallDiffs(wrapper, node)
}

export function syncLiveProgramFolds(root) {
  var nodes = root.querySelectorAll(
    '[data-chat-flow-kind="tool-call"], [data-chat-group-part="response"][data-rail-fold-has-reply],'
    + ' [data-chat-flow-kind="user"], [data-chat-flow-kind="steering"], [data-chat-flow-kind="question-reply"]'
  )
  var byTurn = Object.create(null)
  var turns = []
  for (var i = 0; i < nodes.length; i += 1) {
    var node = nodes[i]
    if (node.getAttribute('data-chat-flow-kind') === 'tool-call' && node.closest('[data-subcalls]')) continue
    var turn = chatTurnOf(node)
    if (!turn) continue
    if (!byTurn[turn]) {
      byTurn[turn] = []
      turns.push(turn)
    }
    byTurn[turn].push(node)
  }

  var manual = root.__railFoldManualPrograms
  var autoExpanded = root.__railFoldAutoExpandedPrograms || (root.__railFoldAutoExpandedPrograms = new Set())
  var autoCollapsed = root.__railFoldAutoCollapsedPrograms || (root.__railFoldAutoCollapsedPrograms = new Set())
  var now = Date.now()
  var minDelay = Infinity

  for (var turnIdx = 0; turnIdx < turns.length; turnIdx += 1) {
    var t = turns[turnIdx]
    var list = byTurn[t]
    var turnClosed = turnClosedTitle(root, t) !== null
    var seenCollapseTrigger = false
    for (var idx = list.length - 1; idx >= 0; idx -= 1) {
      var item = list[idx]
      if (item.getAttribute('data-chat-flow-kind') !== 'tool-call') {
        seenCollapseTrigger = true
        continue
      }
      var triggerAfter = seenCollapseTrigger
      seenCollapseTrigger = true
      var program = item.querySelector('[data-program-call]')
      if (!program) continue
      var row = program.querySelector('[data-disclosure-row]')
      if (!row || !row.hasAttribute('data-expandable')) continue
      var callHolder = program.closest('[data-chat-call-id]')
      var callId = callHolder ? callHolder.getAttribute('data-chat-call-id') : null
      if (!callId || (manual && manual.has(callId))) continue
      var state = program.getAttribute('data-state')
      if (state === 'preparing') continue
      if (state === 'running') {
        program.__railFoldSettledAt = undefined
        autoExpanded.add(callId)
        if (row.getAttribute('aria-expanded') === 'true') {
          row.__railFoldPendingExpandUntil = 0
        } else if (!row.__railFoldPendingExpandUntil || now >= row.__railFoldPendingExpandUntil) {
          row.__railFoldPendingExpandUntil = now + 300
          clickProgramRowSafely(program, row)
        }
        continue
      }
      if (!program.__railFoldSettledAt) program.__railFoldSettledAt = now
      if (!turnClosed && !triggerAfter) {
        if (!autoCollapsed.has(callId)) {
          autoExpanded.add(callId)
          if (row.getAttribute('aria-expanded') === 'true') {
            row.__railFoldPendingExpandUntil = 0
          } else if (!row.__railFoldPendingExpandUntil || now >= row.__railFoldPendingExpandUntil) {
            row.__railFoldPendingExpandUntil = now + 300
            clickProgramRowSafely(program, row)
          }
        }
        continue
      }
      if (autoCollapsed.has(callId)) continue
      if (row.getAttribute('aria-expanded') !== 'true') continue
      var elapsed = now - program.__railFoldSettledAt
      if (!turnClosed && elapsed < CODEMODE_SETTLE_GRACE_MS) {
        var wait = CODEMODE_SETTLE_GRACE_MS - elapsed + 20
        if (wait < minDelay) minDelay = wait
        continue
      }
      if (row.__railFoldPendingCollapseUntil && now < row.__railFoldPendingCollapseUntil) continue
      row.__railFoldPendingCollapseUntil = now + 300
      autoCollapsed.add(callId)
      clickProgramRowSafely(program, row)
    }
  }
  if (isFinite(minDelay) && typeof root.__railFoldSchedule === 'function') {
    if (root.__railFoldCollapseTimer) clearTimeout(root.__railFoldCollapseTimer)
    root.__railFoldCollapseTimer = setTimeout(function () {
      root.__railFoldCollapseTimer = 0
      if (root.isConnected && typeof root.__railFoldSchedule === 'function') {
        root.__railFoldSchedule()
      }
    }, minDelay)
  }
}
