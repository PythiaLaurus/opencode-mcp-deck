// Command invocations carry no client locale. An explicit server setting takes precedence.
export function mobileLabels(language: unknown) {
  const locale = typeof language === 'string' ? language : Intl.DateTimeFormat().resolvedOptions().locale
  const zh = /^zh(?:[-_]|$)/iu.test(locale)

  return {
    command: zh ? 'MCP Deck · 分组与开关' : 'MCP Deck · Groups & switches',
    list: zh ? '选择分组或服务' : 'Groups & servers',
    statusOnly: zh ? '服务状态（只读）' : 'Server status (read only)',
    readOnly: zh ? '只读' : 'Read only',
    empty: zh ? '没有服务' : 'No servers',
    local: zh ? '本地' : 'Local',
    ungrouped: zh ? '未分组' : 'Ungrouped',
    refresh: zh ? '刷新' : 'Refresh',
    close: zh ? '关闭' : 'Close',
    back: zh ? '返回' : 'Back',
    connect: zh ? '连接' : 'Connect',
    disconnect: zh ? '断开' : 'Disconnect',
    status: zh
      ? {
          connected: '已连接',
          disabled: '已关闭',
          failed: '连接失败',
          needs_auth: '需要登录',
          pending: '等待中',
          unknown: '未知',
        }
      : {
          connected: 'Connected',
          disabled: 'Off',
          failed: 'Failed',
          needs_auth: 'Sign in',
          pending: 'Pending',
          unknown: 'Unknown',
        },
    review: (action: string, target: string) =>
      zh ? `${action} ${target}？将影响本目录所有会话` : `${action} ${target}? Affects all sessions in this folder`,
    confirm: (action: string, names: string) => (zh ? `确认${action} ${names}` : `Confirm: ${action} ${names}`),
    unverified: (done: number, total: number) =>
      zh
        ? `已核实 ${done}/${total}，其余未确认，请刷新`
        : `Verified ${done}/${total}. Unverified changes, refresh to check.`,
  }
}

export type MobileLabels = ReturnType<typeof mobileLabels>
