import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const appJson = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'))
const versionName = appJson.expo.version
const versionCode = appJson.expo.android.versionCode
const input = join(root, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk')
const builds = join(root, 'builds')
const aligned = join(builds, '.hugongtong-aligned.apk')
const output = join(builds, `hugongtong-${versionName}.apk`)

if (!existsSync(input)) { console.error('no apk', input); process.exit(1) }

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(homedir(), 'AppData', 'Local', 'Android', 'Sdk')
const btRoot = join(sdk, 'build-tools')
const bt = readdirSync(btRoot).filter((n) => /^\d+\.\d+\.\d+$/.test(n)).sort().reverse()[0]
const zipalign = join(btRoot, bt, 'zipalign.exe')
const apksignerJar = join(btRoot, bt, 'lib', 'apksigner.jar')
const java = join(process.env.JAVA_HOME || '', 'bin', 'java.exe')

const credentialsDir = resolve(root, '..', 'mobile', 'credentials')
const propertiesFile = join(credentialsDir, 'keystore.properties')
const properties = {}
for (const line of readFileSync(propertiesFile, 'utf8').split(/\r?\n/)) {
  const [key, ...rest] = line.split('=')
  if (key && rest.length) properties[key.trim()] = rest.join('=').trim()
}
const keystore = join(credentialsDir, properties.storeFile)

mkdirSync(builds, { recursive: true })
rmSync(aligned, { force: true })
rmSync(output, { force: true })

const env = { ...process.env, ZHIKE_STORE_PASSWORD: properties.storePassword, ZHIKE_KEY_PASSWORD: properties.keyPassword }
function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' })
  if (r.status !== 0) { console.error('fail', cmd); process.exit(r.status || 1) }
}
run(zipalign, ['-f', '-p', '4', input, aligned])
run(java, ['-jar', apksignerJar, 'sign', '--ks', keystore, '--ks-key-alias', properties.keyAlias, '--ks-pass', 'env:ZHIKE_STORE_PASSWORD', '--key-pass', 'env:ZHIKE_KEY_PASSWORD', '--out', output, aligned])
run(java, ['-jar', apksignerJar, 'verify', '--print-certs', output])
rmSync(aligned, { force: true })
console.log('signed:', output, (statSync(output).size / 1024 / 1024).toFixed(1) + ' MB')
console.log('versionName', versionName, 'versionCode', versionCode)