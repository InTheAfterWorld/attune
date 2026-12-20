import { useState } from 'react'
import { format } from 'date-fns'
import { Progress } from './Insights'
import { ContextMenu } from 'radix-ui'
import {
  ChevronRight,
  CalendarPlus,
  Flag,
  Play,
  Plus,
  Clock3,
  Inbox,
  Trash2,
  MoreHorizontal,
  X,
  CornerDownLeft,
  ArrowUp,
  ArrowDown,
  ListTodo,
  NotebookPen
} from 'lucide-react'
import type { Task } from '../../shared/model'
import {
  dateKey,
  dueLabel,
  saveTask,
  newTask,
  span,
  send,
  useData,
  useUI,
  set,
  startTask,
  win,
  toast
} from './state'
import { CheckBox, Icon, NumberField, Pop, Sheet, SavedField } from './ui'

const priorities = ['None', 'Low', 'Medium', 'High']
type TaskPatch = Partial<Omit<Task, 'id' | 'subtasks'>>
function editTask(id: string, patch: TaskPatch) {
  return send({ type: 'editTask', id, patch })
}
function Details({ task: t, close, remove }: { task: Task; close: () => void; remove: () => void }) {
  const { sessions, clock } = useData()
  const patch = (values: TaskPatch) => editTask(t.id, values)
  const subtask = (index: number, change: { title: string } | { done: boolean } | null) =>
    send({ type: 'subtask', id: t.id, index, change })
  const history = sessions.filter((s) => s.taskId === t.id)
  const spent = history.reduce((sum, s) => sum + s.elapsed, 0)
  const fields = [
    ['next', 'Next step'],
    ['criteria', 'Completion criteria']
  ] as const
  const [step, edit] = useState('')
  return (
    <section className="task-detail">
      <div className="row between">
        <h3>Task details</h3>
        <Icon label="Close details" onClick={close}>
          <X />
        </Icon>
      </div>
      <SavedField
        name={t.id + '/title'}
        label="Task name"
        value={t.title}
        limit={200}
        className="editable task-heading"
        required
        save={(title) => patch({ title })}
      />
      <div className="detail-fields stack">
        <label>
          Due date
          <input type="date" value={t.due} onChange={(e) => patch({ due: e.target.value })} />
        </label>
        <label>
          Priority
          <select value={t.priority} onChange={(e) => patch({ priority: +e.target.value })}>
            {priorities.map((p, i) => (
              <option key={p} value={i}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label>
          Estimate (min)
          <NumberField
            name={t.id + '/estimate'}
            value={t.estimate}
            label="Estimate"
            min={0}
            max={10000}
            save={(estimate) => patch({ estimate })}
          />
        </label>
        <label>
          Time spent<span>{span(spent)}</span>
        </label>
      </div>
      {fields.map(([k, title]) => (
        <label key={k} className="field">
          {title}
          <SavedField
            name={t.id + '/' + k}
            label={title}
            value={t[k]}
            placeholder="Add details"
            save={(text, base) =>
              send({
                type: 'editTask',
                id: t.id,
                patch: { [k]: text },
                expectedNext: k === 'next' ? base : undefined
              })
            }
          />
        </label>
      ))}
      <h4>Subtasks</h4>
      {t.subtasks.map((s, i) => (
        <div className="subtask row" key={i}>
          <CheckBox label={s.title} on={s.done} change={() => subtask(i, { done: !s.done })} />
          <SavedField
            className={'editable ' + (s.done ? 'strike' : '')}
            name={t.id + '/subtask/' + i}
            label="Subtask"
            single
            required
            limit={200}
            value={s.title}
            save={(title) => subtask(i, { title })}
          />
          <Icon
            label="Remove subtask"
            onClick={() => {
              if (Object.keys(useUI.getState().edits).some((k) => k.startsWith(t.id + '/subtask/')))
                return toast('Save or discard subtask edits first.')
              subtask(i, null)
            }}
          >
            <X size={15} />
          </Icon>
        </div>
      ))}
      <form
        className="row"
        onSubmit={async (e) => {
          e.preventDefault()
          if (step.trim() && (await subtask(t.subtasks.length, { title: step }))) edit('')
        }}
      >
        <Plus />
        <input
          className="editable"
          placeholder="Add subtask"
          aria-label="Add subtask"
          maxLength={200}
          value={step}
          onChange={(e) => edit(e.target.value)}
        />
      </form>
      {history.length > 0 && (
        <>
          <h4>Progress history</h4>
          {history.map((s) => (
            <details className="task-history" key={s.id}>
              <summary>
                {format(s.end, 'MMM d · HH:mm')} · {s.outcome || span(s.elapsed)}
              </summary>
              <Progress session={s} />
            </details>
          ))}
        </>
      )}
      <div className="row task-actions">
        {!t.completed && (
          <button disabled={clock.phase !== 'ready'} className="primary" onClick={() => startTask(t.id)}>
            <Play />
            Start
          </button>
        )}
        <Icon label="Schedule" onClick={() => set({ page: 'Calendar', scheduleId: t.id })}>
          <CalendarPlus />
        </Icon>
        <Icon className="end" label="Delete task" onClick={remove}>
          <Trash2 />
        </Icon>
      </div>
    </section>
  )
}
function Parking() {
  const { thoughts } = useData()
  return (
    <>
      <button className="new-task row" onClick={() => win('capture')}>
        <Plus />
        Capture a thought
      </button>
      {!thoughts.length && (
        <div className="blank">
          <NotebookPen />
          No saved thoughts
        </div>
      )}
      {thoughts.map((t) => (
        <div className="task-row row" key={t.id}>
          <div className="grow">
            <div className="wrap">{t.text}</div>
            <small>{new Date(t.at).toLocaleString('en-US')}</small>
          </div>
          <button
            className="plain"
            onClick={async () => {
              if (await saveTask(newTask(t.text.slice(0, 200)))) {
                if (t.text.length <= 200) await send({ type: 'delete', kind: 'thought', id: t.id })
                set({ taskFilter: 'Inbox' })
                toast('Added to Inbox')
              }
            }}
          >
            <ListTodo />
            Add task
          </button>
          <Icon label="Delete thought" onClick={() => send({ type: 'delete', kind: 'thought', id: t.id })}>
            <Trash2 />
          </Icon>
        </div>
      ))}
    </>
  )
}
export function Tasks() {
  const { tasks, thoughts, clock, sessions } = useData()
  const [selected, select] = useState(''),
    [draft, edit] = useState(''),
    [deleting, remove] = useState<Task>()
  const [rename, renameTask] = useState('')
  const filter = useUI((s) => s.taskFilter)
  const today = dateKey()
  const tabs = ['Inbox', 'Today', 'Upcoming', 'Completed', 'Parking lot']
  function matches(t: Task, f: string) {
    if (f === 'Completed') return !!t.completed
    if (t.completed) return false
    return f === 'Inbox' ? !t.due : f === 'Upcoming' ? t.due > today : !!t.due && t.due <= today
  }
  const detail = tasks.find((t) => t.id === selected)
  const items = tasks.filter((t) => matches(t, filter))
  const parking = filter === 'Parking lot'
  const schedule = (id: string) => set({ page: 'Calendar', scheduleId: id })
  async function create() {
    if (!draft.trim()) return
    const due =
      filter === 'Today'
        ? today
        : filter === 'Upcoming'
          ? dateKey(new Date().setDate(new Date().getDate() + 1))
          : ''
    const task = newTask(draft, due)
    if (await saveTask(task)) {
      edit('')
      if (filter === 'Completed') set({ taskFilter: 'Inbox' })
      if (detail) select(task.id)
    }
  }
  return (
    <div className={'tasks ' + (detail ? 'split' : '')}>
      <section className="task-list">
        <div className="tabs">
          {tabs.map((f) => (
            <button
              key={f}
              aria-label={f}
              aria-pressed={filter === f}
              onClick={() => {
                select('')
                set({ taskFilter: f })
              }}
            >
              {f}
              <small>
                {f === 'Parking lot' ? thoughts.length : tasks.filter((t) => matches(t, f)).length}
              </small>
            </button>
          ))}
        </div>
        {parking ? (
          <Parking />
        ) : (
          <>
            <form
              className="new-task row"
              onSubmit={(e) => {
                e.preventDefault()
                create()
              }}
            >
              <Plus />
              <input
                aria-label="Add task"
                className="editable"
                placeholder="Add task"
                value={draft}
                maxLength={200}
                id="new-task"
                onChange={(e) => edit(e.target.value)}
              />
              {draft ? (
                <Icon label="Create task" onClick={create}>
                  <CornerDownLeft />
                </Icon>
              ) : (
                <kbd>Ctrl N</kbd>
              )}
            </form>
            {!items.length && (
              <div className="blank">
                <Inbox />
                {filter === 'Completed' ? 'No completed tasks' : 'No tasks'}
              </div>
            )}
            {items.map((t, index) => {
              const spent = sessions.filter((s) => s.taskId === t.id).reduce((n, s) => n + s.elapsed, 0)
              const actions = [
                { label: 'Edit details', icon: ChevronRight, fn: () => select(t.id) },
                { label: 'Schedule', icon: CalendarPlus, fn: () => schedule(t.id) },
                {
                  label: 'Move up',
                  icon: ArrowUp,
                  fn: () => send({ type: 'move', id: t.id, before: items[index - 1]?.id }),
                  disabled: index === 0
                },
                {
                  label: 'Move down',
                  icon: ArrowDown,
                  fn: () => send({ type: 'move', id: items[index + 1]?.id, before: t.id }),
                  disabled: index === items.length - 1
                },
                { label: 'Delete', icon: Trash2, fn: () => remove(t) }
              ]
              return (
                <ContextMenu.Root key={t.id}>
                  <ContextMenu.Trigger asChild>
                    <div
                      className={'task-row row ' + (selected === t.id ? 'selected' : '')}
                      draggable={rename !== t.id}
                      onDragStart={(e) => e.dataTransfer.setData('task', t.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault()
                        const id = e.dataTransfer.getData('task')
                        if (id) send({ type: 'move', id, before: t.id })
                      }}
                    >
                      <CheckBox
                        label={'Complete ' + t.title}
                        on={!!t.completed}
                        change={() => editTask(t.id, { completed: t.completed ? null : Date.now() })}
                      />
                      {rename === t.id ? (
                        <input
                          autoFocus
                          aria-label="Rename"
                          className="editable"
                          maxLength={200}
                          defaultValue={t.title}
                          onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing) return
                            if (e.key === 'Enter') e.currentTarget.blur()
                            if (e.key === 'Escape') {
                              e.currentTarget.value = t.title
                              e.currentTarget.blur()
                            }
                          }}
                          onBlur={async (e) => {
                            const title = e.target.value.trim()
                            if (!title || title === t.title || (await editTask(t.id, { title })))
                              renameTask('')
                          }}
                        />
                      ) : (
                        <button
                          className={'row-title ellipsis ' + (t.completed ? 'strike' : '')}
                          onDoubleClick={() => renameTask(t.id)}
                          onClick={() => select(t.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'F2') renameTask(t.id)
                          }}
                        >
                          {t.title}
                        </button>
                      )}
                      {t.subtasks.length > 0 && (
                        <small>
                          {t.subtasks.filter((s) => s.done).length}/{t.subtasks.length}
                        </small>
                      )}
                      {t.priority > 0 && <Flag size={14} className={'priority p' + t.priority} />}
                      {(!!spent || !!t.estimate) && (
                        <span className="row task-time">
                          <Clock3 size={13} />
                          {spent ? span(spent) : ''}
                          {t.estimate ? (spent ? ' / ' : '') + t.estimate + 'm' : ''}
                        </span>
                      )}
                      {t.due && filter !== 'Today' && <small>{dueLabel(t.due)}</small>}
                      {filter === 'Today' && t.due && t.due < today && !t.completed && (
                        <small className="warning">{dueLabel(t.due)}</small>
                      )}
                      {!t.completed && (
                        <Icon
                          label={'Start ' + t.title}
                          className="row-play"
                          disabled={clock.phase !== 'ready'}
                          onClick={() => startTask(t.id)}
                        >
                          <Play size={15} />
                        </Icon>
                      )}
                      <Pop
                        align="end"
                        trigger={
                          <button className="icon" aria-label="Task options">
                            <MoreHorizontal />
                          </button>
                        }
                      >
                        {(close) =>
                          actions.map((a) => (
                            <button
                              className="menu-item"
                              key={a.label}
                              disabled={a.disabled}
                              onClick={() => {
                                a.fn()
                                close()
                              }}
                            >
                              <a.icon />
                              {a.label}
                            </button>
                          ))
                        }
                      </Pop>
                    </div>
                  </ContextMenu.Trigger>
                  <ContextMenu.Portal>
                    <ContextMenu.Content className="pop">
                      {actions.map((a) => (
                        <ContextMenu.Item
                          key={a.label}
                          className="menu-item"
                          disabled={a.disabled}
                          onSelect={a.fn}
                        >
                          <a.icon />
                          {a.label}
                        </ContextMenu.Item>
                      ))}
                    </ContextMenu.Content>
                  </ContextMenu.Portal>
                </ContextMenu.Root>
              )
            })}
          </>
        )}
      </section>
      {detail && (
        <Details key={detail.id} task={detail} close={() => select('')} remove={() => remove(detail)} />
      )}
      {deleting && (
        <Sheet title="Delete task?" close={() => remove(undefined)}>
          <p className="wrap">
            Delete “{deleting.title}”, its subtasks, blocks and rules? Linked sessions (
            {sessions.filter((s) => s.taskId === deleting.id).length}) will lose their titles, notes, side
            trips, progress and next steps. Time and outcomes will stay.
          </p>
          <div className="row end">
            <button className="plain" onClick={() => remove(undefined)}>
              Cancel
            </button>
            <button
              className="danger"
              onClick={async () => {
                if (await send({ type: 'delete', kind: 'task', id: deleting.id })) {
                  const edits = { ...useUI.getState().edits }
                  for (const key of Object.keys(edits))
                    if (key.startsWith(deleting.id + '/')) delete edits[key]
                  set({ edits })
                  remove(undefined)
                }
              }}
            >
              Delete
            </button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
