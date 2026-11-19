export const environment = {
  production: false,
  // Same origin as the dev server: proxy.conf.json forwards /api to the API (http://localhost:5080), so the
  // refresh cookie (SameSite=Strict, path /api/v1/identity/auth) behaves exactly as in production.
  apiBaseUrl: '/api',
};
