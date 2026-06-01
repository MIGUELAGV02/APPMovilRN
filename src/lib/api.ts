export const API_BASE_URL =
	process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://18.220.30.72';

export type ApiRecord = Record<string, unknown>;

export interface AuthUser extends ApiRecord {
	id?: number;
	username?: string;
	email?: string;
	role?: string;
	is_active?: boolean;
}

export interface AuthResponse {
	message?: string;
	user?: AuthUser;
	access_token: string;
}

export interface ProductRecord extends ApiRecord {
	id?: number;
	name?: string;
	description?: string | null;
	price?: number | string;
	stock?: number | string;
	is_active?: boolean;
}

export interface UserRecord extends ApiRecord {
	id?: number;
	username?: string;
	email?: string;
	role?: string;
	is_active?: boolean;
}

class ApiError extends Error {
	status: number;
	data: unknown;

	constructor(message: string, status: number, data: unknown) {
		super(message);
		this.name = 'ApiError';
		this.status = status;
		this.data = data;
	}
}

function buildUrl(path: string) {
	return `${API_BASE_URL}${path}`;
}

async function requestJson<T>(
	path: string,
	options: RequestInit = {},
	token?: string,
): Promise<T> {
	const headers = new Headers(options.headers);
	headers.set('Accept', 'application/json');

	if (options.body && !headers.has('Content-Type')) {
		headers.set('Content-Type', 'application/json');
	}

	if (token) {
		headers.set('Authorization', `Bearer ${token}`);
	}

	const response = await fetch(buildUrl(path), {
		...options,
		headers,
	});

	const rawText = await response.text();
	let data: unknown = null;

	if (rawText) {
		try {
			data = JSON.parse(rawText) as unknown;
		} catch {
			data = rawText;
		}
	}

	if (!response.ok) {
		const message =
			data && typeof data === 'object' && 'message' in data
				? String((data as { message?: unknown }).message ?? `Request failed (${response.status})`)
				: `Request failed (${response.status})`;
		throw new ApiError(message, response.status, data);
	}

	return data as T;
}

export function isApiError(error: unknown): error is ApiError {
	return error instanceof ApiError;
}

export function getApiErrorMessage(error: unknown) {
	if (isApiError(error)) {
		return error.message;
	}

	if (error instanceof Error) {
		return error.message;
	}

	return 'No se pudo conectar con el API';
}

export function loginUser(payload: { email: string; password: string }) {
	return requestJson<AuthResponse>('/api/auth/login', {
		method: 'POST',
		body: JSON.stringify(payload),
	});
}

export function registerUser(payload: {
	username: string;
	email: string;
	password: string;
	role?: string;
}) {
	return requestJson<AuthResponse>('/api/auth/register', {
		method: 'POST',
		body: JSON.stringify(payload),
	});
}

export function createUser(
	token: string,
	payload: {
		username: string;
		email: string;
		password: string;
		role?: string;
	},
) {
	return requestJson<{ message?: string; user?: UserRecord; access_token?: string }>('/api/auth/register', {
		method: 'POST',
		body: JSON.stringify(payload),
	}, token);
}

export function getCurrentUser(token: string) {
	return requestJson<{ user?: AuthUser; identity?: string; claims?: ApiRecord }>('/api/auth/me', {
		method: 'GET',
	}, token);
}

export function listProducts(token: string) {
	return requestJson<{ items?: ProductRecord[] }>('/api/products', {
		method: 'GET',
	}, token);
}

export function listUsers(token: string) {
	return requestJson<{ items?: UserRecord[] }>('/api/users', {
		method: 'GET',
	}, token);
}

export function createProduct(
	token: string,
	payload: { name: string; description: string; price: string; stock: number; is_active: boolean },
) {
	return requestJson<{ message?: string; product?: ProductRecord }>('/api/products', {
		method: 'POST',
		body: JSON.stringify(payload),
	}, token);
}

export function updateProduct(
	token: string,
	productId: number,
	payload: { name: string; description: string; price: string; stock: number; is_active: boolean },
) {
	return requestJson<{ message?: string; product?: ProductRecord }>(`/api/products/${productId}`, {
		method: 'PATCH',
		body: JSON.stringify(payload),
	}, token);
}

export function deleteProduct(token: string, productId: number) {
	return requestJson<{ message?: string }>(`/api/products/${productId}`, {
		method: 'DELETE',
	}, token);
}

export function updateUser(
	token: string,
	userId: number,
	payload: { username?: string; email?: string; password?: string; is_active?: boolean },
) {
	return requestJson<{ message?: string; user?: UserRecord }>(`/api/users/${userId}`, {
		method: 'PATCH',
		body: JSON.stringify(payload),
	}, token);
}

export function deleteUser(token: string, userId: number) {
	return requestJson<{ message?: string }>(`/api/users/${userId}`, {
		method: 'DELETE',
	}, token);
}
