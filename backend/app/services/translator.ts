/*
|--------------------------------------------------------------------------
| Traducción automática (borrador para el panel)
|--------------------------------------------------------------------------
| DeepL si hay DEEPL_API_KEY; si no (o si DeepL falla), MyMemory.
| Las claves nunca salen del servidor: el panel llama a POST /api/admin/translate.
| Siempre con el español en un extremo: ES <-> EN, ES <-> PT, ES <-> ZH.
*/

export const TR_LANGS = ['es', 'en', 'pt', 'zh'] as const
export type TrLang = (typeof TR_LANGS)[number]
export type Provider = 'deepl' | 'mymemory'

export interface TranslatorConfig {
  deeplKey?: string | null
  /** Correo opcional: sube el cupo diario de MyMemory de 5 000 a 50 000 caracteres */
  myMemoryEmail?: string | null
  fetcher?: typeof fetch
  cache?: Map<string, string>
}

export interface TranslationResult {
  texts: string[]
  provider: Provider
  /** true cuando DeepL estaba configurado pero se tuvo que usar MyMemory */
  fallback: boolean
}

export class TranslationError extends Error {}

const DEEPL_SOURCE: Record<TrLang, string> = { es: 'ES', en: 'EN', pt: 'PT', zh: 'ZH' }
const DEEPL_TARGET: Record<TrLang, string> = { es: 'ES', en: 'EN-US', pt: 'PT-BR', zh: 'ZH-HANS' }
const MYMEMORY_LANG: Record<TrLang, string> = { es: 'es-ES', en: 'en-US', pt: 'pt-BR', zh: 'zh-CN' }

/** MyMemory acepta 500 bytes por consulta; se deja margen */
export const MYMEMORY_MAX_BYTES = 450
const DEEPL_BATCH = 40
const CACHE_LIMIT = 3000
const sharedCache = new Map<string, string>()

const bytes = (s: string) => Buffer.byteLength(s, 'utf8')

export function isLangPair(source: string, target: string): boolean {
  const known = (l: string) => (TR_LANGS as readonly string[]).includes(l)
  return known(source) && known(target) && source !== target && (source === 'es' || target === 'es')
}

/** Corta un texto en trozos de hasta `max` bytes, primero por frases y luego por palabras */
export function splitByBytes(text: string, max = MYMEMORY_MAX_BYTES): string[] {
  if (bytes(text) <= max) return [text]
  const out: string[] = []
  let current = ''
  const push = (piece: string) => {
    if (bytes(current + piece) <= max) {
      current += piece
      return
    }
    if (current.trim()) out.push(current.trim())
    current = ''
    if (bytes(piece) <= max) {
      current = piece
      return
    }
    // Una sola frase más larga que el límite: se corta por palabras (o por caracteres en chino)
    for (const token of piece.split(/(\s+)/)) {
      if (bytes(current + token) <= max) {
        current += token
        continue
      }
      if (current.trim()) out.push(current.trim())
      current = ''
      for (const ch of token) {
        if (bytes(current + ch) > max) {
          out.push(current)
          current = ''
        }
        current += ch
      }
    }
  }
  for (const sentence of text.split(/(?<=[.!?;:。！？；])\s*/u)) if (sentence) push(sentence + ' ')
  if (current.trim()) out.push(current.trim())
  return out
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
}
export const decodeEntities = (s: string) =>
  s
    .replace(/&(amp|lt|gt|quot|apos|#39);/g, (m) => ENTITIES[m])
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))

