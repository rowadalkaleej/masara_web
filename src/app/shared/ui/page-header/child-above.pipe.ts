import { Pipe, PipeTransform } from '@angular/core';
import { PageAbove } from './page-header';

/**
 * The pages above one that a guardian reads about their child, for `<app-page-header [above]>`: their children, the page of this
 * child, and then those given. A page that does not know the name, or not yet, leaves it out.
 */
export function childAbove(
  studentId: string,
  name: string | null = null,
  then: readonly PageAbove[] = [],
): PageAbove[] {
  return [
    { labelKey: 'nav.myChildren', link: '/my-children' },
    {
      ...(name ? { label: name } : { labelKey: 'layout.childPage' }),
      link: ['/my-children', studentId],
    },
    ...then,
  ];
}

/** `childAbove` in a template. */
@Pipe({ name: 'childAbove' })
export class ChildAbovePipe implements PipeTransform {
  transform(id: string, name?: string | null, then?: readonly PageAbove[]): PageAbove[] {
    return childAbove(id, name, then);
  }
}
