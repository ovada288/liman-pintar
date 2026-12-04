"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { logoutAction } from "@/app/actions/auth";
import type { Profile, UserRole } from "@/types/database";

export interface CurrentUserContextValue {
  user: { id: string; email?: string } | null;
  profile: Profile | null;
  role: UserRole;
  kkId: string | null;
  pendingLettersCount: number;
  isLoading: boolean;
  refreshUser: () => Promise<void>;
  signOut: () => Promise<void>;
}

const defaultContextValue: CurrentUserContextValue = {
  user: null,
  profile: null,
  role: "warga",
  kkId: null,
  pendingLettersCount: 0,
  isLoading: true,
  refreshUser: async () => {},
  signOut: async () => {},
};

export const CurrentUserContext =
  createContext<CurrentUserContextValue>(defaultContextValue);

export function CurrentUserProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [pendingLettersCount, setPendingLettersCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);

  const isFetchingRef = useRef(false);

  const fetchUserData = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    try {
      const supabase = createClient();
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();

      if (!authUser) {
        setUser(null);
        setProfile(null);
        setPendingLettersCount(0);
        setIsLoading(false);
        return;
      }

      setUser({ id: authUser.id, email: authUser.email });

      // Fetch user profile from database with specific required fields
      const { data: profileData } = await supabase
        .from("profiles")
        .select(
          "id, nik, nomor_kk, nama_lengkap, role, rt, rw, alamat_blok, no_wa, status_verifikasi, is_active, created_at, updated_at"
        )
        .eq("id", authUser.id)
        .maybeSingle();

      let activeRole: UserRole = "warga";

      if (profileData) {
        activeRole = (profileData.role as UserRole) || "warga";
        setProfile(profileData as Profile);
      } else {
        // Fallback default profile strictly as unverified warga (Zero-Trust)
        const fallbackProfile: Profile = {
          id: authUser.id,
          nama_lengkap:
            authUser.user_metadata?.nama_lengkap ||
            authUser.user_metadata?.full_name ||
            authUser.email?.split("@")[0] ||
            "Pengguna",
          role: "warga",
          rt: "006",
          rw: "003",
          alamat_blok: "RT 006 / RW 003, Desa Munjul",
          no_wa: null,
          status_verifikasi: "menunggu_verifikasi",
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        setProfile(fallbackProfile);
      }

      // If pengurus, fetch real count of pending letters
      if (activeRole !== "warga") {
        const { count } = await supabase
          .from("surat_pengantar")
          .select("*", { count: "exact", head: true })
          .eq("status", "menunggu_rt");

        setPendingLettersCount(count || 0);
      } else {
        setPendingLettersCount(0);
      }
    } catch (err) {
      console.warn("Info profile user gagal dimuat:", err);
    } finally {
      setIsLoading(false);
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    fetchUserData();

    // Listen to Supabase auth state transitions
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        setUser(null);
        setProfile(null);
        setPendingLettersCount(0);
        setIsLoading(false);
      } else if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        if (session?.user?.id !== user?.id) {
          fetchUserData();
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchUserData, user?.id]);

  const signOut = useCallback(async () => {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      await logoutAction();
    } catch (err) {
      console.error("Gagal keluar akun:", err);
      router.push("/login");
    }
  }, [router]);

  const role: UserRole = profile?.role || "warga";
  const kkId: string | null = profile?.nomor_kk || null;

  const contextValue = useMemo<CurrentUserContextValue>(
    () => ({
      user,
      profile,
      role,
      kkId,
      pendingLettersCount,
      isLoading,
      refreshUser: fetchUserData,
      signOut,
    }),
    [user, profile, role, kkId, pendingLettersCount, isLoading, fetchUserData, signOut]
  );

  return (
    <CurrentUserContext.Provider value={contextValue}>
      {children}
    </CurrentUserContext.Provider>
  );
}

export function useCurrentUserContext(): CurrentUserContextValue {
  return useContext(CurrentUserContext);
}
