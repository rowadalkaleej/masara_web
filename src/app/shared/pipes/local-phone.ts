import { Pipe, PipeTransform } from '@angular/core';

/**
 * A Saudi mobile in the form people type it, `05XXXXXXXX`, where the API stores `+9665XXXXXXXX` (review fix W3).
 * Any other number is shown as stored.
 */
export function localPhone(phone: string | null | undefined): string {
  if (!phone) {
    return '';
  }
  return /^\+9665\d{8}$/.test(phone) ? `0${phone.slice(4)}` : phone;
}

/** `{{ phone | localPhone }}`: see {@link localPhone}. */
@Pipe({ name: 'localPhone' })
export class LocalPhonePipe implements PipeTransform {
  transform(phone: string | null | undefined): string {
    return localPhone(phone);
  }
}
