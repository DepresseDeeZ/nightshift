import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorBanner } from "@/components/SecurityWidgets";

const DEMO_USERS = [
  { label: "MSP Admin", email: "admin@nightshift.example", note: "MFA enabled" },
  { label: "MSP Tech", email: "tech@nightshift.example", note: "MFA enabled" },
  { label: "Mittelbau IT", email: "it-lead@mittelbau.example", note: "Client portal" },
  { label: "Mittelbau MD", email: "md@mittelbau.example", note: "Monthly sign-off" },
  { label: "Suedwind IT", email: "it-lead@suedwind.example", note: "Second client tenant" },
];

export function LoginPage() {
  const { login, verifyMfa } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [email, setEmail] = useState("admin@nightshift.example");
  const [password, setPassword] = useState("NightShift-Demo-2026!");
  const [mfaToken, setMfaToken] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await login(email.trim(), password);
      if (res.mfa_required && res.mfa_token) {
        setMfaToken(res.mfa_token);
      } else {
        navigate("/");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleMfa = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await verifyMfa(mfaToken, totpCode.trim());
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid verification code");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between p-4 sm:p-8">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card font-mono text-xs font-semibold">
            NS
          </div>
          <span className="text-sm font-semibold tracking-tight">NightShift</span>
        </div>
        <Button variant="outline" size="sm" onClick={toggleTheme} className="min-h-10">
          {theme === "dark" ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{theme === "dark" ? "Light" : "Dark"}</span>
        </Button>
      </header>

      <main className="mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-10 py-10 lg:grid-cols-2">
        <section className="flex flex-col gap-4">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Overnight alert triage and containment for managed clients.
          </h1>
          <p className="text-sm text-muted-foreground max-w-md leading-relaxed">
            Inspect correlated OCSF alerts, review evidence-backed AI findings, approve bounded
            containment actions, and export 24h and 72h NIS2 reports.
          </p>
          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
            <div className="rounded-md border border-border bg-card p-3">
              <div className="font-mono text-xs text-muted-foreground">Telemetry</div>
              <div className="mt-1 text-sm font-medium text-foreground">OCSF correlation</div>
            </div>
            <div className="rounded-md border border-border bg-card p-3">
              <div className="font-mono text-xs text-muted-foreground">Containment</div>
              <div className="mt-1 text-sm font-medium text-foreground">Policy-gated actions</div>
            </div>
            <div className="rounded-md border border-border bg-card p-3">
              <div className="font-mono text-xs text-muted-foreground">Compliance</div>
              <div className="mt-1 text-sm font-medium text-foreground">NIS2 DE/EN drafts</div>
            </div>
          </div>
        </section>

        <Card className="w-full max-w-md justify-self-center lg:justify-self-end">
          <CardHeader>
            <CardTitle className="text-lg">
              {mfaToken ? "Two-Factor Verification" : "Sign in to NightShift"}
            </CardTitle>
            <CardDescription>
              {mfaToken
                ? "Enter the 6-digit TOTP code or a recovery code."
                : "Use your MSP or client portal account."}
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-4">
            {error ? <ErrorBanner message={error} /> : null}

            {!mfaToken ? (
              <form onSubmit={handleLogin} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="login-email">Work email</Label>
                  <Input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="login-password">Password</Label>
                  <Input
                    id="login-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                  />
                </div>

                <Button type="submit" variant="default" className="min-h-10" disabled={loading}>
                  {loading ? "Signing in..." : "Sign in"}
                </Button>

                <div className="border-t border-border pt-4">
                  <div className="mb-2 text-xs font-medium text-muted-foreground">
                    Demo accounts
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {DEMO_USERS.map((d) => (
                      <button
                        key={d.email}
                        type="button"
                        onClick={() => {
                          setEmail(d.email);
                          setPassword("NightShift-Demo-2026!");
                        }}
                        className="flex flex-col items-start rounded-md border border-border bg-background px-3 py-2 text-left transition-colors hover:bg-accent"
                      >
                        <span className="text-xs font-medium text-foreground">{d.label}</span>
                        <span className="text-[11px] text-muted-foreground">{d.note}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </form>
            ) : (
              <form onSubmit={handleMfa} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="login-totp">TOTP code</Label>
                  <Input
                    id="login-totp"
                    className="font-mono"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="123456"
                    required
                    autoFocus
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setMfaToken("");
                      setTotpCode("");
                      setError("");
                    }}
                  >
                    Back
                  </Button>
                  <Button type="submit" variant="default" className="flex-1" disabled={loading}>
                    {loading ? "Verifying..." : "Verify"}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </main>

      <footer className="mx-auto w-full max-w-5xl text-xs text-muted-foreground">
        NightShift SOC v1
      </footer>
    </div>
  );
}
