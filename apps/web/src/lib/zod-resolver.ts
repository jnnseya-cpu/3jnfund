import { zodResolver as baseResolver } from '@hookform/resolvers/zod';
import type { FieldValues, Resolver } from 'react-hook-form';

/**
 * zodResolver typed by the form's own values. Schemas that convert input (e.g. text to a number) or fill defaults
 * have a different input and output type, which the resolver otherwise refuses to match to the form.
 */
export function zodResolver<T extends FieldValues>(schema: Parameters<typeof baseResolver>[0]): Resolver<T> {
  return baseResolver(schema) as unknown as Resolver<T>;
}
