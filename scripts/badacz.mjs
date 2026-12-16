// Badacz AI: Claude i ChatGPT proponują strategie w języku reguł (JSON), serwer liczy je na prawdziwych
// danych Bitget i przepuszcza tylko te, które przejdą ostrzejsze sito niż strategie wbudowane.
// Uruchamia go .github/workflows/badacz.yml. Klucze tylko z sekretów GitHuba: ANTHROPIC_API_KEY, OPENAI_API_KEY.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SF = path.join(ROOT, 'strategies.json'), LF = path.join(ROOT, 'badacz-log.json');
const HAS_A = !!process.env.ANTHROPIC_API_KEY, HAS_O = !!process.env.OPENAI_API_KEY;
const PER_AI = +process.env.IDEAS || 6, MAX_KEEP = 12, P_MAX = 0.01;

if (!HAS_A && !HAS_O) {
  console.log('Brak kluczy ANTHROPIC_API_KEY i OPENAI_API_KEY w sekretach repozytorium: badacz AI pominięty.');
  process.exit(0);
}

const { E, loadData } = require('./tester.js');
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const kept = read(SF, { list: [] }).list || [];
const log = read(LF, []);

const FEAT = {
  c: 'zamknięcie świecy', o: 'otwarcie', h: 'maksimum', l: 'minimum', v: 'wolumen', vma: 'średni wolumen z 20 świec',
  e20: 'EMA 20', e50: 'EMA 50', e200: 'EMA 200', rsi: 'RSI 14', hist: 'histogram MACD (12,26,9)', atr: 'ATR 14', adx: 'ADX 14',
  mid: 'SMA 20 (środek wstęg Bollingera)', stL: 'linia Supertrend (10,3)', stD: 'kierunek Supertrend: 1 wzrost, -1 spadek',
  mo: 'Squeeze Momentum (LazyBear), wartość pędu', wt1: 'WaveTrend linia 1 (LazyBear 10,21)', wt2: 'WaveTrend linia 2 (sygnałowa)',
  sk: 'Stoch RSI %K (0-100)', sd: 'Stoch RSI %D (0-100)', vw: 'VWAP dnia (UTC)', vsd: 'odchylenie standardowe od VWAP dnia',
  vwU: 'VWAP + 2 odchylenia', vwL: 'VWAP - 2 odchylenia', asH: 'maksimum sesji azjatyckiej 00-07 UTC (po 07:00)', asL: 'minimum sesji azjatyckiej'
};

function brief(tester) {
  const rows = [];
  for (const s in (tester && tester.res) || {}) for (const tf in tester.res[s]) for (const k in tester.res[s][tf]) {
    const m = tester.res[s][tf][k]; if (!m || !m.n) continue;
    rows.push(`${s.replace('USDT', '')} ${tf} ${k}: ${m.n} transakcji, PF ${(m.pf || 0).toFixed(2)}, kontrola ${Math.round(m.oos ? m.oos.net : 0)} USDT, ${m.val && m.val.ok ? 'przechodzi walidację' : 'odpada: ' + (m.val ? m.val.why : '?')}${m.perm ? ', losowe wykresy p=' + m.perm.p.toFixed(3) : ''}`);
  }
  return rows.slice(0, 120).join('\n');
}

