import type { Metadata } from "next";
import { AuthScreen } from "@/components/auth-screen";

export const metadata: Metadata = { title: "Sign in" };
export default function SignIn() { return <AuthScreen mode="signin" />; }
