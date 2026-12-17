const TOKEN_KEY = 'campus_vault_token';

export function getToken() {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
    if (typeof window === 'undefined') return;
    if (token) {
        localStorage.setItem(TOKEN_KEY, token);
    } else {
        localStorage.removeItem(TOKEN_KEY);
    }
}

export async function apiRequest(path, { method = 'GET', body, formData } = {}) {
    const headers = {};
    const token = getToken();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    if (body !== undefined && !formData) {
        headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(path, {
        method,
        headers,
        body: formData || (body !== undefined ? JSON.stringify(body) : undefined),
    });

    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await res.json() : null;

    if (!res.ok) {
        throw new Error(payload?.error || `Request failed (${res.status})`);
    }

    return payload;
}
