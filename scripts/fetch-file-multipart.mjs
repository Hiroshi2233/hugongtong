// 多线程分段下载（curl），用法：node tmp-dl.mjs <out> <connections> <url1> [url2 ...]
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, appendFileSync, openSync, closeSync, writeSync } from 'node:fs'
import { dirname, join } from 'node:path'

const [out, connArg, ...urls] = process.argv.slice(2)
const CONN = Number(connArg) || 12
if (!out || !urls.length) { console.log('usage: node tmp-dl.mjs <out> <connections> <url...>'); process.exit(1) }

const partDir = out + '.parts'
if (!existsSync(partDir)) mkdirSync(partDir, { recursive: true })

function curl(args, timeoutMs = 0) {
  return new Promise((resolve) => {
    const p = spawn('curl.exe', ['-s', '--ssl-no-revoke', '--connect-timeout', '15', ...args])
    let outBuf = ''
    p.stdout.on('data', (d) => { outBuf += d.toString() })
    let timer = null
    if (timeoutMs > 0) timer = setTimeout(() => { try { p.kill() } catch {} }, timeoutMs)
    p.on('close', (code) => { if (timer) clearTimeout(timer); resolve({ code, out: outBuf }) })
    p.on('error', () => resolve({ code: -1, out: '' }))
  })
}

async function probeSize(url) {
  const r = await curl(['-r', '0-0', '-D', '-', '-o', 'NUL', url], 30000)
  const m = /content-range:\s*bytes\s+0-0\/(\d+)/i.exec(r.out)
  if (m) return Number(m[1])
  const m2 = /content-length:\s*(\d+)/i.exec(r.out)
  if (m2) return Number(m2[1])
  return 0
}

let total = 0
let mainUrl = urls[0]
for (const u of urls) {
  total = await probeSize(u)
  if (total > 0) { mainUrl = u; break }
}
if (!total) { console.log('probe failed'); process.exit(1) }
console.log('total', total, 'via', mainUrl)

const chunk = Math.ceil(total / CONN)
const jobs = []
for (let i = 0; i < CONN; i += 1) {
  const start = i * chunk
  const end = Math.min(total - 1, start + chunk - 1)
  if (start > end) break
  jobs.push({ i, start, end, urlIdx: 0 })
}

let done = 0
const t0 = Date.now()
async function runJob(job) {
  const part = join(partDir, `part-${job.i}`)
  const want = job.end - job.start + 1
  for (let attempt = 0; attempt < urls.length * 2; attempt += 1) {
    const url = urls[(job.urlIdx + attempt) % urls.length]
    rmSync(part, { force: true })
    const r = await curl(['-r', `${job.start}-${job.end}`, '-o', part, url], 180000)
    if (r.code === 0 && existsSync(part) && statSync(part).size === want) {
      done += 1
      const speed = ((done / CONN) * 100).toFixed(0)
      console.log(`part ${job.i} ok (${done}/${jobs.length}) ~${speed}% ${((Date.now() - t0) / 1000).toFixed(0)}s`)
      return true
    }
  }
  console.log('part FAILED', job.i)
  return false
}

const results = await Promise.all(jobs.map(runJob))
if (results.some((ok) => !ok)) { console.log('some parts failed'); process.exit(1) }

// 拼接
const fd = openSync(out, 'w')
let buf = Buffer.alloc(0)
const readAll = (p) => readFileSync(p)
for (const job of jobs) {
  const data = readAll(join(partDir, `part-${job.i}`))
  writeSync(fd, data, 0, data.length)
}
closeSync(fd)
const finalSize = statSync(out).size
console.log('done', out, finalSize, 'expected', total, finalSize === total ? 'OK' : 'MISMATCH')
rmSync(partDir, { recursive: true, force: true })