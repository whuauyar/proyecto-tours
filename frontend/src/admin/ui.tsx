import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { translateTexts, uploadImage } from '../api'
import { LANG_META } from '../i18n'
import { LANGS, type Lang, type Tr } from '../types'

/* ---------- Avisos (toasts) ---------- */
type Toast = { id: number; text: string; kind: 'ok' | 'error' }
const ToastCtx = createContext<(text: string, kind?: Toast['kind']) => void>(() => {})
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = (text: string, kind: Toast['kind'] = 'ok') => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x, { id, text, kind }])
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 3500)
  }
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status">
        {items.map((t) => <div key={t.id} className={`toast toast--${t.kind}`}>{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  )
}
export const useToast = () => useContext(ToastCtx)

/* ---------- Carga de una imagen ---------- */
export function ImageInput({
  value, url, onChange, folder, label, aspect = '16/9',
}: {
  value: string | null
  url?: string | null
  onChange: (key: string | null, url: string | null) => void
  folder: string
  label: string
  aspect?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const pick = async (file?: File) => {
    if (!file) return
    setBusy(true)
    try {
      const r = await uploadImage(file, folder)
      onChange(r.key, r.url)
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      if (ref.current) ref.current.value = ''
    }
  }
  return (
    <div className="image-input">
      <span className="field-label">{label}</span>
      <div
        className="image-input__box"
        style={{ aspectRatio: aspect }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]) }}
      >
        {url && value ? <img src={url} alt="" /> : <span className="muted">Arrastra una imagen o haz clic en “Subir”</span>}
        {busy && <div className="image-input__busy">Subiendo…</div>}
      </div>
      <div className="image-input__actions">
        <button type="button" className="btn btn--sm" onClick={() => ref.current?.click()} disabled={busy}>
          {value ? 'Cambiar imagen' : 'Subir'}
        </button>
        {value && <button type="button" className="btn btn--sm btn--danger-ghost" onClick={() => onChange(null, null)}>Quitar</button>}
      </div>
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  )
}

