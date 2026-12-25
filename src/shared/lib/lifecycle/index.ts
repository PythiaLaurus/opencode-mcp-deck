export type Notifications = {
  show(input: { title: string; message: string; variant: 'info' | 'success' | 'warning' | 'error' }): void
}
