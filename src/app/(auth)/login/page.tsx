"use client";

import * as React from "react";
import { useActionState } from "react";
import { ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { signInAction, signUpOwnerAction, type AuthActionResult } from "./actions";

const initialState: AuthActionResult = {};

export default function LoginPage() {
  const [signInState, signInFormAction, signInPending] = useActionState(signInAction, initialState);
  const [signUpState, signUpFormAction, signUpPending] = useActionState(
    signUpOwnerAction,
    initialState
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--brand-deep)] text-[var(--brand-gold)] font-bold text-lg shadow-sm ring-1 ring-[var(--brand-gold)]/40">
            NT
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            NAGATERRA BOOKS
          </h1>
          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[var(--text-secondary)]">
            Global Trade & Double-Entry Accounting ERP
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Administrator Access</CardTitle>
            <CardDescription>
              Sign in with your Supabase Auth credentials or initialize your NAGATERRA owner workspace.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="signin">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin">Sign In</TabsTrigger>
                <TabsTrigger value="signup">Initial Setup</TabsTrigger>
              </TabsList>

              <TabsContent value="signin">
                <form action={signInFormAction} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="signin-email">Email</Label>
                    <Input
                      id="signin-email"
                      name="email"
                      type="email"
                      required
                      placeholder="owner@nagaterraglobaltrade.com"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signin-password">Password</Label>
                    <Input
                      id="signin-password"
                      name="password"
                      type="password"
                      required
                      placeholder="••••••••"
                    />
                  </div>
                  {signInState.error ? (
                    <p className="rounded-md bg-red-500/10 px-3 py-2 text-xs text-[var(--status-danger)]">
                      {signInState.error}
                    </p>
                  ) : null}
                  <Button type="submit" className="w-full" disabled={signInPending}>
                    {signInPending ? "Authenticating..." : "Sign In to NAGATERRA BOOKS"}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup">
                <form action={signUpFormAction} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-name">Full Name</Label>
                    <Input
                      id="signup-name"
                      name="fullName"
                      required
                      placeholder="Managing Director"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-email">Email</Label>
                    <Input
                      id="signup-email"
                      name="email"
                      type="email"
                      required
                      placeholder="owner@nagaterraglobaltrade.com"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signup-password">Password (min 8 chars)</Label>
                    <Input
                      id="signup-password"
                      name="password"
                      type="password"
                      minLength={8}
                      required
                    />
                  </div>
                  {signUpState.error ? (
                    <p className="rounded-md bg-red-500/10 px-3 py-2 text-xs text-[var(--status-danger)]">
                      {signUpState.error}
                    </p>
                  ) : null}
                  <Button type="submit" variant="gold" className="w-full" disabled={signUpPending}>
                    {signUpPending ? "Provisioning..." : "Create Owner Account & Bootstrap ERP"}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <div className="flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand-forest)] dark:text-[var(--brand-gold)]" />
          <span>Protected by Supabase Auth, RLS & Server-Side Validation</span>
        </div>
      </div>
    </div>
  );
}
