import { SelectionMenu } from '../../../shared/ui'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

export function McpPresetActionsMenu(props: {
  api: TuiPluginApi
  name: string
  onApply: () => void
  onUpdate: () => void
  onRename: () => void
  onDelete: () => void
}) {
  return (
    <SelectionMenu
      api={props.api}
      title={props.name}
      options={[
        {
          title: 'Preview & apply',
          value: 'apply',
          description: 'review server changes before applying',
          icon: 'info',
        },
        { title: 'Update from current', value: 'update', description: 'replace the saved states', icon: 'save' },
        { title: 'Rename', value: 'rename', description: 'change the preset name', icon: 'edit' },
        { title: 'Delete', value: 'delete', description: 'remove this preset', icon: 'delete' },
      ]}
      onSelect={(option) => {
        switch (option.value) {
          case 'apply': {
            props.onApply()

            break
          }

          case 'update': {
            props.onUpdate()

            break
          }

          case 'rename': {
            props.onRename()

            break
          }

          default: {
            props.onDelete()
          }
        }
      }}
    />
  )
}
