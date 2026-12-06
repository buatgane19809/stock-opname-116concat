"""Cek tampilan anti-bug: elemen numpuk, ketutup, terpotong, atau keluar layar.

Pakai:  python3 alat/cek_tumpuk.py <file.html> [rute1 rute2 ...]
Rute = bagian setelah '#', mis. portal  inv/dash  inv/opname
Keluaran: daftar masalah per rute/ukuran/tema; kode keluar 1 kalau ada masalah.
"""
import asyncio, json, sys
from playwright.async_api import async_playwright

UKURAN = [(390, 844, "hp"), (768, 1024, "tablet"), (1024, 768, "laptop"), (1360, 900, "desktop")]

JS_CEK = r"""
() => {
  const masalah = [];
  const W = innerWidth, H = innerHeight;
  const terlihat = el => {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && r.width > 1 && r.height > 1;
  };
  const nama = el => {
    const t = (el.innerText || el.value || el.placeholder || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 30);
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''} "${t}"`;
  };
  const tidakTerpotongSengaja = el => {
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.textOverflow === 'ellipsis' || s.overflowX === 'auto' || s.overflowX === 'scroll') return false;
    }
    return true;
  };
  // 1. halaman melebar ke samping
  if (document.scrollingElement.scrollWidth > W + 1)
    masalah.push(`Halaman lebih lebar dari layar (${document.scrollingElement.scrollWidth}px > ${W}px)`);

  const aktif = [...document.querySelectorAll('button, a, input, select, textarea, label.sw, [data-go], [data-open]')]
    .filter(terlihat).filter(el => !el.closest('.sheet-bg:not(.show)'));
  // 2. tombol/isian saling tumpuk (bukan induk-anak)
  for (let i = 0; i < aktif.length; i++) for (let j = i + 1; j < aktif.length; j++) {
    const a = aktif[i], b = aktif[j];
    if (a.contains(b) || b.contains(a)) continue;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const x = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
    const y = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (x > 2 && y > 2) {
      const fa = getComputedStyle(a).position === 'fixed' || a.closest('.tabbar,.top,.syncbar');
      const fb = getComputedStyle(b).position === 'fixed' || b.closest('.tabbar,.top,.syncbar');
      if (!!fa !== !!fb) continue; // tumpang tindih dengan bar mengambang dicek terpisah (poin 5)
      masalah.push(`Tumpuk: ${nama(a)} ↔ ${nama(b)} (${Math.round(x)}×${Math.round(y)}px)`);
    }
  }
  // 3. tombol/isian keluar layar ke samping
  for (const el of aktif) {
    const r = el.getBoundingClientRect();
    if (el.closest('.chips,.hscroll,.tblwrap')) continue;
    if (r.left < -1 || r.right > W + 1) masalah.push(`Keluar layar: ${nama(el)} (${Math.round(r.left)}..${Math.round(r.right)})`);
  }
  // 4. teks terpotong tanpa sengaja (tidak pakai ellipsis / area scroll)
  for (const el of document.querySelectorAll('main *, #portal *, .side *, .tabbar *')) {
    if (!terlihat(el) || !el.childNodes.length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    if ((el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 4) && getComputedStyle(el).overflow !== 'visible' && tidakTerpotongSengaja(el))
      masalah.push(`Teks terpotong: ${nama(el)}`);
  }
  // 5. isi paling bawah tertutup bar mengambang (dicek saat halaman di-scroll ke bawah)
  const bar = [...document.querySelectorAll('.tabbar, .syncbar.show')].filter(terlihat).map(b => b.getBoundingClientRect().top);
  if (bar.length) {
    const batas = Math.min(...bar);
    const isi = [...document.querySelectorAll('section.view.on .li, section.view.on .btn, section.view.on .card, #portal .pm, #portal .wcard')].filter(terlihat);
    const terakhir = isi.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    if (terakhir && terakhir.getBoundingClientRect().bottom > batas + 2)
      masalah.push(`Tertutup bar bawah: ${nama(terakhir)} (bawah ${Math.round(terakhir.getBoundingClientRect().bottom)} > bar ${Math.round(batas)})`);
  }
  return [...new Set(masalah)];
}
"""

async def main():
    file = sys.argv[1]
    rute = sys.argv[2:] or ["portal", "inv/dash", "inv/opname", "inv/keluar", "inv/barang", "inv/database", "inv/set", "hc/hc"]
    total = 0
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for (w, h, uk) in UKURAN:
            for tema in ("terang", "gelap"):
                pg = await b.new_page(viewport={"width": w, "height": h})
                galat = []
                pg.on("pageerror", lambda e: galat.append(str(e)))
                await pg.route("**/*", lambda r: r.abort() if r.request.url.startswith("http") else r.continue_())
                for r in rute:
                    await pg.goto(f"file://{file}#{r}")
                    await pg.wait_for_timeout(350)
                    await pg.evaluate("t=>{document.documentElement.classList.toggle('dark',t)}", tema == "gelap")
                    await pg.evaluate("scrollTo(0, document.scrollingElement.scrollHeight)")
                    await pg.wait_for_timeout(250)
                    hasil = await pg.evaluate(JS_CEK) + [f"Error JS: {g}" for g in galat]
                    galat.clear()
                    if hasil:
                        total += len(hasil)
                        print(f"\n[{uk} {w}px · {tema} · #{r}]")
                        for m in hasil[:12]:
                            print("  -", m)
                await pg.close()
        await b.close()
    print(f"\nTotal masalah: {total}")
    sys.exit(1 if total else 0)

asyncio.run(main())
