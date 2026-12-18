import { SelectionMenu } from '../../../shared/ui'

import type { TuiPluginApi } from '@opencode-ai/plugin/tui'

export function PresetConfirmMenu(props: {
  api: TuiPluginApi
  title: string
  description: string
  confirmLabel: string
  confirmDescription: string
  confirmIcon: 'save' | 'delete'
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <SelectionMenu
      api={props.api}
      title={props.title}
      description={props.description}
      options={[
        { title: 'Cancel', value: 'cancel', description: 'Go back without changes', icon: 'close' },
        {
          title: props.confirmLabel,
          value: 'confirm',
          description: props.confirmDescription,
          icon: props.confirmIcon,
        },
      ]}
      onSelect={(choice) => (choice.value === 'confirm' ? props.onConfirm() : props.onCancel())}
    />
  )
}
