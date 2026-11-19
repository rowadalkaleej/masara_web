import { HttpRequest } from '@angular/common/http';
import { AppConfig } from '../config/app-config';

export function isApiRequest(req: HttpRequest<unknown>, config: AppConfig): boolean {
  return req.url.startsWith(config.apiBaseUrl);
}
