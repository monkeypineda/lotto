// Lee el último sorteo y el premio, y actualiza public/datos.json.
// Lo ejecuta GitHub Actions; si nada cambió, no toca el archivo.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const ARCHIVO = new URL('../public/datos.json', import.meta.url);
const OFICIAL = 'https://loto.hn/?pag=super_premio';
const RESPALDO = 'https://www.yelu.hn/lottery/results/super-premio-loto';
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

export function valida(n) {
  return n.length === 6 && new Set(n).size === 6 && n.every(x => Number.isInteger(x) && x >= 1 && x <= 33);
}
const orden = n => [...n].sort((a, b) => a - b);

export function leerOficial(texto) {
  const b = texto.match(/ÚLTIMO NÚMERO GANADOR\s+((?:\d{1,2}\s+){6})/i);
  const numeros = b ? orden(b[1].trim().split(/\s+/).map(Number)) : [];
  const monto = e => {
    const m = texto.match(new RegExp('JUGADA ' + e + '\\s+L?\\.?\\s*([\\d,]+)', 'i'));
    return m ? Number(m[1].replace(/,/g, '')) : 0;
  };
  return { numeros: valida(numeros) ? numeros : null, sencillo: monto('SENCILLA'), doble: monto('DOBLE') };
}

export function leerRespaldo(texto) {
  const re = new RegExp(`(\\d{1,2}) de (${MESES.join('|')}) (?:de )?(\\d{4})`, 'gi');
  const f = [...texto.matchAll(re)], out = [];
  f.forEach((m, i) => {
    const trozo = texto.slice(m.index + m[0].length, f[i + 1]?.index ?? m.index + 300);
    const s = trozo.match(/(?<!\d)\d{2}(?:\s+\d{2}){5}(?!\d)/);
    if (!s) return;
    const numeros = orden(s[0].split(/\s+/).map(Number));
    const fecha = `${m[3]}-${String(MESES.indexOf(m[2].toLowerCase()) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    if (valida(numeros)) out.push({ fecha, numeros });
  });
  return out;
}

// Fecha del último sorteo ya jugado: miércoles o sábado, 9 p. m. de Honduras (UTC-6).
export function ultimaFecha(ahora = new Date()) {
  const d = new Date(ahora.getTime() - 6 * 3600e3);
  if (d.getUTCHours() < 21) d.setUTCDate(d.getUTCDate() - 1);
  while (![3, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function combinar(datos, oficial, respaldo, ahora = new Date()) {
  const igual = (a, b) => a.join() === b.join();
  const mapa = new Map(datos.sorteos.map(s => [s.fecha, s.numeros]));
  const sorteos = () => [...mapa].map(([fecha, numeros]) => ({ fecha, numeros })).sort((a, b) => b.fecha.localeCompare(a.fecha));
  for (const r of respaldo) {
    // El mismo número con otra fecha cercana es una fecha estimada antes: se corrige.
    for (const [f, n] of mapa) if (f !== r.fecha && igual(n, r.numeros) && Math.abs(new Date(f) - new Date(r.fecha)) < 5 * 864e5) mapa.delete(f);
    mapa.set(r.fecha, r.numeros);
  }
  if (oficial?.numeros && !sorteos().slice(0, 3).some(s => igual(s.numeros, oficial.numeros))) mapa.set(ultimaFecha(ahora), oficial.numeros);
  const premio = oficial?.sencillo >= 100000
    ? { sencillo: oficial.sencillo, doble: oficial.doble || oficial.sencillo * 2 }
    : { sencillo: datos.premio.sencillo, doble: datos.premio.doble };
  const nuevo = { sorteos: sorteos(), premio };
  const cambio = JSON.stringify(nuevo) !== JSON.stringify({ sorteos: datos.sorteos, premio: { sencillo: datos.premio.sencillo, doble: datos.premio.doble } });
  return cambio ? { actualizado: ahora.toISOString(), premio, sorteos: nuevo.sorteos } : null;
}

async function principal() {
  const { chromium } = await import('playwright');
  const nav = await chromium.launch();
  const texto = async (url, espera) => {
    const p = await nav.newPage({ timezoneId: 'America/Tegucigalpa', locale: 'es-HN' });
    try {
      const r = await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      if (!r?.ok()) throw new Error('HTTP ' + r?.status());
      await p.waitForTimeout(espera); // el premio se dibuja con una animación
      return await p.innerText('body');
    } catch (e) { console.error(`No se pudo leer ${url}: ${e.message}`); return ''; }
    finally { await p.close(); }
  };
  const crudo = await texto(OFICIAL, 12000);
  const oficial = leerOficial(crudo);
  if (!oficial.numeros || !oficial.sencillo) console.warn('Texto recibido de loto.hn:', JSON.stringify(crudo.slice(0, 1500)));
  const respaldo = leerRespaldo(await texto(RESPALDO, 3000));
  await nav.close();
  console.log('Oficial:', oficial, '| Respaldo:', respaldo.length, 'sorteos');
  if (!oficial.numeros && !respaldo.length) { console.error('Ninguna fuente respondió.'); process.exit(1); }
  if (!oficial.sencillo) console.warn('Aviso: no se leyó el premio; se conserva el anterior.');
  const nuevo = combinar(JSON.parse(await readFile(ARCHIVO, 'utf8')), oficial, respaldo);
  if (!nuevo) return console.log('Sin cambios.');
  await writeFile(ARCHIVO, JSON.stringify(nuevo, null, 1) + '\n');
  console.log('Actualizado:', nuevo.sorteos[0]);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await principal();
