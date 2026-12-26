import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const appJson = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'))
const versionName = appJson.expo.version
const input = join(root, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk')
const dist = join(root, 'dist')
const aligned = join(dist, '.hugongtong-aligned.apk')
const output = join(dist, `hugongtong-${versionName}.apk`)

if (!existsSync(input)) {
  console.error(`未找到构建产物：${input}`)
  process.exit(1)
}

const sdk =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  join(homedir(), 'AppData', 'Local', 'Android', 'Sdk')
const buildToolsRoot = join(sdk, 'build-tools')
const buildToolsVersion = readdirSync(buildToolsRoot)
  .filter((name) => /^\d+\.\d+\.\d+$/.test(name))
  .sort((a, b) => {
    const [aMajor, aMinor, aPatch] = a.split('.').map(Number)
    const [bMajor, bMinor, bPatch] = b.split('.').map(Number)
    return bMajor - aMajor || bMinor - aMinor || bPatch - aPatch
  })[0]
if (!buildToolsVersion) {
  console.error('未找到 Android build-tools')
  process.exit(1)
}

const buildTools = join(buildToolsRoot, buildToolsVersion)
const zipalign = join(buildTools, process.platform === 'win32' ? 'zipalign.exe' : 'zipalign')
const apksignerJar = join(buildTools, 'lib', 'apksigner.jar')
const javaCommand = process.env.JAVA_HOME
  ? join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
  : 'java'

// 只读取原项目凭据，不复制 keystore 到新工作区。
const credentialsDir = resolve(root, '..', 'mobile', 'credentials')
const propertiesFile = join(credentialsDir, 'keystore.properties')
const properties = {}
for (const line of readFileSync(propertiesFile, 'utf8').split(/\r?\n/)) {
  const [key, ...rest] = line.split('=')
  if (key && rest.length) properties[key.trim()] = rest.join('=').trim()
}
const keystore = join(credentialsDir, properties.storeFile)
if (!existsSync(keystore)) {
  console.error(`未找到原项目签名文件：${keystore}`)
  process.exit(1)
}

mkdirSync(dist, { recursive: true })
rmSync(aligned, { force: true })
rmSync(output, { force: true })

const env = {
  ...process.env,
  ZHIKE_STORE_PASSWORD: properties.storePassword,
  ZHIKE_KEY_PASSWORD: properties.keyPassword,
}

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    env,
    shell: process.platform === 'win32',
  })
  if (result.status !== 0) {
    console.error(`命令失败：${command}`)
    process.exit(result.status || 1)
  }
}

run(zipalign, ['-f', '-p', '4', input, aligned])
run(javaCommand, [
  '-jar', apksignerJar,
  'sign',
  '--ks', keystore,
  '--ks-key-alias', properties.keyAlias,
  '--ks-pass', 'env:ZHIKE_STORE_PASSWORD',
  '--key-pass', 'env:ZHIKE_KEY_PASSWORD',
  '--out', output,
  aligned,
])
run(javaCommand, ['-jar', apksignerJar, 'verify', '--print-certs', output])
rmSync(aligned, { force: true })

console.log(`已使用原项目签名：${output}`)
console.log(`文件大小：${(statSync(output).size / 1024 / 1024).toFixed(1)} MB`)