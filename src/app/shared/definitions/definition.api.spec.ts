import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { APP_CONFIG } from '@core';
import { DefinitionApis, auditEntityOf } from './definition.api';

describe('DefinitionApis', () => {
  it('looks up definitions of any type under the root of their module', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    TestBed.inject(DefinitionApis).lookupIn('education', ['a', 'b']).subscribe();
    const { request } = TestBed.inject(HttpTestingController).expectOne(
      (r) => r.url === '/api/v1/education/definitions/lookup',
    );
    expect(request.params.get('ids')).toBe('a,b');
  });
});

describe('auditEntityOf', () => {
  it('names the dedicated Education tables by their own entity', () => {
    expect(auditEntityOf('education.stage')).toBe('Stage');
    expect(auditEntityOf('education.grade')).toBe('Grade');
    expect(auditEntityOf('education.subject')).toBe('Subject');
    expect(auditEntityOf('education.program')).toBe('Program');
  });

  it('keeps the generic row entity for Catalog definitions', () => {
    expect(auditEntityOf('catalog.skill')).toBe('ReferenceDefinition');
  });
});
