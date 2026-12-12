import { HttpError } from '../lib/http-error.js';

/**
 * Valida `input` con un esquema Zod. Si falla, lanza un 400 con un mensaje
 * legible y sin detalles internos.
 */
export function parseWith(schema, input) {
  const result = schema.safeParse(input);

  if (!result.success) {
    const detail = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'entrada'}: ${issue.message}`)
      .join('; ');
    throw new HttpError(400, 'INVALID_INPUT', `Parámetros inválidos (${detail})`);
  }

  return result.data;
}
