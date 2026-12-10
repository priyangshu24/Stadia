import type { Metadata } from "next";
import { AuthScreen } from "@/components/auth-screen";

export const metadata: Metadata = { title: "Create account" };
export default function SignUp() { return <AuthScreen mode="signup" />; }