async function deepl(
  lines: string[],
  source: TrLang,
  target: TrLang,
  key: string,
  fetcher: typeof fetch
): Promise<string[]> {
  const base = key.endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com'
  const out: string[] = []
  for (let i = 0; i < lines.length; i += DEEPL_BATCH) {
    const res = await fetcher(`${base}/v2/translate`, {
      method: 'POST',
      headers: { 'Authorization': `DeepL-Auth-Key ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: lines.slice(i, i + DEEPL_BATCH),
        source_lang: DEEPL_SOURCE[source],
        target_lang: DEEPL_TARGET[target],
        preserve_formatting: true,
      }),
    })
    if (!res.ok) {
      const reason =
        res.status === 456
          ? 'cupo mensual agotado'
          : res.status === 403
            ? 'clave no válida'
            : `error ${res.status}`
      throw new TranslationError(`DeepL: ${reason}`)
    }
    const data = (await res.json()) as { translations?: Array<{ text: string }> }
    const batch = data.translations?.map((t) => t.text) ?? []
    if (batch.length !== Math.min(DEEPL_BATCH, lines.length - i))
      throw new TranslationError('DeepL: respuesta incompleta')
    out.push(...batch)
  }
  return out
}

async function myMemoryChunk(
  chunk: string,
  source: TrLang,
  target: TrLang,
  email: string | null | undefined,
  fetcher: typeof fetch
) {
  const qs = new URLSearchParams({
    q: chunk,
    langpair: `${MYMEMORY_LANG[source]}|${MYMEMORY_LANG[target]}`,
  })
  if (email) qs.set('de', email)
  const res = await fetcher(`https://api.mymemory.translated.net/get?${qs}`)
  const data = (await res.json().catch(() => null)) as {
    responseStatus?: number | string
    responseData?: { translatedText?: string }
  } | null
  const text = data?.responseData?.translatedText ?? ''
  const status = Number(data?.responseStatus ?? res.status)
  if (status === 429 || /MYMEMORY WARNING|YOU USED ALL AVAILABLE FREE TRANSLATIONS/i.test(text)) {
    throw new TranslationError(
      'MyMemory: se agotó el cupo gratuito de hoy. Configura DEEPL_API_KEY o inténtalo mañana.'
    )
  }
  if (!res.ok || status !== 200 || !text) throw new TranslationError(`MyMemory: error ${status}`)
  return decodeEntities(text)
}

async function myMemory(
  lines: string[],
  source: TrLang,
  target: TrLang,
  email: string | null | undefined,
  fetcher: typeof fetch
) {
  const out: string[] = []
  for (const line of lines) {
    const parts: string[] = []
    for (const chunk of splitByBytes(line))
      parts.push(await myMemoryChunk(chunk, source, target, email, fetcher))
    out.push(parts.join(target === 'zh' ? '' : ' '))
  }
  return out
}

/**
 * Traduce una lista de textos conservando saltos de línea y párrafos.
 * Cada línea se traduce por separado; las líneas repetidas se piden una sola vez.
 */
export async function translateTexts(
  texts: string[],
  source: TrLang,
  target: TrLang,
  config: TranslatorConfig = {}
): Promise<TranslationResult> {
  const fetcher = config.fetcher ?? fetch
  const cache = config.cache ?? sharedCache
  const cacheKey = (line: string) => `${source}>${target}>${line}`

  const pending = [
    ...new Set(
      texts
        .flatMap((t) => t.split('\n'))
        .map((l) => l.trim())
        .filter((l) => l && !cache.has(cacheKey(l)))
    ),
  ]
  let provider: Provider = config.deeplKey ? 'deepl' : 'mymemory'
  let fallback = false

  if (pending.length) {
    let translated: string[]
    if (config.deeplKey) {
      try {
        translated = await deepl(pending, source, target, config.deeplKey, fetcher)
      } catch {
        provider = 'mymemory'
        fallback = true
        translated = await myMemory(pending, source, target, config.myMemoryEmail, fetcher)
      }
    } else {
      translated = await myMemory(pending, source, target, config.myMemoryEmail, fetcher)
    }
    if (cache.size + pending.length > CACHE_LIMIT) cache.clear()
    pending.forEach((line, i) => cache.set(cacheKey(line), translated[i]))
  }

  return {
    texts: texts.map((t) =>
      t
        .split('\n')
        .map((l) => (l.trim() ? cache.get(cacheKey(l.trim()))! : ''))
        .join('\n')
    ),
    provider,
    fallback,
  }
}
