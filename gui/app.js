const plugin = require('@opencode/plugin')
const { startGroupSync } = require('./group-sync')

module.exports = plugin.defineApp(startGroupSync)
