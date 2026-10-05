// Shared API client for the static multi-page frontend.
const API_BASE_URL = window.location.hostname === 'localhost'
  && !['8080', '8765'].includes(window.location.port)
  ? 'http://localhost:3001'
  : '';

class ApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

class ApiClient {
  constructor() {
    this.baseUrl = API_BASE_URL;
    this.csrfToken = null;
    this.refreshPromise = null;
  }

  async request(method, path, body = null, options = {}) {
    const normalizedMethod = method.toUpperCase();
    const headers = new Headers(options.headers || {});
    if (body !== null && normalizedMethod !== 'GET') {
      headers.set('Content-Type', 'application/json');
    }

    if (!['GET', 'HEAD', 'OPTIONS'].includes(normalizedMethod)) {
      await this.ensureCsrfToken();
      headers.set('X-CSRF-Token', this.csrfToken);
    }

    const config = {
      ...options,
      method: normalizedMethod,
      headers,
      credentials: 'include',
    };
    if (body !== null && normalizedMethod !== 'GET') {
      config.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, config);
      if (
        response.status === 401 &&
        !options.skipRefresh &&
        !['/v1/auth/login', '/v1/auth/register', '/v1/auth/refresh'].includes(path)
      ) {
        if (await this.refreshToken()) {
          response = await fetch(`${this.baseUrl}${path}`, config);
        }
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      const networkError = new Error('Network error. Please check your connection.');
      networkError.networkError = true;
      throw networkError;
    }

    return this.handleResponse(response);
  }

  async handleResponse(response) {
    const data = response.status === 204
      ? null
      : await response.json().catch(() => null);
    if (!response.ok) {
      const message = Array.isArray(data?.message)
        ? data.message.join(', ')
        : data?.message || data?.error || 'An error occurred';
      throw new ApiError(response.status, message, data);
    }
    return data;
  }

  async ensureCsrfToken() {
    if (this.csrfToken) return;
    let response;
    try {
      response = await fetch(`${this.baseUrl}/v1/auth/csrf`, {
        method: 'GET',
        credentials: 'include',
      });
    } catch {
      throw new Error('Unable to establish a secure API session. Check your connection.');
    }
    const data = await this.handleResponse(response);
    if (!data?.csrfToken) {
      throw new Error('The API did not provide a CSRF token.');
    }
    this.csrfToken = data.csrfToken;
  }

  async refreshToken() {
    if (this.refreshPromise) return this.refreshPromise;
    this.refreshPromise = (async () => {
      await this.ensureCsrfToken();
      let response;
      try {
        response = await fetch(`${this.baseUrl}/v1/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': this.csrfToken,
          },
          body: '{}',
        });
      } catch {
        throw new Error('Unable to refresh your session. Check your connection.');
      }
      if (response.status === 401) return false;
      await this.handleResponse(response);
      return true;
    })().finally(() => {
      this.refreshPromise = null;
    });
    return this.refreshPromise;
  }

  get(path) { return this.request('GET', path); }
  post(path, body) { return this.request('POST', path, body); }
  patch(path, body) { return this.request('PATCH', path, body); }
  delete(path) { return this.request('DELETE', path); }
}

const api = new ApiClient();
