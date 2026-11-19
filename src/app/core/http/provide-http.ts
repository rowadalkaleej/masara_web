import { EnvironmentProviders } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { authInterceptor } from './auth.interceptor';
import { contextInterceptor } from './context.interceptor';
import { errorInterceptor } from './error.interceptor';

export function provideHttp(): EnvironmentProviders {
  return provideHttpClient(
    withFetch(),
    withInterceptors([authInterceptor, contextInterceptor, errorInterceptor]),
  );
}
