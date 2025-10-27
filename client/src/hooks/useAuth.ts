import { useQuery } from "@tanstack/react-query";

// Authentication hook with demo mode support
export function useAuth() {
  // Check if we're in demo mode
  const isDemoMode = import.meta.env.VITE_DEMO_MODE === '1';
  
  // Always try to fetch authenticated user from backend
  const { data: user, isLoading } = useQuery({
    queryKey: ["/api/auth/user"],
    queryFn: async () => {
      try {
        const response = await fetch("/api/auth/user", { credentials: "include" });
        if (!response.ok) {
          return null;
        }
        return response.json();
      } catch {
        return null;
      }
    },
    retry: false,
  });
  
  // If we have a real authenticated user, use it
  if (user) {
    return {
      user,
      isLoading,
      isAuthenticated: true,
    };
  }
  
  // If in demo mode and no real user, return mock authenticated state
  if (isDemoMode) {
    return {
      user: {
        id: 'public-user',
        email: 'demo@example.com',
        firstName: 'Demo',
        lastName: 'User'
      },
      isLoading: false,
      isAuthenticated: true,
    };
  }
  
  // Not authenticated and not in demo mode
  return {
    user: null,
    isLoading,
    isAuthenticated: false,
  };
}
