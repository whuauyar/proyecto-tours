import { test } from '@japa/runner'
import {
  MYMEMORY_MAX_BYTES,
  TranslationError,
  decodeEntities,
  isLangPair,
  splitByBytes,
  translateTexts,
} from '#services/translator'

type Llamada = { url: string; init?: RequestInit }

/** Simula fetch: registra las llamadas y responde con lo que indique `responder` */
function fetchSimulado(
  responder: (url: string, init?: RequestInit) => { status?: number; body: unknown }
) {
  const llamadas: Llamada[] = []
  const fetcher = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = String(entrada)
    llamadas.push({ url, init })
    const { status = 200, body } = responder(url, init)
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetcher, llamadas }
}

const respuestaMyMemory = (texto: string, estado: number | string = 200) => ({
  body: { responseStatus: estado, responseData: { translatedText: texto } },
})
const textoDe = (url: string) => new URL(url).searchParams.get('q') ?? ''
const bytes = (s: string) => Buffer.byteLength(s, 'utf8')

test.group('Traductor | pares de idiomas', () => {
  test('acepta solo pares con el español en un extremo', ({ assert }) => {
    assert.isTrue(isLangPair('es', 'en'))
    assert.isTrue(isLangPair('pt', 'es'))
    assert.isTrue(isLangPair('zh', 'es'))
    assert.isFalse(isLangPair('en', 'pt'))
    assert.isFalse(isLangPair('es', 'es'))
    assert.isFalse(isLangPair('es', 'fr'))
    assert.isFalse(isLangPair('de', 'es'))
  })
})

test.group('Traductor | corte por bytes', () => {
  test('devuelve el texto completo cuando cabe en el límite', ({ assert }) => {
    assert.deepEqual(splitByBytes('Hola mundo.'), ['Hola mundo.'])
  })

  test('corta por frases sin perder contenido', ({ assert }) => {
    const frase = 'Visitamos Machu Picchu al amanecer con guía oficial.'
    const trozos = splitByBytes(Array(30).fill(frase).join(' '))
    assert.isAbove(trozos.length, 1)
    trozos.forEach((t) => assert.isAtMost(bytes(t), MYMEMORY_MAX_BYTES))
    assert.equal(trozos.join(' '), Array(30).fill(frase).join(' '))
  })

  test('corta por palabras una frase más larga que el límite', ({ assert }) => {
    const larga = Array(200).fill('montaña').join(' ')
    const trozos = splitByBytes(larga, 60)
    trozos.forEach((t) => assert.isAtMost(bytes(t), 60))
    assert.equal(trozos.join(' '), larga)
  })

  test('corta por caracteres el chino, que no lleva espacios', ({ assert }) => {
    const chino = '马丘比丘'.repeat(80)
    const trozos = splitByBytes(chino, 90)
    trozos.forEach((t) => assert.isAtMost(bytes(t), 90))
    assert.equal(trozos.join(''), chino)
  })
})

test.group('Traductor | entidades HTML', () => {
  test('convierte las entidades que devuelve MyMemory', ({ assert }) => {
    assert.equal(
      decodeEntities('It&#39;s &quot;Cusco&quot; &amp; Puno &lt;3 &gt; &apos;ok&apos; &#243;'),
      `It's "Cusco" & Puno <3 > 'ok' ó`
    )
  })
})

