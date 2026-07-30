import { spawn } from 'node:child_process'
import fs from 'node:fs'

export function parseArgs(argv) {
  const args = {}
  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index]
    if (!current.startsWith('--')) continue

    const separator = current.indexOf('=')
    if (separator >= 0) {
      args[current.slice(2, separator)] = current.slice(separator + 1)
      continue
    }

    const key = current.slice(2)
    const next = argv[index + 1]
    if (!next || next.startsWith('--')) {
      args[key] = true
      continue
    }
    args[key] = next
    index += 1
  }
  return args
}

export function resolveTargetNames(value, targets) {
  if (!value || value === 'all') return Object.keys(targets)
  return value.split(',').map((item) => item.trim()).filter(Boolean)
}

export function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'"'"'`)}'`
}

export function timestamp() {
  return new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)
}

export function ensurePath(targetPath, label) {
  if (!fs.existsSync(targetPath)) throw new Error(`${label}不存在: ${targetPath}`)
}

export function logStep(message) {
  console.log(`\n[deploy] ${message}`)
}

export async function runLocal(command, cwd) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, { cwd, env: process.env, shell: true, stdio: 'inherit' })
    child.on('error', reject)
    child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`命令执行失败(${code}): ${command}`)))
  })
}

export async function waitForRemoteHealth(ssh, url, attempts = 20) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const result = await ssh.execCommand(`curl -fsS ${shellQuote(url)}`)
    if (result.code === 0) return result.stdout
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  throw new Error(`健康检查失败: ${url}`)
}
