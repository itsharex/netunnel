import fs from 'node:fs'
import path from 'node:path'
import { deployConfig } from './deploy.config.mjs'
import { resolveServer, execRemote, withSSH } from './ssh.mjs'
import { ensurePath, logStep, parseArgs, resolveTargetNames, runLocal, shellQuote, timestamp, waitForRemoteHealth } from './shared.mjs'

async function createArchive(target, stamp, skipBuild) {
  fs.mkdirSync(deployConfig.artifactsDir, { recursive: true })
  const archive = path.join(deployConfig.artifactsDir, `${target.name}-${stamp}.tar.gz`)
  const archiveArg = path.relative(deployConfig.projectRoot, archive).replaceAll('\\', '/')
  const sourceArg = path.relative(deployConfig.projectRoot, target.sourceDir).replaceAll('\\', '/')
  fs.rmSync(archive, { force: true })

  if (target.name === 'docs-site') {
    if (!skipBuild) await runLocal(target.buildCommand, deployConfig.projectRoot)
    ensurePath(target.sourceDir, '文档站构建产物')
    await runLocal(`tar -czf "${archiveArg}" -C "${sourceArg}" .`, deployConfig.projectRoot)
    return archive
  }

  ensurePath(target.sourceDir, '后端源码目录')
  await runLocal(
    `tar -czf "${archiveArg}" -C "${sourceArg}" go.mod go.sum cmd internal sql`,
    deployConfig.projectRoot,
  )
  return archive
}

async function deployDocs(ssh, target, archive, stamp) {
  const remoteArchive = `/tmp/netunnel-docs-site-${stamp}.tar.gz`
  const stage = `${target.remoteDir}.new-${stamp}`
  const backup = `${target.remoteDir}.backup-${stamp}`
  await ssh.putFile(archive, remoteArchive)
  await execRemote(ssh, [
    'set -e',
    `rm -rf ${shellQuote(stage)}`,
    `mkdir -p ${shellQuote(stage)}`,
    `tar -xzf ${shellQuote(remoteArchive)} -C ${shellQuote(stage)}`,
    `test -f ${shellQuote(`${stage}/index.html`)}`,
    `test ! -d ${shellQuote(target.remoteDir)} || mv ${shellQuote(target.remoteDir)} ${shellQuote(backup)}`,
    `mv ${shellQuote(stage)} ${shellQuote(target.remoteDir)}`,
    `rm -f ${shellQuote(remoteArchive)}`,
    `find ${shellQuote(path.posix.dirname(target.remoteDir))} -maxdepth 1 -type d -name 'docs.backup-*' -printf '%T@ %p\\n' | sort -nr | tail -n +4 | cut -d' ' -f2- | xargs -r rm -rf`,
  ].join(' && '))
  const health = await ssh.execCommand(target.healthCommand)
  if (health.code !== 0) {
    await execRemote(ssh, [
      `rm -rf ${shellQuote(target.remoteDir)}`,
      `test ! -d ${shellQuote(backup)} || mv ${shellQuote(backup)} ${shellQuote(target.remoteDir)}`,
    ].join(' && '))
    throw new Error(`文档站健康检查失败: ${health.stderr || health.stdout}`)
  }
}

async function deployBackend(ssh, target, archive, stamp) {
  const remoteArchive = `/tmp/netunnel-server-${stamp}.tar.gz`
  const release = `${target.remoteRoot}/releases/release-${stamp}`
  const previous = (await ssh.execCommand(`readlink -f ${shellQuote(`${target.remoteRoot}/current`)}`)).stdout.trim()
  const goRoot = `/tmp/netunnel-go-${target.goVersion}`
  const go = `${goRoot}/bin/go`

  await ssh.putFile(archive, remoteArchive)
  await execRemote(ssh, [
    'set -e',
    `mkdir -p ${shellQuote(release)}`,
    `tar -xzf ${shellQuote(remoteArchive)} -C ${shellQuote(release)}`,
    `if [ ! -x ${shellQuote(go)} ]; then rm -rf ${shellQuote(goRoot)}; mkdir -p ${shellQuote(goRoot)}; curl -fsSL ${shellQuote(`https://go.dev/dl/go${target.goVersion}.linux-amd64.tar.gz`)} -o /tmp/netunnel-go.tar.gz; tar -xzf /tmp/netunnel-go.tar.gz --strip-components=1 -C ${shellQuote(goRoot)}; rm -f /tmp/netunnel-go.tar.gz; fi`,
    `cd ${shellQuote(release)}`,
    `GOTOOLCHAIN=local ${shellQuote(go)} test ./...`,
    `GOTOOLCHAIN=local ${shellQuote(go)} vet ./...`,
    `CGO_ENABLED=0 GOOS=linux GOARCH=amd64 GOTOOLCHAIN=local ${shellQuote(go)} build -trimpath -ldflags='-s -w' -o server-run ./cmd/server`,
    'chmod 755 server-run',
    `rm -f ${shellQuote(remoteArchive)}`,
  ].join(' && '))

  await execRemote(ssh, `ln -sfn ${shellQuote(release)} ${shellQuote(`${target.remoteRoot}/current`)} && systemctl restart ${shellQuote(target.serviceName)}`)
  try {
    await waitForRemoteHealth(ssh, target.healthUrl)
  } catch (error) {
    if (previous) {
      await execRemote(ssh, `ln -sfn ${shellQuote(previous)} ${shellQuote(`${target.remoteRoot}/current`)} && systemctl restart ${shellQuote(target.serviceName)}`)
    }
    throw error
  }
  await execRemote(ssh, `systemctl is-active ${shellQuote(target.serviceName)} && readlink -f ${shellQuote(`${target.remoteRoot}/current`)}`)
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const server = resolveServer(deployConfig.server, args)
  const names = resolveTargetNames(args.target, deployConfig.targets)
  const stamp = timestamp()

  await withSSH(server, async (ssh) => {
    for (const name of names) {
      const target = deployConfig.targets[name]
      if (!target) throw new Error(`未知部署目标: ${name}`)
      logStep(`开始部署 ${name}`)
      const archive = await createArchive(target, stamp, Boolean(args['skip-build']))
      try {
        if (name === 'docs-site') await deployDocs(ssh, target, archive, stamp)
        else await deployBackend(ssh, target, archive, stamp)
      } finally {
        fs.rmSync(archive, { force: true })
      }
      logStep(`${name} 部署完成`)
    }
  })
}

main().catch((error) => {
  console.error(`\n[deploy] 失败: ${error.message}`)
  process.exit(1)
})
