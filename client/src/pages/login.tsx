import { useState } from "react";
import { useLocation } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Database, Shield, Users } from "lucide-react";

const DEMO_CREDENTIALS = [
  {
    role: "Developer",
    username: "developer",
    password: "dev123",
    description: "Technical users who configure schemas, rules, and pipelines",
    icon: Database,
    color: "text-blue-600"
  },
  {
    role: "Admin",
    username: "admin",
    password: "admin123",
    description: "System administrators with full access",
    icon: Shield,
    color: "text-purple-600"
  },
  {
    role: "Business User",
    username: "business",
    password: "biz123",
    description: "Business users who work with data records",
    icon: Users,
    color: "text-green-600"
  }
];

export default function Login() {
  const [, setLocation] = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [selectedRole, setSelectedRole] = useState("");

  const handleLogin = () => {
    setError("");

    const credential = DEMO_CREDENTIALS.find(
      c => c.username === username && c.password === password
    );

    if (credential) {
      localStorage.setItem("userRole", credential.role);
      localStorage.setItem("username", credential.username);
      setLocation("/");
    } else {
      setError("Invalid username or password");
    }
  };

  const handleQuickLogin = (role: string) => {
    const credential = DEMO_CREDENTIALS.find(c => c.role === role);
    if (credential) {
      localStorage.setItem("userRole", credential.role);
      localStorage.setItem("username", credential.username);
      setLocation("/");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800">
      <div className="w-full max-w-5xl px-4">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 dark:text-white mb-2">
            Master Data Management
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            Demo Login - Select a role to continue
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Quick Role Selection */}
          <div>
            <Card>
              <CardHeader>
                <CardTitle>Quick Login</CardTitle>
                <CardDescription>
                  Select a role to instantly login
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {DEMO_CREDENTIALS.map((cred) => {
                  const Icon = cred.icon;
                  return (
                    <Button
                      key={cred.role}
                      variant="outline"
                      className="w-full justify-start h-auto py-4"
                      onClick={() => handleQuickLogin(cred.role)}
                      data-testid={`button-quick-login-${cred.role.toLowerCase().replace(' ', '-')}`}
                    >
                      <div className="flex items-start space-x-3 text-left">
                        <Icon className={`h-5 w-5 mt-0.5 ${cred.color}`} />
                        <div>
                          <div className="font-semibold">{cred.role}</div>
                          <div className="text-xs text-muted-foreground mt-1">
                            {cred.description}
                          </div>
                        </div>
                      </div>
                    </Button>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          {/* Traditional Login Form */}
          <div>
            <Card>
              <CardHeader>
                <CardTitle>Login with Credentials</CardTitle>
                <CardDescription>
                  Enter username and password
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter username"
                    data-testid="input-username"
                  />
                </div>

                <div>
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    data-testid="input-password"
                  />
                </div>

                {error && (
                  <div className="text-sm text-red-600 dark:text-red-400">
                    {error}
                  </div>
                )}

                <Button
                  onClick={handleLogin}
                  className="w-full"
                  data-testid="button-login"
                >
                  Login
                </Button>

                <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
                  <p className="text-xs text-muted-foreground mb-2">Demo Credentials:</p>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    {DEMO_CREDENTIALS.map(cred => (
                      <div key={cred.role}>
                        <span className="font-semibold">{cred.role}:</span> {cred.username} / {cred.password}
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
