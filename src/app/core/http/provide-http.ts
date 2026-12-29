import { EnvironmentProviders, Injectable, inject, makeEnvironmentProviders } from '@angular/core';
import {
  FetchBackend,
  HttpBackend,
  HttpEvent,
  HttpRequest,
  HttpXhrBackend,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { Observable } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { contextInterceptor } from './context.interceptor';
import { errorInterceptor } from './error.interceptor';

/** `fetch` cannot say how far an upload is. A request that asks for it (`reportUploadProgress`) goes by `XMLHttpRequest`, and no other. */
@Injectable()
class AppHttpBackend implements HttpBackend {
  private readonly fetch = inject(FetchBackend);
  private readonly xhr = inject(HttpXhrBackend);

  handle(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
    return (request.reportUploadProgress ? this.xhr : this.fetch).handle(request);
  }
}

export function provideHttp(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideHttpClient(withInterceptors([authInterceptor, contextInterceptor, errorInterceptor])),
    HttpXhrBackend,
    { provide: HttpBackend, useClass: AppHttpBackend },
  ]);
}