test.group('Traductor | MyMemory', () => {
  test('traduce, conserva párrafos y usa los códigos de idioma correctos', async ({ assert }) => {
    const { fetcher, llamadas } = fetchSimulado((url) => respuestaMyMemory(`EN(${textoDe(url)})`))
    const r = await translateTexts(['Hola\n\nAdiós', 'Hola'], 'es', 'en', {
      fetcher,
      cache: new Map(),
      myMemoryEmail: 'a@b.pe',
    })
    assert.deepEqual(r, {
      texts: ['EN(Hola)\n\nEN(Adiós)', 'EN(Hola)'],
      provider: 'mymemory',
      fallback: false,
    })
    assert.lengthOf(llamadas, 2)
    const qs = new URL(llamadas[0].url).searchParams
    assert.equal(qs.get('langpair'), 'es-ES|en-US')
    assert.equal(qs.get('de'), 'a@b.pe')
  })

  test('usa zh-CN y pt-BR, y no envía correo si no está configurado', async ({ assert }) => {
    const { fetcher, llamadas } = fetchSimulado(() => respuestaMyMemory('ok'))
    await translateTexts(['你好'], 'zh', 'es', { fetcher, cache: new Map() })
    await translateTexts(['Hola'], 'es', 'pt', { fetcher, cache: new Map() })
    assert.equal(new URL(llamadas[0].url).searchParams.get('langpair'), 'zh-CN|es-ES')
    assert.equal(new URL(llamadas[1].url).searchParams.get('langpair'), 'es-ES|pt-BR')
    assert.isNull(new URL(llamadas[0].url).searchParams.get('de'))
  })

  test('parte los textos largos y los une con espacio (sin espacio en chino)', async ({
    assert,
  }) => {
    const largo = Array(30).fill('Visitamos Machu Picchu al amanecer con guía oficial.').join(' ')
    const en = fetchSimulado(() => respuestaMyMemory('x'))
    const rEn = await translateTexts([largo], 'es', 'en', { fetcher: en.fetcher, cache: new Map() })
    assert.isAbove(en.llamadas.length, 1)
    assert.equal(rEn.texts[0], Array(en.llamadas.length).fill('x').join(' '))
    const zh = fetchSimulado(() => respuestaMyMemory('字'))
    const rZh = await translateTexts([largo], 'es', 'zh', { fetcher: zh.fetcher, cache: new Map() })
    assert.equal(rZh.texts[0], '字'.repeat(zh.llamadas.length))
  })

  test('no repite la consulta de un texto ya traducido', async ({ assert }) => {
    const cache = new Map<string, string>()
    const { fetcher, llamadas } = fetchSimulado(() => respuestaMyMemory('Hello'))
    await translateTexts(['Hola'], 'es', 'en', { fetcher, cache })
    const r = await translateTexts(['Hola', ''], 'es', 'en', { fetcher, cache })
    assert.lengthOf(llamadas, 1)
    assert.deepEqual(r.texts, ['Hello', ''])
  })

  test('vacía la memoria cuando supera su límite', async ({ assert }) => {
    const cache = new Map<string, string>(
      Array.from({ length: 3000 }, (_, i) => [`k${i}`, 'v'] as [string, string])
    )
    const { fetcher } = fetchSimulado(() => respuestaMyMemory('Hello'))
    await translateTexts(['Hola'], 'es', 'en', { fetcher, cache })
    assert.equal(cache.size, 1)
  })

  test('avisa cuando se agotó el cupo diario (estado 429)', async ({ assert }) => {
    const { fetcher } = fetchSimulado(() => respuestaMyMemory('cualquier cosa', '429'))
    await assert.rejects(async () => {
      await translateTexts(['Hola'], 'es', 'en', { fetcher, cache: new Map() })
    }, /cupo gratuito/)
  })

  test('avisa cuando el cupo agotado llega como texto de advertencia', async ({ assert }) => {
    const { fetcher } = fetchSimulado(() =>
      respuestaMyMemory('MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY')
    )
    await assert.rejects(async () => {
      await translateTexts(['Hola'], 'es', 'en', { fetcher, cache: new Map() })
    }, /cupo gratuito/)
  })

  test('falla con un error propio si la respuesta no sirve', async ({ assert }) => {
    const vacio = fetchSimulado(() => respuestaMyMemory(''))
    await assert.rejects(async () => {
      await translateTexts(['Hola'], 'es', 'en', { fetcher: vacio.fetcher, cache: new Map() })
    }, /MyMemory: error 200/)
    const noJson = fetchSimulado(() => ({ status: 500, body: 'caído' }))
    try {
      await translateTexts(['Hola'], 'es', 'en', { fetcher: noJson.fetcher, cache: new Map() })
      assert.fail('debió fallar')
    } catch (error) {
      assert.instanceOf(error, TranslationError)
      assert.match((error as Error).message, /MyMemory: error 500/)
    }
  })
})

