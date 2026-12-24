import { BadRequestException, PipeTransform } from '@nestjs/common';
import { isAttributeKey, type AttributeKey } from '@stark/shared';

/** 400 unless the route's :key is one of ATTRIBUTE_CATEGORIES' attribute keys. */
export class ParseAttributeKeyPipe implements PipeTransform<string, AttributeKey> {
  transform(value: string): AttributeKey {
    if (!isAttributeKey(value)) throw new BadRequestException(`Unknown attribute key: ${value}`);
    return value;
  }
}
