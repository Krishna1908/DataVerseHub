import { QueryClient, QueryFunction } from "@tanstack/react-query";

// CSRF token management
let cachedCsrfToken: string | null = null;

async function getCsrfToken(): Promise<string> {
  // Skip CSRF token in demo mode
  if (import.meta.env.VITE_DEMO_MODE === '1') {
    return 'demo-mode-no-csrf';
  }
  
  if (cachedCsrfToken) {
    return cachedCsrfToken;
  }
  
  try {
    const response = await fetch('/api/auth/csrf', {
      credentials: 'include',
    });
    
    if (!response.ok) {
      throw new Error('Failed to fetch CSRF token');
    }
    
    const data = await response.json();
    cachedCsrfToken = data.csrfToken;
    return cachedCsrfToken!;
  } catch (error) {
    console.error('Error fetching CSRF token:', error);
    throw error;
  }
}

// Clear cached token on auth errors
function clearCsrfToken() {
  cachedCsrfToken = null;
}

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const headers: Record<string, string> = {
    ...(data ? { "Content-Type": "application/json" } : {}),
  };

  // Add CSRF token for mutating requests (skip in demo mode)
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase()) && import.meta.env.VITE_DEMO_MODE !== '1') {
    try {
      const csrfToken = await getCsrfToken();
      headers['X-CSRF-Token'] = csrfToken;
    } catch (error) {
      console.error('Failed to get CSRF token:', error);
      // Continue without CSRF token - let server handle the error
    }
  }

  const res = await fetch(url, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  // Clear CSRF token cache on 403 errors (token might be stale)
  if (res.status === 403) {
    clearCsrfToken();
  }

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const res = await fetch(queryKey.join("/") as string, {
      credentials: "include",
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});
