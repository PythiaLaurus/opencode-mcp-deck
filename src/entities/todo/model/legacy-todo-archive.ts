import { McpDeckTodoRpc } from './todo-rpc'
import { normalizeTodoState } from './todo-state'

import type { Rpc } from '@opencode/schema/rpc'

export const LegacyTodoArchiveRpc = {
  id: McpDeckTodoRpc.id,
  methods: { list: McpDeckTodoRpc.methods.list },
  events: {},
} as const satisfies Rpc.PortableDefinition

export async function readLegacyTodoArchive(get: (key: string) => Promise<unknown>, sessionID: string) {
  return normalizeTodoState(await get(`session.todo.${sessionID}`))
}
