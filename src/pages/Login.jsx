import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  LockKeyhole,
  Mail,
  ArrowRight,
  ShieldCheck,
  Eye,
  EyeOff,
} from "lucide-react";
import logo from "../../public/NP-06.png"

import { useAuth } from "../context/AuthContext";
import loginImage from "../assets/nextloginimage.jpeg";

const roles = [
  { value: "ADMIN", label: "Administrator" },
  { value: "SURVEYOR", label: "Surveyor" },
  { value: "OPERATION_HEAD", label: "Operation Head" },
  { value: "CEO", label: "CEO / Director" },
];

export default function Login() {
  const navigate = useNavigate();
  const { user, login, logout, loading } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("SURVEYOR");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F8]">
        <p className="text-[#195480] font-medium">Checking authentication...</p>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSubmitting(true);

    try {
      // Firebase authentication and backend verification
      const result = await login({
        email: email.trim(),
        password,
      });

      // Authentication error handling
      if (!result.success) {
        setError(result.message);
        return;
      }

      // Verify selected role against actual Firestore role
      if (result.user.role !== role) {
        const actualRole = roles.find(
          (item) => item.value === result.user.role,
        );

        const selectedRole = roles.find((item) => item.value === role);

        await logout();

        setError(
          `You selected ${selectedRole?.label}, but your registered account role is ${
            actualRole?.label || result.user.role
          }. Please select the correct role and try again.`,
        );

        return;
      }

      // Successful login
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.message || "Unable to login. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex overflow-hidden">
      {/* Full Page Background Image */}
      <img
        src={loginImage}
        alt="NextGen PrimeWay Background"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />

      {/* Full Page Dark Overlay */}
      <div className="absolute inset-0 bg-[#102F46]/60" />

      {/* Left Branding Panel */}
      <div className="hidden lg:flex lg:w-1/2 text-white relative z-10 overflow-hidden flex-col justify-between p-12">
        {/* Decorative Circles */}
        <div className="absolute w-96 h-96 rounded-full border border-white/15 -top-32 -right-32" />

        <div className="absolute w-80 h-80 rounded-full border border-white/15 bottom-10 -left-32" />

        {/* Company Branding */}
        <div className="relative z-10 flex items-center gap-4">
          <img
            src={logo}
            alt="NextGen Logo"
            className="w-16 h-16 object-contain bg-white rounded-xl p-1"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />

          <div>
            <h1 className="font-bold text-xl">NextGen PrimeWay</h1>

            <p className="text-blue-100 text-sm">Solutions LLP</p>
          </div>
        </div>

        {/* Branding Content */}
        <div className="relative z-10 max-w-lg">
          <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md rounded-full px-4 py-2 text-sm mb-6 border border-white/20">
            <ShieldCheck size={17} />
            Internal Survey Management
          </div>

          <h2 className="text-4xl xl:text-5xl font-bold leading-tight mb-6">
            Smarter Survey
            <br />
            Management.
            <br />
            Better Decisions.
          </h2>

          <p className="text-blue-100 text-lg leading-8">
            A centralized platform for pre-bid toll plaza physical surveys,
            operational assessments and approval management.
          </p>
        </div>

        {/* Copyright */}
        <div className="relative z-10 text-sm text-blue-100">
          © {new Date().getFullYear()} NextGen PrimeWay Solutions LLP. All
          rights reserved.
        </div>
      </div>

      {/* Right Login Panel */}
      <div className="relative z-10 w-full lg:w-1/2 flex items-center justify-center px-5 py-10 bg-transparent">
        <div className="w-full max-w-md">
          {/* Mobile Branding */}
          <div className="lg:hidden text-center mb-8">
            <img
              src="/logo.png"
              alt="Company Logo"
              className="w-16 h-16 object-contain mx-auto mb-3 bg-white rounded-xl p-1"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />

            <h1 className="text-xl font-bold text-white">
              NextGen PrimeWay Solutions LLP
            </h1>
          </div>

          {/* Login Card */}
          {/* Login Card */}
          <div className="w-full max-w-md mx-auto">
            <div className="bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/40 p-7 sm:p-9">
              {/* Logo - Top Center */}
              <div className="flex justify-center mb-6">
                <img
                  src={logo}
                  alt="NextGen PrimeWay Logo"
                  className="h-16 sm:h-20 w-auto object-contain"
                />
              </div>

              {/* Heading */}
              <div className="mb-8 text-center">
                <h2 className="text-2xl font-bold text-[#263238]">
                  Welcome Back
                </h2>

                <p className="text-gray-500 mt-2 text-sm">
                  Sign in to access your survey portal.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Email Address */}
                <div>
                  <label className="block text-sm font-semibold mb-2">
                    Email Address
                  </label>

                  <div className="relative">
                    <Mail
                      size={19}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />

                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setError("");
                      }}
                      placeholder="Enter your email"
                      autoComplete="username"
                      className="w-full pl-11 pr-4 py-3 border border-gray-300 rounded-lg outline-none focus:border-[#195480] focus:ring-2 focus:ring-blue-100 transition"
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <label className="block text-sm font-semibold mb-2">
                    Password
                  </label>

                  <div className="relative">
                    <LockKeyhole
                      size={19}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />

                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setError("");
                      }}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      className="w-full pl-11 pr-12 py-3 border border-gray-300 rounded-lg outline-none focus:border-[#195480] focus:ring-2 focus:ring-blue-100 transition"
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#195480]"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                </div>

                {/* Role Selection */}
                <div>
                  <label className="block text-sm font-semibold mb-2">
                    Login As
                  </label>

                  <select
                    value={role}
                    onChange={(e) => {
                      setRole(e.target.value);
                      setError("");
                    }}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white outline-none focus:border-[#195480] focus:ring-2 focus:ring-blue-100 transition"
                  >
                    {roles.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Error Message */}
                {error && (
                  <div
                    role="alert"
                    className="bg-red-50 border border-red-100 text-red-600 p-3 rounded-lg text-sm"
                  >
                    {error}
                  </div>
                )}

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-[#195480] hover:bg-[#123e60] disabled:opacity-60 disabled:cursor-not-allowed text-white py-3 rounded-lg font-semibold flex items-center justify-center gap-2 transition shadow-sm"
                >
                  {submitting ? (
                    "Signing In..."
                  ) : (
                    <>
                      Sign In
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
          {/* Footer */}
          <p className="text-center text-xs text-white/90 mt-6">
            Confidential – Internal Use Only
          </p>
        </div>
      </div>
    </div>
  );
}
