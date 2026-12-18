export type McpDeckTodoItem = {
  content: string
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled'
  priority?: 'high' | 'medium' | 'low'
}

export type McpDeckTodoState = { todos: McpDeckTodoItem[]; guidance: boolean }

export function normalizeTodoState(value: unknown): McpDeckTodoState {
  if (!value || typeof value !== 'object') return { todos: [], guidance: false }

  const state = value as Partial<McpDeckTodoState>
  const statuses = new Set(['pending', 'in_progress', 'completed', 'cancelled'])
  const priorities = new Set(['high', 'medium', 'low'])
  const todos = Array.isArray(state.todos)
    ? state.todos
        .filter(
          (item): item is McpDeckTodoItem =>
            item &&
            typeof item.content === 'string' &&
            item.content.trim().length > 0 &&
            item.content.length <= 512 &&
            statuses.has(item.status),
        )
        .slice(0, 100)
        .map((item) => ({
          content: item.content.trim(),
          status: item.status,
          ...(priorities.has(item.priority ?? '') && { priority: item.priority }),
        }))
    : []

  return { todos, guidance: state.guidance === true }
}

export function todoGuidance(state: McpDeckTodoState) {
  const lines = state.todos.map((todo) => `- [${todo.status}] ${todo.content}`)

  return [
    'MCP Deck Todo: when work has multiple steps, use mcp_deck_todo_write to keep the session Todo list current.',
    'Mark work in progress, completed, or cancelled as it changes; avoid claiming unfinished work is done.',
    ...(lines.length > 0 ? ['Current MCP Deck Todo items:', ...lines] : []),
  ].join('\n')
}
