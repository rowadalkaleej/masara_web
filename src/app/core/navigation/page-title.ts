import { Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { filter, merge } from 'rxjs';

const SEPARATOR = ' · ';
const APP = 'app.name';

/** The `title` of a route from the translation keys of its parts. */
export const titleOf = (...keys: string[]) => keys.join(SEPARATOR);
export const partsOf = (title: string) => title.split(SEPARATOR);

/**
 * The title of the browser tab: the page, then the app, in the language of the app. A route gives the translation key of its
 * page as its `title`, or several with `titleOf`: `titleOf('definitions.form.edit', 'education.stages.singular')`. The title says
 * what kind of page it is and never whose: a tab, the history of the browser and a printed page are seen by others too.
 */
@Injectable({ providedIn: 'root' })
export class PageTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly transloco = inject(TranslocoService);
  private page: string[] = [];

  constructor() {
    super();
    const loaded = this.transloco.events$.pipe(filter((e) => e.type === 'translationLoadSuccess'));
    // The texts of a module come after those of the app: until then the title stays as it is.
    merge(this.transloco.langChanges$, loaded)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.areThere([...this.page, APP])) this.show(this.page);
      });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const title = this.buildTitle(snapshot);
    this.page = title ? partsOf(title) : [];
    // The page opens also when its texts could not be loaded.
    this.show(this.areThere(this.page) ? this.page : []);
  }

  private show(page: string[]): void {
    const names = [...page, APP].map((key) => this.transloco.translate<string>(key));
    this.title.setTitle(titleOf(...names));
  }

  private areThere(keys: string[]): boolean {
    const texts = this.transloco.getTranslation(this.transloco.getActiveLang());
    return keys.every((key) => key in texts);
  }
}
