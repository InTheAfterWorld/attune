import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { expect, it, vi } from 'vitest'
import { observeWindow } from '../../src/main/foreground'

vi.mock('electron', () => ({ powerMonitor: { getSystemIdleTime: () => 0 } }))
const spawn = vi.hoisted(() => vi.fn())
vi.mock('node:child_process', () => ({ spawn }))

it('rejects an expired reply between polls and ignores replies after revocation', () => {
  vi.useFakeTimers()
  const stdout = new PassThrough()
  const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout, kill: vi.fn() })
  spawn.mockReturnValue(child)
  const receive = vi.fn()
  const failed = vi.fn()
  try {
    const reply = () => stdout.write('{"app":"Editor","title":"Synthetic"}\n')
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
  } finally {
    vi.useRealTimers()
  }
})
