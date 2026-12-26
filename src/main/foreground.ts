import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { join } from 'node:path'
import { powerMonitor } from 'electron'
import type { Signal } from '../domain/context'

export function observeWindow(
  resources: string,
  titles: boolean,
  exclusions: string,
  receive: (s: Signal) => void,
  failed: () => void
) {
  const child = spawn(
    join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    ['-NonInteractive', '-NoProfile', '-Command', readFileSync(join(resources, 'foreground.ps1'), 'utf8')],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }
  )
  let stopped = false,
    expires = 0
  const lines = createInterface({ input: child.stdout })
  function fail() {
    if (!stopped) {
      stop()
      failed()
    }
  }
  function sample() {
    if (expires) {
      if (performance.now() > expires) fail()
      return
    }
    expires = performance.now() + 7000
    child.stdin.write(
      JSON.stringify({ titles, owner: process.pid, exclusions: exclusions.split(',').map((x) => x.trim()) }) +
        '\n'
    )
  }
  const interval = setInterval(sample, 2500)
  function stop() {
    if (stopped) return
    stopped = true
    clearInterval(interval)
    lines.close()
    child.kill()
  }
  child.on('exit', fail).on('error', fail)
  child.stdin.on('error', fail)
  // readline detaches its input error handler on close, before the pipe necessarily shuts down.
  child.stdout.on('error', fail)
  lines.on('error', fail).on('close', fail)
  lines.on('line', (line) => {
    if (stopped) return
    if (!expires || performance.now() > expires) return fail()
    try {
      const { app, title, own } = JSON.parse(line)
      if (typeof app !== 'string' || typeof title !== 'string') return fail()
      expires = 0
      receive({
        app,
        own: own === true,
        title: titles ? title : undefined,
        idle: powerMonitor.getSystemIdleTime()
      })
    } catch {
      fail()
    }
  })
  sample()
  return stop
}