test.group('Traductor | DeepL', () => {
  const respuestaDeepl = (init?: RequestInit) => {
    const { text } = JSON.parse(String(init?.body)) as { text: string[] }
    return { body: { translations: text.map((t) => ({ text: `ZH(${t})` })) } }
  }

  test('usa la API gratuita con claves :fx y los códigos EN-US / PT-BR / ZH-HANS', async ({
    assert,
  }) => {
    const { fetcher, llamadas } = fetchSimulado((_, init) => respuestaDeepl(init))
    const r = await translateTexts(['Hola\nAdiós'], 'es', 'zh', {
      fetcher,
      cache: new Map(),
      deeplKey: 'clave:fx',
    })
    assert.deepEqual(r, { texts: ['ZH(Hola)\nZH(Adiós)'], provider: 'deepl', fallback: false })
    assert.lengthOf(llamadas, 1)
    assert.equal(llamadas[0].url, 'https://api-free.deepl.com/v2/translate')
    assert.equal(
      (llamadas[0].init?.headers as Record<string, string>).Authorization,
      'DeepL-Auth-Key clave:fx'
    )
    assert.deepInclude(JSON.parse(String(llamadas[0].init?.body)), {
      source_lang: 'ES',
      target_lang: 'ZH-HANS',
      text: ['Hola', 'Adiós'],
    })
  })

  test('usa la API de pago con las demás claves y envía por lotes', async ({ assert }) => {
    const { fetcher, llamadas } = fetchSimulado((_, init) => respuestaDeepl(init))
    const textos = Array.from({ length: 45 }, (_, i) => `Línea ${i}`)
    const r = await translateTexts(textos, 'es', 'en', {
      fetcher,
      cache: new Map(),
      deeplKey: 'clave-pro',
    })
    assert.lengthOf(llamadas, 2)
    assert.equal(llamadas[0].url, 'https://api.deepl.com/v2/translate')
    assert.equal(JSON.parse(String(llamadas[0].init?.body)).target_lang, 'EN-US')
    assert.equal(r.texts[44], 'ZH(Línea 44)')
  })

  for (const [estado, motivo] of [
    [456, 'cupo'],
    [403, 'clave'],
    [500, 'error'],
  ] as const) {
    test(`recurre a MyMemory si DeepL falla (${estado}: ${motivo})`, async ({ assert }) => {
      const { fetcher, llamadas } = fetchSimulado((url) =>
        url.includes('deepl') ? { status: estado, body: {} } : respuestaMyMemory('Hello')
      )
      const r = await translateTexts(['Hola'], 'es', 'en', {
        fetcher,
        cache: new Map(),
        deeplKey: 'clave:fx',
      })
      assert.deepEqual(r, { texts: ['Hello'], provider: 'mymemory', fallback: true })
      assert.lengthOf(llamadas, 2)
    })
  }

  test('recurre a MyMemory si DeepL responde incompleto', async ({ assert }) => {
    const { fetcher } = fetchSimulado((url) =>
      url.includes('deepl') ? { body: {} } : respuestaMyMemory('Hello')
    )
    const r = await translateTexts(['Hola'], 'es', 'en', {
      fetcher,
      cache: new Map(),
      deeplKey: 'clave:fx',
    })
    assert.isTrue(r.fallback)
  })

  test('sin configuración usa fetch global y la memoria compartida', async ({ assert }) => {
    const original = globalThis.fetch
    const { fetcher, llamadas } = fetchSimulado(() => respuestaMyMemory('Thanks'))
    globalThis.fetch = fetcher
    try {
      const primera = await translateTexts(['Gracias'], 'es', 'en')
      const segunda = await translateTexts(['Gracias'], 'es', 'en')
      assert.deepEqual(primera.texts, ['Thanks'])
      assert.deepEqual(segunda.texts, ['Thanks'])
      assert.lengthOf(llamadas, 1)
    } finally {
      globalThis.fetch = original
    }
  })
})
