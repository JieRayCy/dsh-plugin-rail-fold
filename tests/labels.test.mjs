import assert from 'node:assert/strict'
import test from 'node:test'
import {
  englishTurnProcessText,
  humanizeToolLabel,
  reasoningLines,
} from '../src/client/labels.js'

test('reasoningLines strips markdown bold markers and blank lines', () => {
  assert.deepEqual(
    reasoningLines('**First step**\n\n  Second line  \r\n'),
    ['First step', 'Second line'],
  )
})

test('humanizeToolLabel normalizes underscores and hyphens to Title Case', () => {
  assert.equal(humanizeToolLabel('read_file'), 'Read File')
  assert.equal(humanizeToolLabel('web-search'), 'Web Search')
  assert.equal(humanizeToolLabel(''), 'Tool')
})

test('englishTurnProcessText normalizes Chinese and English turn summaries', () => {
  assert.equal(englishTurnProcessText('已完成，用时 1 分 12 秒'), 'Thought for 1m 12s')
  assert.equal(englishTurnProcessText('处理失败'), 'Failed')
  assert.equal(englishTurnProcessText('已停止'), 'Stopped')
  assert.equal(englishTurnProcessText('Completed in 4s'), 'Thought for 4s')
})
