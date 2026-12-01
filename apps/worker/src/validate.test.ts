import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validate } from './validate.ts'

const projects = { site: ['https://site.test'] }
const ok = { project: 'site', message: '  hi  ' }

test('accepts good feedback and trims it', () => {
  const result = validate({ ...ok, pages: ['a', 'b'], email: 'a@b.c' }, projects, 'https://site.test')
  assert.equal(typeof result, 'object')
  assert.equal((result as { message: string }).message, 'hi')
})

test('rejects bad input', () => {
  assert.equal(validate(null, projects, 'https://site.test'), 'Body must be a JSON object')
  assert.equal(validate({ ...ok, project: 'nope' }, projects, 'https://site.test'), 'Unknown project')
  assert.equal(validate({ ...ok, project: 'toString' }, projects, 'https://site.test'), 'Unknown project')
  assert.equal(validate(ok, projects, 'https://evil.test'), 'Origin not allowed for this project')
  assert.equal(validate(ok, projects, null), 'Origin not allowed for this project')
  assert.equal(validate({ ...ok, message: '   ' }, projects, 'https://site.test'), 'Message is required')
  assert.equal(validate({ ...ok, email: 'nope' }, projects, 'https://site.test'), 'Email is not valid')
})

test('caps lengths', () => {
  const result = validate({ ...ok, message: 'x'.repeat(9000), pages: Array(20).fill('p') }, projects, 'https://site.test')
  assert.equal((result as { message: string }).message.length, 5000)
  assert.equal((result as { pages: string[] }).pages.length, 5)
})
