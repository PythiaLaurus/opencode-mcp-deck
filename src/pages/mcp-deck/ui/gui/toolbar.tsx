import { GuiPinnedToolbar } from '../../../../features/pinned-toolbar/gui'

import { useMcpDeckGui } from './context'

export function McpDeckPinnedToolbar() {
  const services = useMcpDeckGui()

  return (
    <GuiPinnedToolbar
      ui={services.ui}
      model={services.toolbar}
      overflow={services.runtime.catalogs?.preferences.toolbarOverflow() ?? 'menu'}
      configure={services.onConfigurePin}
      manage={services.onManageToolbar}
    />
  )
}