/* ---------- Carga de un video (portada) ---------- */
export function VideoInput({ url, onChange, folder = 'site' }: { url: string; onChange: (url: string) => void; folder?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const pick = async (file?: File) => {
    if (!file) return
    if (file.size > 50 * 1024 * 1024) return toast('El video puede pesar hasta 50 MB (recomendado: menos de 8 MB)', 'error')
    setBusy(true)
    try {
      const r = await uploadImage(file, folder)
      onChange(r.url)
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      if (ref.current) ref.current.value = ''
    }
  }
  return (
    <div className="image-input">
      <span className="field-label">Video de fondo (opcional)</span>
      <div className="image-input__box" style={{ aspectRatio: '16/9' }}>
        {url ? <video src={url} muted loop autoPlay playsInline /> : <span className="muted">MP4 o WebM, 8–15 s en bucle, sin audio</span>}
        {busy && <div className="image-input__busy">Subiendo…</div>}
      </div>
      <div className="image-input__actions">
        <button type="button" className="btn btn--sm" onClick={() => ref.current?.click()} disabled={busy}>{url ? 'Cambiar video' : 'Subir video'}</button>
        {url && <button type="button" className="btn btn--sm btn--danger-ghost" onClick={() => onChange('')}>Quitar</button>}
      </div>
      <small className="muted">Si hay video, la imagen de portada se muestra mientras carga y a quienes tienen activado "reducir movimiento".</small>
      <input ref={ref} type="file" accept="video/mp4,video/webm" hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  )
}

/* ---------- Carga de un archivo que no es imagen (video corto o PDF) ---------- */
export function FileInput({ label, kind, value, url, onChange, folder, poster }: {
  label: string
  kind: 'video' | 'pdf'
  value: string | null | undefined
  url?: string | null
  onChange: (key: string | null, url: string | null) => void
  folder: string
  poster?: string | null
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const limit = kind === 'pdf' ? 20 : 50
  const pick = async (file?: File) => {
    if (!file) return
    if (file.size > limit * 1024 * 1024) return toast(`El archivo puede pesar hasta ${limit} MB`, 'error')
    setBusy(true)
    try {
      const r = await uploadImage(file, folder)
      onChange(r.key, r.url)
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(false)
      if (ref.current) ref.current.value = ''
    }
  }
  return (
    <div className="image-input">
      <span className="field-label">{label}</span>
      {kind === 'video' ? (
        <div className="image-input__box" style={{ aspectRatio: '9/16', maxHeight: 260 }}>
          {url && value ? <video src={url} poster={poster ?? undefined} controls preload="metadata" playsInline /> : <span className="muted">MP4 o WebM, vertical, hasta 50 MB</span>}
          {busy && <div className="image-input__busy">Subiendo…</div>}
        </div>
      ) : (
        <div className="file-chip">
          {url && value ? <a href={url} target="_blank" rel="noreferrer">📄 Ver PDF adjunto</a> : <span className="muted">Sin documento</span>}
          {busy && <span className="muted"> · Subiendo…</span>}
        </div>
      )}
      <div className="image-input__actions">
        <button type="button" className="btn btn--sm" onClick={() => ref.current?.click()} disabled={busy}>
          {value ? 'Cambiar' : kind === 'pdf' ? 'Adjuntar PDF' : 'Subir video'}
        </button>
        {value && <button type="button" className="btn btn--sm btn--danger-ghost" onClick={() => onChange(null, null)}>Quitar</button>}
      </div>
      <input ref={ref} type="file" accept={kind === 'pdf' ? 'application/pdf' : 'video/mp4,video/webm'} hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  )
}

/* ---------- Editor de listas de texto (incluye / no incluye) ---------- */
export function ListEditor({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  return (
    <div className="list-editor">
      {value.map((item, i) => (
        <div key={i} className="list-editor__row">
          <input value={item} placeholder={placeholder} onChange={(e) => onChange(value.map((v, j) => (j === i ? e.target.value : v)))} />
          <button type="button" className="icon-btn" title="Quitar" onClick={() => onChange(value.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <button type="button" className="btn btn--sm" onClick={() => onChange([...value, ''])}>+ Agregar</button>
    </div>
  )
}

/* ---------- Editor de itinerario ---------- */
type Day = { title: string; description?: string | null }
export function ItineraryEditor({ value, onChange }: { value: Day[]; onChange: (v: Day[]) => void }) {
  const set = (i: number, patch: object) => onChange(value.map((d, j) => (j === i ? { ...d, ...patch } : d)))
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir
    if (j < 0 || j >= value.length) return
    const copy = [...value]
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
    onChange(copy)
  }
  return (
    <div className="itinerary-editor">
      {value.map((d, i) => (
        <div key={i} className="itinerary-editor__day">
          <div className="itinerary-editor__head">
            <strong>Día {i + 1}</strong>
            <div>
              <button type="button" className="icon-btn" onClick={() => move(i, -1)} title="Subir">↑</button>
              <button type="button" className="icon-btn" onClick={() => move(i, 1)} title="Bajar">↓</button>
              <button type="button" className="icon-btn" onClick={() => onChange(value.filter((_, j) => j !== i))} title="Quitar">✕</button>
            </div>
          </div>
          <input placeholder="Título del día" value={d.title} onChange={(e) => set(i, { title: e.target.value })} />
          <textarea placeholder="Descripción" rows={3} value={d.description ?? ''} onChange={(e) => set(i, { description: e.target.value })} />
        </div>
      ))}
      <button type="button" className="btn btn--sm" onClick={() => onChange([...value, { title: '', description: '' }])}>+ Agregar día</button>
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  )
}

/* ================= Multilenguaje ================= */

const filled = (v: unknown) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)

/**
 * Idiomas a los que les falta traducción: un campo cuenta como pendiente
 * cuando tiene contenido en español pero no en ese idioma.
 */
export function missingLangs(values: Array<Tr<unknown> | null | undefined>): Lang[] {
  return LANGS.filter((l) => l !== 'es' && values.some((v) => v && filled(v.es) && !filled(v[l])))
}

export function LangTabs({ lang, onChange, missing = [], enabled = [...LANGS] }: {
  lang: Lang; onChange: (l: Lang) => void; missing?: Lang[]; enabled?: Lang[]
}) {
  return (
    <div className="tabs lang-tabs" role="tablist">
      {LANGS.map((l) => (
        <button key={l} type="button" role="tab" aria-selected={l === lang} className={l === lang ? 'active' : ''} onClick={() => onChange(l)}>
          {LANG_META[l].flag} {LANG_META[l].label}
          {l !== 'es' && enabled.includes(l) && (
            <span className={`dot ${missing.includes(l) ? 'dot--warn' : 'dot--ok'}`} title={missing.includes(l) ? 'Falta traducir' : 'Completo'} />
          )}
          {!enabled.includes(l) && <span className="muted small"> (inactivo)</span>}
        </button>
      ))}
    </div>
  )
}

/** Badges compactos para listados: muestra qué idiomas faltan */
export function MissingBadges({ values }: { values: Array<Tr<unknown> | null | undefined> }) {
  const miss = missingLangs(values)
  if (!miss.length) return <span className="tr-ok" title="Traducido en todos los idiomas">✓ 4 idiomas</span>
  return <span className="tr-miss" title="Falta traducir">{miss.map((l) => l.toUpperCase()).join(' · ')}</span>
}

/* ---------- Traducción automática (ES <-> EN / PT / 中文) ---------- */

const OTHER_LANGS = LANGS.filter((l) => l !== 'es')
type Go = (from: Lang, to: Lang) => void

/**
 * Estado y avisos de una traducción en curso. `run` devuelve los textos traducidos
 * (o null si falló) y avisa con qué servicio se tradujo.
 */
function useTranslator() {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const run = async (texts: string[], from: Lang, to: Lang): Promise<string[] | null> => {
    setBusy(`${from}>${to}`)
    try {
      const r = await translateTexts(texts, from, to)
      const via = r.provider === 'deepl' ? 'DeepL' : 'MyMemory'
      toast(`${LANG_META[from].short} → ${LANG_META[to].short}: borrador traducido con ${via}${r.fallback ? ' (DeepL no respondió)' : ''}. Revísalo antes de guardar.`)
      return r.texts
    } catch (e) {
      toast((e as Error).message, 'error')
      return null
    } finally {
      setBusy(null)
    }
  }
  return { busy, run }
}

/** Mantiene a mano el valor y el onChange más recientes mientras se espera la traducción */
function useLatest<T>(value: T) {
  const ref = useRef(value)
  useEffect(() => { ref.current = value })
  return ref
}

const confirmReplace = (to: Lang, hasContent: boolean) =>
  !hasContent || window.confirm(`Ya hay contenido en ${LANG_META[to].label}. ¿Reemplazarlo por la traducción automática?`)

/**
 * Botones de traducción de un campo.
 * En la pestaña Español: ES → EN, ES → PT, ES → 中文.
 * En las demás: traer del español (ES → idioma) y retorno (idioma → ES).
 */
export function TranslateButtons({ lang, has, busy, go }: { lang: Lang; has: (l: Lang) => boolean; busy: string | null; go: Go }) {
  const pairs: Array<[Lang, Lang]> = lang === 'es' ? OTHER_LANGS.map((l) => ['es', l]) : [['es', lang], [lang, 'es']]
  return (
    <span className="tr-buttons">
      {pairs.map(([from, to]) => {
        const key = `${from}>${to}`
        const foreign = from === 'es' ? to : from
        return (
          <button
            key={key} type="button" className="tr-btn" disabled={!!busy || !has(from)}
            title={has(from) ? `Traducir de ${LANG_META[from].label} a ${LANG_META[to].label}` : `Primero escribe el texto en ${LANG_META[from].label}`}
            onClick={() => go(from, to)}
          >
            {busy === key ? 'Traduciendo…' : <>{LANG_META[foreign].flag} {LANG_META[from].short} → {LANG_META[to].short}</>}
          </button>
        )
      })}
    </span>
  )
}

/** Traducción de un valor de texto simple (lo usan TrInput y los textos alternativos de la galería) */
export function useTrText(value: Tr | undefined, onChange: (v: Tr) => void, maxLength?: number) {
  const { busy, run } = useTranslator()
  const toast = useToast()
  const latest = useLatest({ value, onChange })
  const go: Go = async (from, to) => {
    const text = (value?.[from] ?? '').trim()
    if (!text || !confirmReplace(to, !!value?.[to]?.trim())) return
    const out = await run([text], from, to)
    if (!out) return
    let result = out[0]
    if (maxLength && result.length > maxLength) {
      result = result.slice(0, maxLength)
      toast(`La traducción superaba los ${maxLength} caracteres y se recortó: revísala.`, 'error')
    }
    latest.current.onChange({ ...latest.current.value, [to]: result })
  }
  return { busy, go, has: (l: Lang) => !!value?.[l]?.trim() }
}

/** Campo de texto traducible (edita el idioma activo) */
export function TrInput({ label, value, onChange, lang, multiline = false, rows = 3, required = false, hint, maxLength }: {
  label: string; value: Tr | undefined; onChange: (v: Tr) => void; lang: Lang
  multiline?: boolean; rows?: number; required?: boolean; hint?: string; maxLength?: number
}) {
  const v = value ?? {}
  const set = (text: string) => onChange({ ...v, [lang]: text })
  const ref = lang !== 'es' ? v.es : undefined
  const tr = useTrText(value, onChange, maxLength)
  return (
    <label className="field">
      <span className="field-label">{label} <span className="lang-chip">{LANG_META[lang].short}</span></span>
      {multiline
        ? <textarea rows={rows} value={v[lang] ?? ''} maxLength={maxLength} required={required && lang === 'es'} onChange={(e) => set(e.target.value)} lang={LANG_META[lang].locale} />
        : <input value={v[lang] ?? ''} maxLength={maxLength} required={required && lang === 'es'} onChange={(e) => set(e.target.value)} lang={LANG_META[lang].locale} />}
      <TranslateButtons lang={lang} has={tr.has} busy={tr.busy} go={tr.go} />
      {ref && <small className="ref-text" title="Texto en español como referencia">ES: {ref.length > 160 ? ref.slice(0, 160) + '…' : ref}</small>}
      {hint && <small className="muted">{hint}</small>}
    </label>
  )
}

/** Lista traducible (incluye, no incluye, qué llevar, destacados) */
export function TrList({ value, onChange, lang }: { value: Tr<string[]> | undefined; onChange: (v: Tr<string[]>) => void; lang: Lang }) {
  const v = value ?? {}
  const items = v[lang] ?? []
  const es = v.es ?? []
  const { busy, run } = useTranslator()
  const latest = useLatest({ value, onChange })
  const clean = (l: Lang) => (v[l] ?? []).map((x) => x.trim()).filter(Boolean)
  const go: Go = async (from, to) => {
    const source = clean(from)
    if (!source.length || !confirmReplace(to, clean(to).length > 0)) return
    const out = await run(source, from, to)
    if (out) latest.current.onChange({ ...latest.current.value, [to]: out })
  }
  return (
    <>
      {lang !== 'es' && items.length === 0 && es.length > 0 && (
        <button type="button" className="btn btn--sm copy-btn" onClick={() => onChange({ ...v, [lang]: [...es] })}>
          Copiar {es.length} elementos del español para traducir
        </button>
      )}
      <ListEditor value={items} onChange={(list) => onChange({ ...v, [lang]: list })} />
      <TranslateButtons lang={lang} has={(l) => clean(l).length > 0} busy={busy} go={go} />
      {lang !== 'es' && es.length > 0 && <small className="ref-text">ES: {es.join(' · ')}</small>}
    </>
  )
}

export function TrItinerary({ value, onChange, lang }: { value: Tr<Day[]> | undefined; onChange: (v: Tr<Day[]>) => void; lang: Lang }) {
  const v = value ?? {}
  const days = v[lang] ?? []
  const es = v.es ?? []
  const { busy, run } = useTranslator()
  const latest = useLatest({ value, onChange })
  const clean = (l: Lang) => (v[l] ?? []).filter((d) => d.title.trim())
  const go: Go = async (from, to) => {
    const source = clean(from)
    if (!source.length || !confirmReplace(to, clean(to).length > 0)) return
    const out = await run(source.flatMap((d) => [d.title, d.description ?? '']), from, to)
    if (!out) return
    latest.current.onChange({ ...latest.current.value, [to]: source.map((_, i) => ({ title: out[i * 2], description: out[i * 2 + 1] })) })
  }
  return (
    <>
      {lang !== 'es' && days.length === 0 && es.length > 0 && (
        <button type="button" className="btn btn--sm copy-btn" onClick={() => onChange({ ...v, [lang]: es.map((d) => ({ ...d })) })}>
          Copiar los {es.length} días del español para traducir
        </button>
      )}
      <ItineraryEditor value={days} onChange={(list) => onChange({ ...v, [lang]: list })} />
      <TranslateButtons lang={lang} has={(l) => clean(l).length > 0} busy={busy} go={go} />
    </>
  )
}
