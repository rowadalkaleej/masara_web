import { Pipe, PipeTransform } from '@angular/core';
import { CountTextPipe } from '@shared';

/** `{{ 3 | iepCount: 'iep.sessionCount' }}`: "3 sessions", in the plural form of the language. */
@Pipe({ name: 'iepCount', pure: false })
export class IepCountPipe extends CountTextPipe implements PipeTransform {}
