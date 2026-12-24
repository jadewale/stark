import { applyDecorators, Type } from '@nestjs/common';
import { ApiConsumes, ApiExtension, ApiExtraModels, OpenAPIObject } from '@nestjs/swagger';

const FORM = 'application/x-www-form-urlencoded';
const FORM_SCHEMA = 'x-form-schema';

/**
 * Accept a form as well as JSON, form first so Swagger opens on fields. Nest gives every content
 * type the same schema, so `formType` (a flat shape the form can carry) is swapped in by useFormSchemas.
 */
export function ApiFormOrJsonBody(formType?: Type<unknown>) {
  const decorators = [ApiConsumes(FORM, 'application/json')];
  if (formType) decorators.push(ApiExtraModels(formType), ApiExtension(FORM_SCHEMA, formType.name));
  return applyDecorators(...decorators);
}

/** Points each ApiFormOrJsonBody form at its flat schema. JSON keeps its schema and examples. */
export function useFormSchemas(doc: OpenAPIObject): OpenAPIObject {
  for (const path of Object.values(doc.paths)) {
    for (const op of Object.values(path)) {
      const name = op?.[FORM_SCHEMA];
      if (typeof name !== 'string') continue;
      delete op[FORM_SCHEMA];
      const form = op.requestBody?.content?.[FORM];
      if (form) op.requestBody.content[FORM] = { schema: { $ref: `#/components/schemas/${name}` } };
    }
  }
  return doc;
}
