import { deployConfig } from './deploy.config.mjs'
import { parseArgs } from './shared.mjs'
import { execRemote, resolveServer, withSSH } from './ssh.mjs'

const args = parseArgs(process.argv.slice(2))
const command = String(args.command || '').trim()

if (!command) {
  console.error('用法: node deploy/remote-exec.mjs --command "systemctl status netunnel-server --no-pager"')
  process.exit(1)
}

withSSH(resolveServer(deployConfig.server, args), (ssh) => execRemote(ssh, command)).catch((error) => {
  console.error(`\n[remote-exec] 失败: ${error.message}`)
  process.exit(1)
})
