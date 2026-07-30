import fs from 'node:fs'
import { NodeSSH } from 'node-ssh'

export function resolveServer(config, args) {
  const privateKeyPath = args['private-key'] || config.privateKey
  return {
    host: args.host || config.host,
    port: Number(args.port || config.port),
    username: args.username || config.username,
    password: args.password || config.password || undefined,
    privateKey: privateKeyPath ? fs.readFileSync(privateKeyPath, 'utf8') : undefined,
  }
}

export async function withSSH(server, handler) {
  if (!server.password && !server.privateKey) {
    throw new Error('缺少 SSH 凭证，请设置 NETUNNEL_SSH_PASSWORD 或 NETUNNEL_SSH_PRIVATE_KEY')
  }

  const ssh = new NodeSSH()
  try {
    await ssh.connect(server)
    return await handler(ssh)
  } finally {
    ssh.dispose()
  }
}

export async function execRemote(ssh, command) {
  const result = await ssh.execCommand(command)
  if (result.stdout) console.log(result.stdout)
  if (result.stderr) console.error(result.stderr)
  if (result.code !== 0) throw new Error(`远端命令失败(${result.code})`)
  return result
}
