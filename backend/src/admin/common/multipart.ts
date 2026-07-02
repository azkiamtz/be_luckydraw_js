import type { FastifyRequest } from 'fastify';

export interface ParsedUpload {
  fields: Record<string, string>;
  file?: { buffer: Buffer; filename: string; mimetype: string };
}

/**
 * Parse a multipart/form-data request into text fields + a single file.
 * Used by the Asset upload endpoints (@fastify/multipart must be registered).
 */
export async function parseSingleFileUpload(req: FastifyRequest): Promise<ParsedUpload> {
  const result: ParsedUpload = { fields: {} };
  const anyReq = req as unknown as { parts: () => AsyncIterableIterator<any> };

  for await (const part of anyReq.parts()) {
    if (part.type === 'file') {
      const buffer = await part.toBuffer();
      result.file = { buffer, filename: part.filename, mimetype: part.mimetype };
    } else {
      result.fields[part.fieldname] = part.value;
    }
  }

  return result;
}