function prompt(tester) {
  const tried = log.slice(-60).map(x => `- ${x.by}: ${x.name} (${x.tfs.join(',')}) -> ${x.result}`).join('\n') || '- (jeszcze nic)';
  return `Jesteś badaczem strategii day tradingu na kontraktach USDT-M na Bitget. Rynki: ${E.WATCH.map(a => a[0].replace('USDT', '')).join(', ')} (CL to ropa WTI, XAU złoto, XAG srebro).
Interwały: 15m, 1h, 2h, 4h. Koszty na transakcję w obie strony to około 0,22% (opłata taker 0,06% na stronę plus poślizg 0,05%), więc na 15m przewaga musi być duża.

Zaproponuj ${PER_AI} NOWYCH, różnych od siebie strategii w języku reguł opisanym niżej. Każdą sprawdzę na 12 miesiącach prawdziwych danych:
walidacja z okresem kontrolnym (ostatnie 4 miesiące), ostatnie 30 dni na plusie, 1000 losowych wersji wykresu (musi bić 99% z nich, p <= ${P_MAX}),
6 wariantów ustawień (co najmniej 5 na plusie), a potem 14 dni na papierze. Większość pomysłów odpada, więc stawiaj na idee z ekonomicznym uzasadnieniem
(np. sesje, zmienność, powrót do średniej w trendzie bocznym, kontynuacja po ściśnięciu), a nie na dopasowanie liczb.

Język reguł:
- warunek: {"a": cecha, "op": ">" | "<" | "crossAbove" | "crossBelow", "b": cecha albo liczba zapisana jako tekst, np. "30"}
- cecha z przyrostkiem @1..@5 oznacza wartość sprzed 1..5 świec, np. "c@1"
- "long" i "short": listy warunków (maks. 6 każda), wszystkie muszą być spełnione na zamkniętej świecy; pusta lista wyłącza tę stronę
- wejście na otwarciu następnej świecy, stop = stopATR × ATR od ceny (0,5–3), cel = rr × ryzyko (1,2–4), wyjście czasowe po 48 świecach
- "tfs": interwały, na których strategia ma działać
Cechy: ${Object.entries(FEAT).map(([k, v]) => `${k} (${v})`).join('; ')}.

Wyniki strategii wbudowanych z ostatniego testu (dla kontekstu, nie kopiuj ich):
${brief(tester)}

Pomysły już sprawdzone wcześniej (nie powtarzaj ich):
${tried}

Pole "id": krótki identyfikator z małych liter i cyfr. Pola "name" (do 40 znaków) i "idea" (1–2 zdania: dlaczego to może działać) napisz po polsku.`;
}

const asNum = x => (typeof x === 'string' && /^-?\d+(\.\d+)?$/.test(x.trim()) ? +x : x);
function clean(sp, by) {
  if (!sp) return null;
  const fix = a => (Array.isArray(a) ? a.map(c => ({ ...c, b: asNum(c.b) })) : a);
  const out = E.dslCheck({ ...sp, long: fix(sp.long), short: fix(sp.short), by });
  return out;
}

async function askClaude(text) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const { zodOutputFormat } = await import('@anthropic-ai/sdk/helpers/zod');
  const { z } = await import('zod');
  const Cond = z.object({ a: z.string(), op: z.enum(['>', '<', 'crossAbove', 'crossBelow']), b: z.string() });
  const Spec = z.object({
    id: z.string(), name: z.string(), idea: z.string(), tfs: z.array(z.enum(['15m', '1h', '2h', '4h'])),
    long: z.array(Cond), short: z.array(Cond), stopATR: z.number(), rr: z.number()
  });
  const client = new Anthropic();
  const r = await client.messages.parse({
    model: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
    max_tokens: 16000,
    output_config: { effort: 'high', format: zodOutputFormat(z.object({ strategies: z.array(Spec) })) },
    messages: [{ role: 'user', content: text }]
  });
  if (r.stop_reason === 'refusal') throw new Error('Claude odmówił odpowiedzi');
  console.log(`Claude: ${r.usage.input_tokens} tokenów wejścia, ${r.usage.output_tokens} wyjścia`);
  return (r.parsed_output && r.parsed_output.strategies) || [];
}

async function askGPT(text) {
  const { default: OpenAI } = await import('openai');
  const client = new OpenAI();
  const r = await client.responses.create({
    model: process.env.OPENAI_MODEL || 'gpt-5',
    input: text + '\n\nOdpowiedz wyłącznie obiektem JSON postaci {"strategies": [ ... ]}, bez żadnego innego tekstu.'
  });
  const t = r.output_text || '', a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('ChatGPT nie zwrócił JSON');
  console.log(`ChatGPT: ${r.usage ? r.usage.input_tokens + ' tokenów wejścia, ' + r.usage.output_tokens + ' wyjścia' : ''}`);
  return JSON.parse(t.slice(a, b + 1)).strategies || [];
}

