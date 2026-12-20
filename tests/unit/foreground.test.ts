import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { observeWindow } from '../../src/main/foreground'

vi.mock('electron', () => ({ powerMonitor: { getSystemIdleTime: () => 0 } }))
const spawn = vi.hoisted(() => vi.fn())
vi.mock('node:child_process', () => ({ spawn }))

function helper() {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    kill: vi.fn()
  })
  spawn.mockReturnValueOnce(child)
  return child
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

it('rejects an expired reply between polls', () => {
  const child = helper()
  const receive = vi.fn()
  const failed = vi.fn()
  const reply = () => child.stdout.write('{"app":"Editor","title":"Synthetic"}\n')
  const stop = observeWindow('resources', false, '', receive, failed)
  reply()
  expect(receive).toHaveBeenCalledWith(expect.objectContaining({ app: 'Editor', title: undefined }))
  vi.advanceTimersByTime(9600)
  reply()
  expect(failed).toHaveBeenCalledOnce()
  expect(receive).toHaveBeenCalledTimes(1)
  expect(child.kill).toHaveBeenCalledOnce()
  stop()
  reply()
  expect(receive).toHaveBeenCalledTimes(1)
})

it('drops a pending title reply and late errors after switching to app-only access', async () => {
  const old = helper()
  const current = helper()
  const receive = vi.fn()
  const failed = vi.fn()
  const revoke = observeWindow('resources', true, '', receive, failed)
  expect(JSON.parse(old.stdin.read())).toMatchObject({ titles: true })
  old.stdout.write('{"app":"Old","title":"Pending')
  const pending = Promise.resolve().then(() => {
    old.stdout.write('"}\n')
    old.emit('exit', 1)
    old.stdin.emit('error', new Error('Late write failure'))
    old.stdout.emit('error', new Error('Late read failure'))
  })
  revoke()
  revoke()
  const stop = observeWindow('resources', false, '', receive, failed)
  expect(JSON.parse(current.stdin.read())).toMatchObject({ titles: false })
  await pending
  expect(old.kill).toHaveBeenCalledOnce()
  expect(receive).not.toHaveBeenCalled()
  expect(failed).not.toHaveBeenCalled()
  current.stdout.write('{"app":"New","title":"Discard"}\n')
  expect(receive).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ app: 'New', title: undefined }))
  stop()
  vi.advanceTimersByTime(10000)
  expect(old.stdin.read()).toBeNull()
  expect(current.stdin.read()).toBeNull()
  expect(current.kill).toHaveBeenCalledOnce()
  expect(failed).not.toHaveBeenCalled()
})

it.each(['error', 'end'])('revokes immediately on helper output %s before process exit', (event) => {
  const child = helper()
  const failed = vi.fn()
  observeWindow('resources', true, '', vi.fn(), failed)
  if (event === 'error') child.stdout.emit('error', new Error('Broken read pipe'))
  else child.stdout.emit('end')
  expect(failed).toHaveBeenCalledOnce()
  expect(child.kill).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
  child.emit('exit', 1)
  expect(failed).toHaveBeenCalledOnce()
})
