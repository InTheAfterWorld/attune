import { useState, type ReactNode, type ReactElement, type ButtonHTMLAttributes } from 'react'
import { Popover, Dialog, Tooltip } from 'radix-ui'
import { Check, X } from 'lucide-react'
import { useData } from './state'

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
export function NumberField({
  value,
  save,
  min = 1,
  max = 600,
  label
}: {
  value: number
  save: (n: number) => void
  min?: number
  max?: number
  label: string
}) {
  return (
    <input
      key={value}
      type="number"
      aria-label={label}
      min={min}
      max={max}
      defaultValue={value}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
      onBlur={(e) => {
        if (!e.target.value || !e.target.validity.valid) e.target.value = String(value)
        else if (+e.target.value !== value) save(+e.target.value)
      }}
    />
  )
}