(async () => {
  const t0 = Date.now();
  let tester = null;
  try { const r = await fetch('https://piotrtrzaskabz-sudo.github.io/Kierunek-rynku/tester.json', { signal: AbortSignal.timeout(20000) }); if (r.ok) tester = await r.json(); } catch (e) {}
  const text = prompt(tester);
  const cand = [];
  const seen = new Set(kept.map(s => s.id));
  for (const [who, fn, on] of [['Claude', askClaude, HAS_A], ['ChatGPT', askGPT, HAS_O]]) {
    if (!on) continue;
    try {
      for (const sp of await fn(text)) {
        const c = clean(sp, who);
        if (!c) { console.log(`${who}: odrzucona niepoprawna propozycja ${JSON.stringify(sp).slice(0, 160)}`); continue; }
        let id = c.id; while (seen.has(id)) id = (id + 'x').slice(-16);
        seen.add(id); cand.push({ ...c, id });
      }
    } catch (e) { console.log(`${who}: błąd – ${e.message}`); }
  }
  console.log(`Propozycje do sprawdzenia: ${cand.length}`);
  if (!cand.length) process.exit(0);

  // stare i nowe strategie liczone razem, tym samym silnikiem co aplikacja
  E.setAI([...kept, ...cand]);
  const got = (await loadData()).filter(g => g.ok && g.v.K1.length >= 2000).map(g => g.v);
  const now = Date.now(), score = {};
  for (const { s, K1, K15 } of got) {
    const res = E.backtestSym(K1, now, K15);
    const Ks = { '15m': [K15, 900000], '1h': [K1, 3600000], '2h': [E.agg(K1, 7200000, 2), 7200000], '4h': [E.agg(K1, 14400000, 4), 14400000] };
    for (const sp of E.getAI()) {
      const k = 'ai_' + sp.id, sc = score[sp.id] || (score[sp.id] = { pass: [], best: null });
      for (const tf of sp.tfs) {
        const m = res[tf] && res[tf][k]; if (!m || !Ks[tf][0].length) continue;
        if (!sc.best || (m.pf || 0) > (sc.best.pf || 0)) sc.best = { s, tf, n: m.n, pf: m.pf || 0, why: m.val ? (m.val.ok ? 'walidacja ok' : m.val.why) : '?' };
        if (!m.val || !m.val.ok || (m.r30 && m.r30.n && m.r30.net < 0)) continue;
        const [K, ms] = Ks[tf], perm = E.permTest(K, ms, now, k, m.net, 1000, 4321);
        if (perm.p > P_MAX) { sc.best.why = `losowe wykresy p=${perm.p.toFixed(3)}`; continue; }
        const rob = E.robust(K, ms, now, k);
        if (rob.pos < 5) { sc.best.why = `ustawienia ${rob.pos}/${rob.n}`; continue; }
        sc.pass.push(`${s.replace('USDT', '')} ${tf} (PF ${(m.pf || 0).toFixed(2)}, p=${perm.p.toFixed(3)}, ${rob.pos}/${rob.n})`);
      }
      if (Date.now() - t0 > 40 * 60000) break;
    }
  }

  const keepNow = [], d = new Date(now).toISOString().slice(0, 10);
  for (const sp of E.getAI()) {
    const sc = score[sp.id] || { pass: [] }, isNew = cand.some(c => c.id === sp.id);
    const result = sc.pass.length ? 'przechodzi: ' + sc.pass.join('; ') : 'odpada' + (sc.best ? `: najlepiej ${sc.best.s.replace('USDT', '')} ${sc.best.tf}, PF ${sc.best.pf.toFixed(2)}, ${sc.best.why}` : '');
    console.log(`${isNew ? 'NOWA' : 'stara'} ${sp.by} ${sp.id} „${sp.name}”: ${result}`);
    if (isNew) log.push({ at: d, by: sp.by, id: sp.id, name: sp.name, idea: sp.idea, tfs: sp.tfs, result });
    if (sc.pass.length) keepNow.push({ ...sp, since: (kept.find(k => k.id === sp.id) || {}).since || d, pass: sc.pass });
  }
  const list = keepNow.sort((a, b) => b.pass.length - a.pass.length).slice(0, MAX_KEEP);
  fs.writeFileSync(SF, JSON.stringify({ updated: now, note: 'Strategie od badacza AI, które przeszły sito. Plik zapisuje scripts/badacz.mjs.', list }, null, 1) + '\n');
  fs.writeFileSync(LF, JSON.stringify(log.slice(-300), null, 1) + '\n');
  const sum = `Badacz AI ${d}: sprawdzono ${cand.length} nowych pomysłów, w aplikacji ${list.length} strategii AI (${list.map(x => x.name).join(', ') || 'żadnej'}).`;
  console.log(sum);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, sum + '\n');
  process.exit(0);
})().catch(e => { console.error('Badacz przerwany:', e.message); process.exit(1); });
