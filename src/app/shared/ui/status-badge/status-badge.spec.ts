import { Component, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EffectiveSettingsService } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { LevelBadge } from '../level-badge/level-badge';
import { ReviewBadge } from '../review-badge/review-badge';
import { StatusBadge } from './status-badge';

@Component({
  imports: [LevelBadge, ReviewBadge, StatusBadge],
  template: `
    <app-status-badge status="active" />
    <app-status-badge status="inactive" />
    <app-status-badge status="failed" />
    <app-status-badge status="current" />
    <app-level-badge level="platform" />
    <app-level-badge level="branch" />
    <app-review-badge [reviewed]="true" />
    <app-review-badge />
  `,
})
class AllBadges {}

/** The text of each label with the tone that it is drawn in. */
function labels(component: Type<unknown>): Record<string, string> {
  TestBed.configureTestingModule({
    imports: [
      component,
      TranslocoTestingModule.forRoot({
        langs: {
          en: {
            status: {
              active: 'Active',
              inactive: 'Inactive',
              failed: 'Failed',
              current: 'Current',
            },
            level: { platform: 'Organization', branch: 'Branch' },
            definitions: { review: { reviewed: 'Reviewed', notReviewed: 'Not reviewed' } },
          },
        },
        translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
      }),
    ],
    providers: [{ provide: EffectiveSettingsService, useValue: { showReviewBadges: () => true } }],
  });
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  const tags = [...(fixture.nativeElement as HTMLElement).querySelectorAll('app-tag > .tag')];
  return Object.fromEntries(
    tags.map((tag) => [tag.textContent!.trim(), tag.className.replace('tag tag-', '')]),
  );
}

describe('The badges', () => {
  it('are the shared tag, and gold is only for what waits for somebody', () => {
    expect(labels(AllBadges)).toEqual({
      Active: 'success',
      Inactive: 'neutral',
      Failed: 'problem',
      Current: 'information',
      Organization: 'information',
      Branch: 'neutral',
      Reviewed: 'success',
      'Not reviewed': 'waiting',
    });
  });
});
