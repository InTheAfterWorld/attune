import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge } from '../shared/model'

function subscribe<T>(name: string, handler: (value: T) => void) {
  const listener = (_: Electron.IpcRendererEvent, v: T) => handler(v)
  ipcRenderer.on(name, listener)
  return () => ipcRenderer.removeListener(name, listener)
}
const bridge: Bridge = {
  send: (cmd) => ipcRenderer.invoke('command', cmd),
  read: () => ipcRenderer.invoke('snapshot'),
  watch: (handler) => subscribe('changed', handler),
  notice: (handler) => subscribe('notice', handler)
}
contextBridge.exposeInMainWorld('attune', bridge)
