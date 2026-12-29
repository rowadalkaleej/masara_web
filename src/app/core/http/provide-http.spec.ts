import { FetchBackend, HttpClient, HttpResponse, HttpXhrBackend } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { provideHttp } from './provide-http';

describe('provideHttp', () => {
  it('sends only what asks for the progress of its upload by XMLHttpRequest', async () => {
    const answer = (by: string) => ({ handle: () => of(new HttpResponse({ body: by })) });
    TestBed.configureTestingModule({
      providers: [
        provideHttp(),
        { provide: FetchBackend, useValue: answer('fetch') },
        { provide: HttpXhrBackend, useValue: answer('xhr') },
        { provide: APP_CONFIG, useValue: { production: false, apiBaseUrl: '/api' } },
      ],
    });
    const http = TestBed.inject(HttpClient);

    // Of another origin, so that no session is needed.
    const url = 'https://files.example/x';
    expect(await firstValueFrom(http.post(url, 'x'))).toBe('fetch');
    expect(await firstValueFrom(http.post(url, 'x', { reportUploadProgress: true }))).toBe('xhr');
  });
});
