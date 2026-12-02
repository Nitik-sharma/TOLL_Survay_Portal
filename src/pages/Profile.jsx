import { useState } from "react";
import {
  UserCircle,
  Mail,
  ShieldCheck,
  LockKeyhole,
  Send,
  CheckCircle,
  AlertCircle,
  Loader2,
  KeyRound,
} from "lucide-react";

import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../firebase";
import { useAuth } from "../context/AuthContext";

const roleLabels = {
  ADMIN: "Administrator",
  SURVEYOR: "Surveyor",
  OPERATION_HEAD: "Operation Head",
  CEO: "CEO / Director",
};

export default function Profile() {
  const { user } = useAuth();

  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  const currentRole = user?.role?.toUpperCase();

  const handlePasswordReset = async () => {
    if (!user?.email) {
      setError(true);
      setMessage("Registered email address not found.");
      return;
    }

    try {
      setSending(true);
      setMessage("");
      setError(false);

      await sendPasswordResetEmail(auth, user.email);

      setMessage(
        `Password reset link has been sent to ${user.email}. Please check your inbox.`,
      );
    } catch (err) {
      console.error("Password reset error:", err);

      setError(true);

      switch (err.code) {
        case "auth/invalid-email":
          setMessage("The registered email address is invalid.");
          break;

        case "auth/user-not-found":
          setMessage("No account found with this email address.");
          break;

        case "auth/too-many-requests":
          setMessage("Too many requests. Please try again later.");
          break;

        case "auth/network-request-failed":
          setMessage("Network error. Please check your internet connection.");
          break;

        default:
          setMessage("Unable to send reset link. Please try again.");
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-5xl">
        {/* Page Header */}
        <div className="mb-7">
          <h1 className="text-2xl font-bold text-[#195480]">My Profile</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage your account information and security settings.
          </p>
        </div>

        {/* Profile Card */}
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          {/* Profile Header */}
          <div className="bg-[#195480] px-6 py-8 sm:px-8">
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white/15 ring-4 ring-white/20">
                <UserCircle size={48} className="text-white" />
              </div>

              <div className="text-center sm:text-left">
                <h2 className="text-xl font-bold text-white">
                  {auth.currentUser?.displayName || "Employee"}
                </h2>

                <p className="mt-1 text-sm text-blue-100">{user?.email}</p>

                <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                  <ShieldCheck size={14} />
                  {roleLabels[currentRole] || currentRole || "Employee"}
                </span>
              </div>
            </div>
          </div>

          {/* Personal Information */}
          <div className="p-6 sm:p-8">
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-800">
                Personal Information
              </h3>
              <p className="mt-1 text-sm text-gray-500">
                Your registered account details.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="rounded-xl border border-gray-200 p-4">
                <div className="mb-2 flex items-center gap-2 text-gray-500">
                  <Mail size={17} />
                  <span className="text-xs font-semibold uppercase">
                    Email Address
                  </span>
                </div>

                <p className="break-all font-semibold text-gray-800">
                  {user?.email || "Not available"}
                </p>
              </div>

              <div className="rounded-xl border border-gray-200 p-4">
                <div className="mb-2 flex items-center gap-2 text-gray-500">
                  <ShieldCheck size={17} />
                  <span className="text-xs font-semibold uppercase">
                    Account Role
                  </span>
                </div>

                <p className="font-semibold text-gray-800">
                  {roleLabels[currentRole] || currentRole || "Not available"}
                </p>
              </div>
            </div>

            {/* Security Section */}
            <div className="mt-9 border-t border-gray-100 pt-7">
              <div className="mb-5 flex items-center gap-3">
                <div className="rounded-xl bg-blue-50 p-3">
                  <LockKeyhole size={22} className="text-[#195480]" />
                </div>

                <div>
                  <h3 className="text-lg font-bold text-gray-800">
                    Account Security
                  </h3>

                  <p className="text-sm text-gray-500">
                    Keep your account secure by updating your password.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <KeyRound size={18} className="text-[#195480]" />

                      <h4 className="font-semibold text-gray-800">
                        Reset Password
                      </h4>
                    </div>

                    <p className="mt-1 max-w-md text-sm text-gray-500">
                      Receive a secure password reset link on your registered
                      email address.
                    </p>
                  </div>

                  <button
                    onClick={handlePasswordReset}
                    disabled={sending || !user?.email}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#195480] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#123e60] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {sending ? (
                      <>
                        <Loader2 size={17} className="animate-spin" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Send size={17} />
                        Send Reset Link
                      </>
                    )}
                  </button>
                </div>

                {message && (
                  <div
                    className={`mt-5 flex items-start gap-3 rounded-lg border p-4 ${
                      error
                        ? "border-red-200 bg-red-50 text-red-700"
                        : "border-green-200 bg-green-50 text-green-700"
                    }`}
                  >
                    {error ? (
                      <AlertCircle size={19} className="mt-0.5 shrink-0" />
                    ) : (
                      <CheckCircle size={19} className="mt-0.5 shrink-0" />
                    )}

                    <p className="text-sm">{message}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="mt-8 border-t border-gray-100 pt-5">
              <p className="text-xs text-gray-400">
                NextGen PrimeWay Solutions LLP
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
