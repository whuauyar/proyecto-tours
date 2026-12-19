import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import env from '#start/env'
import { TR_LANGS, TranslationError, isLangPair, translateTexts } from '#services/translator'

const MAX_CHARS = 20000

const translateValidator = vine.compile(
  vine.object({
    texts: vine.array(vine.string().minLength(1).maxLength(8000)).minLength(1).maxLength(120),
    source: vine.enum(TR_LANGS),
    target: vine.enum(TR_LANGS),
  })
)

export default class TranslateController {
  /** POST /api/admin/translate { texts, source, target } -> { texts, provider, fallback } */
  async store({ request, response }: HttpContext) {
    const { texts, source, target } = await request.validateUsing(translateValidator)
    if (!isLangPair(source, target)) {
      return response.unprocessableEntity({
        message: 'Solo se traduce entre el español y otro idioma (EN, PT o 中文)',
      })
    }
    if (texts.reduce((n, t) => n + t.length, 0) > MAX_CHARS) {
      return response.unprocessableEntity({
        message: `Demasiado texto de una vez (máximo ${MAX_CHARS} caracteres). Traduce por partes.`,
      })
    }
    try {
      return await translateTexts(texts, source, target, {
        deeplKey: env.get('DEEPL_API_KEY'),
        myMemoryEmail: env.get('MYMEMORY_EMAIL'),
      })
    } catch (error) {
      const message =
        error instanceof TranslationError
          ? error.message
          : 'No se pudo conectar con el servicio de traducción'
      return response.unprocessableEntity({ message })
    }
  }
}
