import { useState, useEffect } from "react";

export function useUserRole() {
  const [role, setRole] = useState<string | null>(null);
  const [username, setUsername] = useState<string | null>(null);

  useEffect(() => {
    const storedRole = localStorage.getItem("userRole");
    const storedUsername = localStorage.getItem("username");
    setRole(storedRole);
    setUsername(storedUsername);
  }, []);

  return {
    role,
    username,
    isAdmin: role === 'Admin',
    isDeveloper: role === 'Developer',
    isBusinessUser: role === 'Business User',
    hasRole: (roleName: string) => role === roleName
  };
}
