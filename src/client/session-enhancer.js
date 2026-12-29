import { THINK_PREVIEW_CLASS } from './constants.js'
import { escapeAttr, findChatFlow } from './dom-utils.js'
import { bindFileRowActions, unbindFileRowActions } from './file-row-actions.js'
import { enhanceAssistantNode, enhanceToolNode, syncLiveProgramFolds } from './node-enhancers.js'
import { clearSubcallDiffs } from './subcall-diff.js'
import {
  bindTurnFoldToggle,
  restoreOriginalTurnAttrs,
  syncAllTurnProcesses,
  syncAllTurnSegments,
  syncTurnResponses,
} from './turn-folding.js'
import { syncAllTurnStats } from './turn-stats.js'

export function enhanceSession(root, nodes) {
  var fresh = !root.hasAttribute('data-rail-fold-root')
  if (fresh) root.setAttribute('data-rail-fold-root', '')
  bindFileRowActions(root)
  bindTurnFoldToggle(root)
  var wrappers = root.querySelectorAll('[data-chat-node-key]')
  for (var index = 0; index < wrappers.length; index += 1) {
    var wrapper = wrappers[index]
    var key = wrapper.getAttribute('data-chat-node-key')
    if (!key) continue
    var node = nodes.get(key)
    if (!node) continue
    if (!fresh && wrapper.__railFoldNode === node) continue
    wrapper.__railFoldNode = node
    if (node.kind === 'assistant-step') enhanceAssistantNode(wrapper, node)
    else if (node.kind === 'tool-call') enhanceToolNode(wrapper, node)
  }
  syncTurnResponses(root)
  syncAllTurnSegments(root)
  syncAllTurnProcesses(root)
  syncAllTurnStats(root)
  syncLiveProgramFolds(root)
}

export function removeSessionDom(sessionId) {
  var flow = findChatFlow(sessionId)
  if (!flow) {
    var containers = document.querySelectorAll('[data-conversation-session]')
    for (var index = 0; index < containers.length; index += 1) {
      if (containers[index].getAttribute('data-conversation-session') === sessionId) {
        flow = containers[index]
        break
      }
    }
  }
  if (!flow) return
  unbindFileRowActions(flow)
  clearSubcallDiffs(flow)
  if (flow.__railFoldClick) {
    flow.removeEventListener('click', flow.__railFoldClick, true)
    flow.__railFoldClick = undefined
  }
  if (flow.__railFoldCollapseTimer) {
    clearTimeout(flow.__railFoldCollapseTimer)
    flow.__railFoldCollapseTimer = 0
  }
  flow.__railFoldSchedule = undefined
  flow.__railFoldOpenTurns = undefined
  flow.__railFoldManualTurns = undefined
  flow.__railFoldOpenSegments = undefined
  flow.__railFoldManualPrograms = undefined
  flow.__railFoldAutoExpandedPrograms = undefined
  flow.__railFoldAutoCollapsedPrograms = undefined
  var segRows = flow.querySelectorAll('[data-rail-fold-seg-row]')
  for (var segRowIndex = 0; segRowIndex < segRows.length; segRowIndex += 1) {
    segRows[segRowIndex].__railFoldSeg = undefined
    segRows[segRowIndex].remove()
  }
  var managed = flow.querySelectorAll('button[data-rail-fold-turn-managed]')
  for (var managedIndex = 0; managedIndex < managed.length; managedIndex += 1) {
    restoreOriginalTurnAttrs(managed[managedIndex])
    managed[managedIndex].removeAttribute('data-rail-fold-turn-managed')
    managed[managedIndex].removeAttribute('data-rail-fold-turn-open')
  }
  var collapsedGroups = flow.querySelectorAll('[data-rail-fold-group-collapsed]')
  for (var groupIndex = 0; groupIndex < collapsedGroups.length; groupIndex += 1) {
    collapsedGroups[groupIndex].removeAttribute('data-rail-fold-group-collapsed')
  }
  var waves = flow.querySelectorAll('.dsh-rail-fold-wave')
  for (var waveIndex = 0; waveIndex < waves.length; waveIndex += 1) waves[waveIndex].remove()
  var previews = flow.querySelectorAll('.' + THINK_PREVIEW_CLASS)
  for (var previewIndex = 0; previewIndex < previews.length; previewIndex += 1) previews[previewIndex].remove()
  var statsNodes = flow.querySelectorAll('[data-rail-fold-turn-stats], [data-rail-fold-call-count]')
  for (var statsIndex = 0; statsIndex < statsNodes.length; statsIndex += 1) statsNodes[statsIndex].remove()
  var statusButtons = flow.querySelectorAll('[data-rail-fold-turn-status]')
  for (var statusIndex = 0; statusIndex < statusButtons.length; statusIndex += 1) {
    statusButtons[statusIndex].removeAttribute('data-rail-fold-turn-status')
  }
  var originals = flow.querySelectorAll('[data-rail-fold-original-text]')
  for (var originalIndex = 0; originalIndex < originals.length; originalIndex += 1) {
    var originalNode = originals[originalIndex]
    var originalText = originalNode.getAttribute('data-rail-fold-original-text')
    if (originalNode.hasAttribute('data-shimmer-text')) {
      originalNode.setAttribute('data-shimmer-text', originalText)
    } else {
      originalNode.textContent = originalText
    }
    originalNode.removeAttribute('data-rail-fold-original-text')
  }
  var marked = flow.querySelectorAll(
    '[data-rail-fold-hidden], [data-rail-fold-think-title], [data-rail-fold-think-summary],'
    + ' [data-rail-fold-tool-row], [data-rail-fold-tool-title], [data-rail-fold-prog-desc], [data-rail-fold-tool-summary],'
    + ' [data-rail-fold-tool-sep], [data-rail-fold-label], [data-rail-fold-turn-label],'
    + ' [data-rail-fold-batch], [data-rail-fold-batch-row], [data-rail-fold-avatar],'
    + ' [data-rail-fold-intermediate], [data-rail-fold-has-reply]'
  )
  var attrs = [
    'data-rail-fold-hidden',
    'data-rail-fold-think-title',
    'data-rail-fold-think-summary',
    'data-rail-fold-tool-row',
    'data-rail-fold-tool-title',
    'data-rail-fold-prog-desc',
    'data-rail-fold-tool-summary',
    'data-rail-fold-tool-sep',
    'data-rail-fold-label',
    'data-rail-fold-turn-label',
    'data-rail-fold-batch',
    'data-rail-fold-batch-meta',
    'data-rail-fold-batch-row',
    'data-rail-fold-avatar',
    'data-rail-fold-intermediate',
    'data-rail-fold-has-reply',
  ]
  for (var markedIndex = 0; markedIndex < marked.length; markedIndex += 1) {
    for (var attrIndex = 0; attrIndex < attrs.length; attrIndex += 1) {
      marked[markedIndex].removeAttribute(attrs[attrIndex])
    }
  }
  var previewing = flow.querySelectorAll('.dsh-rail-fold-has-preview')
  for (var thinkIndex = 0; thinkIndex < previewing.length; thinkIndex += 1) {
    previewing[thinkIndex].classList.remove('dsh-rail-fold-has-preview')
  }
  flow.removeAttribute('data-rail-fold-root')
}

