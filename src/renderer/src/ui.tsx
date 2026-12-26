import { useState, type ReactNode, type ReactElement, type ButtonHTMLAttributes } from 'react'
import { Popover, Dialog, Tooltip } from 'radix-ui'
import { Check, X } from 'lucide-react'
import { useData, useUI, set, type PendingEdit } from './state'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { label: string }
export function Icon({ label, children, className = '', ...rest }: Props) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button type="button" className={'icon ' + className} aria-label={label} {...rest}>
          {children}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tip" sideOffset={5}>
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
export function Pop({
  trigger,
  children,
  align = 'center',
  side = 'bottom',
  className = ''
}: {
  trigger: ReactElement
  children: ReactNode | ((close: () => void) => ReactNode)
  align?: 'start' | 'end' | 'center'
  side?: 'top' | 'bottom' | 'left' | 'right'
  className?: string
}) {
  const [open, toggle] = useState(false)
  return (
    <Popover.Root open={open} onOpenChange={toggle}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side={side}
          sideOffset={7}
          collisionPadding={10}
          align={align}
          className={'pop ' + className}
        >
          {typeof children === 'function' ? children(() => toggle(false)) : children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content aria-describedby={undefined} className="dialog">
          <div className="row between">
            <Dialog.Title>{title}</Dialog.Title>
            <Icon label="Close" onClick={close}>
              <X />
            </Icon>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function Seg<T extends string>({
  value,
  options,
  change
}: {
  value: T
  options: readonly T[]
  change: (v: T) => void
}) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={o === value} onClick={() => change(o)}>
          {o}
        </button>
      ))}
    </div>
  )
}
export function TaskSelect({
  id,
  change,
  label = 'No task'
}: {
  id: string | null
  change: (id: string | null) => void
  label?: string
}) {
  const tasks = useData().tasks
  return (
    <select aria-label="Task" value={id ?? ''} onChange={(e) => change(e.target.value || null)}>
      <option value="">{label}</option>
      {tasks
        .filter((t) => !t.completed || t.id === id)
        .map((t) => (
          <option key={t.id} value={t.id}>
            {t.title}
          </option>
        ))}
    </select>
  )
}
export function Switch({ label, on, change }: { label: string; on: boolean; change: (v: boolean) => void }) {
  return (
    <button role="switch" aria-label={label} aria-checked={on} className="switch" onClick={() => change(!on)}>
      <span />
    </button>
  )
}
export function CheckBox({ label, on, change }: { label: string; on: boolean; change: () => void }) {
  return (
    <button
      type="button"
      className="check"
      role="checkbox"
      aria-checked={on}
      aria-label={label}
      onClick={change}
    >
      {on && <Check size={13} />}
    </button>
  )
}
// Keep failed blur edits outside the page so switching views cannot erase the input.
export function SavedField({
  name,
  label,
  value,
  save,
  limit = 600,
  className,
  required,
  placeholder,
  number,
  single
}: {
  name: string
  label: string
  value: string
  save: (text: string, base: string) => Promise<boolean>
  limit?: number
  className?: string
  required?: boolean
  placeholder?: string
  number?: { min: number; max: number }
  single?: boolean
}) {
  const edit = useUI((s) => s.edits[name])
  const changed = edit && edit.base !== value && edit.text.trim() !== value
  const failed = edit?.status === 'failed' || (changed && edit.status !== 'saving')
  function replace(item?: PendingEdit) {
    const edits = { ...useUI.getState().edits }
    if (item) edits[name] = item
    else delete edits[name]
    set({ edits })
  }
  async function submit() {
    if (!edit || edit.status === 'saving') return
    const text = edit.text.trim()
    if ((required && !text) || text === value) return replace()
    const pending = { ...edit, status: 'saving' } as const
    replace(pending)
    const ok = await save(text, value)
    if (useUI.getState().edits[name] === pending) replace(ok ? undefined : { ...edit, status: 'failed' })
  }
  const props = {
    className,
    'aria-label': label,
    'aria-invalid': !!failed,
    placeholder,
    value: edit?.text ?? value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      replace({ text: e.target.value, base: edit?.base ?? value, status: 'editing' }),
    onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (number && (!e.target.value || !e.target.validity.valid)) replace()
      else if (!failed) submit()
    }
  }
  return (
    <>
      {number || single ? (
        <input
          {...props}
          type={number ? 'number' : 'text'}
          {...number}
          maxLength={number ? undefined : limit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
          }}
        />
      ) : (
        <textarea {...props} maxLength={limit} rows={2} />
      )}
      {edit?.status === 'saving' ? (
        <small role="status">Saving…</small>
      ) : (
        failed && (
          <span className="save-failure" role="alert">
            {changed ? 'Saved value changed: ' + (value || '(empty)') : 'Not saved'}
            <button className="soft" type="button" onClick={submit}>
              {changed ? 'Keep edit' : 'Retry'}
            </button>
            <button className="plain" type="button" onClick={() => replace()}>
              Use saved
            </button>
          </span>
        )
      )}
    </>
  )
}

export function NumberField({
  name,
  value,
  save,
  min = 1,
  max = 600,
  label
}: {
  value: number
  name: string
  save: (n: number) => Promise<boolean>
  min?: number
  max?: number
  label: string
}) {
  return (
    <SavedField
      name={name}
      label={label}
      value={String(value)}
      number={{ min, max }}
      save={(v) => save(+v)}
    />
  )
}
