import React from 'react'
import { createRailFoldEnhancer } from './session-enhancer.js'
import { CSS } from './styles.js'

export var inject = ['slots']

export function apply(ctx) {
  var RailFoldEnhancer = createRailFoldEnhancer(React)

  ctx.effect(function () {
    var style = document.createElement('style')
    style.setAttribute('data-rail-fold-style', '')
    style.textContent = CSS
    document.head.appendChild(style)
    return function () {
      style.remove()
    }
  }, 'rail-fold: transcript styles')

  ctx.slots.inject('conversation.composer.dock', function () {
    return ctx.slots.register({
      name: 'conversation.composer.dock',
      id: 'rail-fold-enhancer',
      order: 1000,
    }, RailFoldEnhancer)
  })
}
