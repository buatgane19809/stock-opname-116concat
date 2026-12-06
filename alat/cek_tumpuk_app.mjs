// Versi cek_tumpuk.py untuk aplikasi yang sedang jalan (npm run dev / preview / server uji).
// Memakai pemeriksaan JS yang sama persis (dibaca dari cek_tumpuk.py), di 4 ukuran x terang/gelap.
//
// Pakai:  node alat/cek_tumpuk_app.mjs http://localhost:4174 [rute1 rute2 ...]
// Login otomatis (opsional) lewat variabel lingkungan: KODE=... NAMA=... PIN=...
// Butuh paket "playwright" (atau PLAYWRIGHT=/path/ke/playwright-core/index.mjs).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright')
const dir = path.dirname(fileURLToPath(import.meta.url))
const JS_CEK = fs.readFileSync(path.join(dir, 'cek_tumpuk.py'), 'utf8').match(/JS_CEK = r"""([\s\S]*?)"""/)[1]
const UKURAN = [[390, 844, 'hp'], [768, 1024, 'tablet'], [1024, 768, 'laptop'], [1360, 900, 'desktop']]
const url = process.argv[2] || 'http://localhost:5173'
const rute = process.argv.slice(3).length
  ? process.argv.slice(3)
  : ['portal', 'persediaan/dash', 'persediaan/opname', 'persediaan/terima', 'persediaan/keluar', 'persediaan/minta', 'persediaan/dok', 'persediaan/koreksi', 'persediaan/barang', 'persediaan/petugas', 'persediaan/pemasok', 'persediaan/database', 'persediaan/set', 'sdm']

const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {})
let total = 0
for (const [w, h, uk] of UKURAN) {
  for (const tema of ['terang', 'gelap']) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } })
    const pg = await ctx.newPage()
    const galat = []
    pg.on('pageerror', (e) => galat.push(String(e)))
    await pg.route(/open-meteo|nager|frankfurter/, (r) => r.abort())
    await pg.addInitScript((g) => localStorage.setItem('tema_gelap', g ? '1' : '0'), tema === 'gelap')
    await pg.goto(url)
    await pg.waitForTimeout(600)
    if (process.env.KODE && (await pg.$('input[type=password]'))) {
      await pg.fill('input[type=password]', process.env.KODE)
      await pg.click('text=Lanjut')
      await pg.waitForTimeout(500)
      await pg.click(`text=${process.env.NAMA}`)
      for (const d of process.env.PIN) await pg.click(`button:text-is("${d}")`)
      await pg.click('button:text-is("Masuk")')
      await pg.waitForTimeout(1200)
    }
    for (const r of rute) {
      await pg.evaluate((x) => (location.hash = x), r)
      await pg.waitForTimeout(900)
      await pg.evaluate('scrollTo(0, document.scrollingElement.scrollHeight)')
      await pg.waitForTimeout(250)
      const hasil = [...(await pg.evaluate(`(${JS_CEK.trim()})()`)), ...galat.map((g) => `Error JS: ${g}`)]
      galat.length = 0
      if (hasil.length) {
        total += hasil.length
        console.log(`\n[${uk} ${w}px · ${tema} · #${r}]`)
        for (const m of hasil.slice(0, 12)) console.log('  -', m)
      }
    }
    await ctx.close()
  }
}
await b.close()
console.log(`\nTotal masalah: ${total}`)
process.exit(total ? 1 : 0)
