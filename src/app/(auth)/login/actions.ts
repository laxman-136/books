"use server";

import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { clearVerifiedAuthCaches } from "@/lib/services/auth-context";

export interface AuthActionResult {
  error?: string;
}

export async function signInAction(
  _prev: AuthActionResult,
  formData: FormData
): Promise<AuthActionResult> {
  const { isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    return {
      error:
        "Supabase credentials are not configured yet. Please add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.",
    };
  }

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { error: "Supabase client unavailable." };
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: error.message };
  }

  redirect("/dashboard");
}

export async function signUpOwnerAction(
  _prev: AuthActionResult,
  formData: FormData
): Promise<AuthActionResult> {
  const { isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    return {
      error:
        "Supabase credentials are not configured yet. Configure .env.local and run migrations first.",
    };
  }

  const fullName = String(formData.get("fullName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!fullName || !email || password.length < 8) {
    return { error: "Full name, valid email, and password (8+ characters) are required." };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { error: "Supabase client unavailable." };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
    },
  });

  if (error) {
    return { error: error.message };
  }

  if (data.user) {
    try {
      const admin = createAdminSupabaseClient();
      await admin.rpc("bootstrap_organization", {
        p_user_id: data.user.id,
        p_user_email: email,
        p_full_name: fullName,
        p_org_name: "NAGATERRA",
        p_legal_name: "NAGATERRA GLOBAL TRADE",
      });
    } catch {
      // Organization bootstrap can also be triggered on first authenticated visit
    }
  }

  redirect("/dashboard");
}

export async function signOutAction() {
  clearVerifiedAuthCaches();
  const supabase = await createServerSupabaseClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  redirect("/login");
}
