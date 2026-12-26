const plugin = require('@opencode/plugin')
const { startGroupSync } = require('./group-sync')
const { watchPresentation } = require('./presentation')

module.exports = plugin.defineApp((ctx) => {
  startGroupSync(ctx)
  watchPresentation(ctx)
})
