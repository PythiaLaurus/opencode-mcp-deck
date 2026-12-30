import { normalizeGroupStorageValue, parseServerGroupIdentity } from '../../../entities/preferences'
import { SelectionMenu, useDialogs } from '../../../shared/ui'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

const RESERVED_TUI_GROUPS = new Set(['favorites', 'ungrouped'])

export function GroupAssignmentDialog(props: {
  api: TuiPluginApi
  title: string
  assigned: () => string | undefined
  groups: () => readonly string[]
  onAssign: (group?: string) => void
}) {
  const dialogs = useDialogs(props.api)
  const options = () => [
    ...props.groups().map((group) => ({
      title: group,
      value: `:${group}`,
      description: group === props.assigned() ? 'Current' : 'Existing group',
    })),
    { title: 'Create new group', value: '+', description: 'Type a name' },
    { title: 'Ungrouped', value: ':', description: props.assigned() ? 'Remove assignment' : 'No group' },
  ]

  return (
    <SelectionMenu
      api={props.api}
      title={props.title}
      options={options()}
      onSelect={(option) => {
        if (option.value !== '+') {
          props.onAssign(option.value.slice(1) || undefined)
          dialogs.back()

          return
        }

        dialogs.prompt({
          title: props.title,
          value: '',
          onConfirm(value) {
            const trimmed = value.trim()

            if (!trimmed) throw new Error('Group name is required')

            const normalized = normalizeGroupStorageValue(trimmed)

            if (!normalized || parseServerGroupIdentity(normalized)) throw new Error('This group name is reserved')

            if (RESERVED_TUI_GROUPS.has(normalized.toLocaleLowerCase())) throw new Error('This group name is reserved')

            props.onAssign(normalized)
            dialogs.back()
            dialogs.back()
          },
        })
      }}
    />
  )
}
