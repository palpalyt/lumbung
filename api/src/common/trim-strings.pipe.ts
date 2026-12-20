// Trims every string in a request body (also inside nested objects and arrays), so
// "  Beras  " and "Beras" are saved the same way and a name of only spaces fails validation.
import { ArgumentMetadata, Injectable, PipeTransform } from '@nestjs/common';

function trimDeep(value: unknown): unknown {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return value.map(trimDeep);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, trimDeep(inner)]));
  }
  return value;
}

@Injectable()
export class TrimStringsPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata) {
    return metadata.type === 'body' ? trimDeep(value) : value;
  }
}
