import axios, { AxiosError, AxiosInstance, AxiosRequestConfig } from 'axios';

export const API_BASE_URL: string =
  (import.meta as any).env?.VITE_API_URL || 'http://localhost:8000';

export class ApiError extends Error {
  statusCode?: number;
  data?: any;

  constructor(message: string, statusCode?: number, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.data = data;
  }
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    let message = 'An unexpected error occurred';
    const data = error.response?.data as any;
    if (data?.detail) {
      if (typeof data.detail === 'string') {
        message = data.detail;
      } else if (Array.isArray(data.detail)) {
        message = data.detail.map((d: any) => d.msg || JSON.stringify(d)).join('; ');
      } else {
        message = JSON.stringify(data.detail);
      }
    } else if (data?.message) {
      message = typeof data.message === 'string' ? data.message : JSON.stringify(data.message);
    } else if (error.message) {
      message = error.message;
    }
    const statusCode = error.response?.status;
    const err = new ApiError(message, statusCode, data);
    return Promise.reject(err);
  }
);

export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await apiClient.request<T>(config);
  return response.data;
}
