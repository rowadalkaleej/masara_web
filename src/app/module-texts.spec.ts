import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TRANSLOCO_SCOPE, Translation, provideTransloco } from '@jsverse/transloco';
import { Observable, Subject, of } from 'rxjs';
import { routes } from './app.routes';

@Component({ selector: 'app-stub', template: '' })
class Stub {}

function scopeOf(route: Route): string | undefined {
  const own = [route.providers ?? []].flat(Infinity) as { provide?: unknown; useValue?: string }[];
  return own.find((p) => p.provide === TRANSLOCO_SCOPE)?.useValue;
}

function withTexts(tree: Routes): Route[] {
  return tree.flatMap((r) => [...(scopeOf(r) ? [r] : []), ...withTexts(r.children ?? [])]);
}

/** Every module that the app loads by a route, by the path it opens at. */
const modules = [...routes, ...routes.flatMap((r) => r.children ?? [])]
  .filter((r) => r.loadChildren)
  .map((r) => [r.path!, r] as const);

describe('the texts of each module', () => {
  it.each(modules)('are there before a page of /%s opens', async (_, route) => {
    const found = withTexts((await route.loadChildren!()) as Routes);
    expect(found.length).toBeGreaterThan(0);

    for (const { providers, resolve, ...rest } of found) {
      const scope = scopeOf({ ...rest, providers })!;
      const texts = new Subject<Translation>();
      const asked = vi.fn();
      class Loader {
        getTranslation(path: string): Observable<Translation> {
          asked(path);
          return path === `${scope}/en` ? texts : of({});
        }
      }
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          // Only what loads the texts: neither the guards nor the screen.
          provideRouter([{ path: 'page', providers, resolve, component: Stub }]),
          provideTransloco({
            config: { availableLangs: ['en'], defaultLang: 'en', prodMode: true },
            loader: Loader,
          }),
        ],
      });
      const harness = await RouterTestingHarness.create();
      const opened = harness.navigateByUrl('/page');
      // Time for a page that does not wait to open.
      await new Promise((done) => setTimeout(done));
      expect(harness.routeNativeElement).toBeNull();

      texts.next({ title: 'Title' });
      texts.complete();
      await opened;
      expect(harness.routeNativeElement?.tagName).toBe('APP-STUB');

      await harness.navigateByUrl('/');
      await harness.navigateByUrl('/page');
      expect(asked.mock.calls.filter(([path]) => path === `${scope}/en`)).toHaveLength(1);
    }
  });
});