export function createRailFoldEnhancer(React) {
  return function RailFoldEnhancer(props) {
    var useChat = props.useChat
    var sessionId = props.sessionId
    var order = useChat(function (snapshot) { return snapshot.order })
    var nodes = useChat(function (snapshot) { return snapshot.nodes })

    React.useEffect(function () {
      if (!sessionId) return undefined
      var disposed = false
      var scheduled = 0
      var observer = null
      var observedRoot = null
      var observing = null
      var unsubscribe = []
      var observeOptions = {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['data-open', 'hidden', 'data-expanded', 'data-expandable', 'data-state', 'disabled'],
      }

      var schedule = function () {
        if (disposed || scheduled) return
        scheduled = requestAnimationFrame(function () {
          scheduled = 0
          applyNow()
        })
      }

      var invalidate = function (node) {
        var element = node && node.nodeType === 1 ? node : node ? node.parentElement : null
        if (!element || typeof element.closest !== 'function') return false
        var wrapper = element.closest('[data-chat-node-key]')
        if (!wrapper) return false
        wrapper.__railFoldNode = undefined
        return true
      }

      var onMutations = function (records) {
        if (observedRoot === null) {
          schedule()
          return
        }
        var changed = false
        for (var recordIndex = 0; recordIndex < records.length; recordIndex += 1) {
          var record = records[recordIndex]
          if (invalidate(record.target)) changed = true
          if (record.type !== 'childList') continue
          var added = record.addedNodes
          for (var addedIndex = 0; addedIndex < added.length; addedIndex += 1) {
            var node = added[addedIndex]
            if (!node || node.nodeType !== 1) continue
            if (invalidate(node)) changed = true
            var nested = node.querySelectorAll('[data-chat-node-key]')
            for (var nestedIndex = 0; nestedIndex < nested.length; nestedIndex += 1) {
              nested[nestedIndex].__railFoldNode = undefined
              changed = true
            }
          }
        }
        if (changed) schedule()
      }

      observer = new MutationObserver(onMutations)

      var attachRoot = function (root) {
        var target = root || document.body
        if (observing === target) return
        if (observer) observer.disconnect()
        observedRoot = root
        observing = target
        if (!observer) return
        observer.observe(root || document.body, root ? observeOptions : { subtree: true, childList: true })
      }

      var applyNow = function () {
        if (disposed) return
        var root = observedRoot || findChatFlow(sessionId)
        if (!root) return
        root.__railFoldSchedule = schedule
        attachRoot(root)
        if (observer) observer.disconnect()
        enhanceSession(root, nodes)
        if (observer) observer.observe(root, observeOptions)
      }

      var invalidateKey = function (key) {
        var root = observedRoot || findChatFlow(sessionId)
        if (!root) return
        var wrappers = root.querySelectorAll('[data-chat-node-key="' + escapeAttr(key) + '"]')
        for (var wrapperIndex = 0; wrapperIndex < wrappers.length; wrapperIndex += 1) {
          wrappers[wrapperIndex].__railFoldNode = undefined
        }
      }

      attachRoot(findChatFlow(sessionId))
      for (var index = 0; index < order.length; index += 1) {
        var source = nodes.source(order[index])
        if (!source || typeof source.subscribe !== 'function') continue
        unsubscribe.push((function (key, nodeSource) {
          return nodeSource.subscribe(function () {
            invalidateKey(key)
            schedule()
          })
        })(order[index], source))
      }
      applyNow()

      return function () {
        disposed = true
        if (scheduled) cancelAnimationFrame(scheduled)
        if (observedRoot && observedRoot.__railFoldCollapseTimer) {
          clearTimeout(observedRoot.__railFoldCollapseTimer)
          observedRoot.__railFoldCollapseTimer = 0
        }
        if (observer) observer.disconnect()
        for (var index = 0; index < unsubscribe.length; index += 1) unsubscribe[index]()
      }
    }, [order, nodes, sessionId])

    React.useEffect(function () {
      return function () {
        if (sessionId) removeSessionDom(sessionId)
      }
    }, [sessionId])

    return null
  }
}
