import path from 'node:path'
import { fileURLToPath } from 'node:url'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(deployDir, '..')

export const deployConfig = {
  projectRoot,
  artifactsDir: path.join(projectRoot, '.deploy-artifacts'),
  server: {
    host: process.env.NETUNNEL_SSH_HOST || '101.43.49.100',
    port: Number(process.env.NETUNNEL_SSH_PORT || 22),
    username: process.env.NETUNNEL_SSH_USER || 'root',
    password: process.env.NETUNNEL_SSH_PASSWORD || '',
    privateKey: process.env.NETUNNEL_SSH_PRIVATE_KEY || '',
  },
  targets: {
    'docs-site': {
      name: 'docs-site',
      sourceDir: path.join(projectRoot, 'src', 'netunnel-docs-site', 'docs', '.vuepress', 'dist'),
      remoteDir: '/www/wwwroot/netunnel/docs',
      buildCommand: 'pnpm docs:build',
      healthCommand: "curl -kfsS -H 'Host: netunnel.tx07.cn' https://127.0.0.1/",
    },
    backend: {
      name: 'backend',
      sourceDir: path.join(projectRoot, 'src', 'netunnel-server'),
      remoteRoot: '/www/wwwroot/netunnel',
      serviceName: 'netunnel-server',
      healthUrl: 'http://127.0.0.1:40061/healthz',
      goVersion: '1.23.2',
    },
  },
}
