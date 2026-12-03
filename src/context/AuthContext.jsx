import { createContext, useContext, useEffect, useState } from "react";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";

import { auth, authReady } from "../firebase";

const AuthContext = createContext(null);

const API_BASE_URL ="https://nextgen-survey-backend.adminnextgenprimewaysolution26.workers.dev";

async function verifyEmployee(firebaseUser) {
  const token = await firebaseUser.getIdToken();

  const response = await fetch(`${API_BASE_URL}/api/protected`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("Invalid response received from server.");
  }

  if (!response.ok || !data.success) {
    const error = new Error(data.message || "Employee verification failed.");

    error.status = response.status;
    throw error;
  }

  return {
    uid: data.user.uid,
    email: data.user.email,
    role: data.user.role,
  };
}

function getLoginErrorMessage(error) {
  switch (error.code) {
    case "auth/invalid-email":
      return "Please enter a valid email address.";

    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Email or password is incorrect. Please try again.";

    case "auth/user-disabled":
      return "Your account has been disabled. Contact administrator.";

    case "auth/too-many-requests":
      return "Too many login attempts. Please try again later.";

    case "auth/network-request-failed":
      return "Network error. Please check your internet connection.";

    default:
      if (error.status === 401) {
        return "Your session is invalid or expired. Please login again.";
      }

      if (error.status === 403) {
        return error.message || "Your employee account is not authorized.";
      }

      if (error.status === 503) {
        return "Authentication service is temporarily unavailable.";
      }

      if (
        error.message?.includes("Failed to fetch") ||
        error.name === "TypeError"
      ) {
        return "Unable to connect to server. Please try again.";
      }

      return error.message || "Something went wrong. Please try again.";
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const initializeAuth = async () => {
      try {
        await authReady;

        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
          if (!active) return;

          if (!firebaseUser) {
            setUser(null);
            setLoading(false);
            return;
          }

          try {
            const authenticatedUser = await verifyEmployee(firebaseUser);

            if (active) {
              setUser(authenticatedUser);
            }
          } catch (error) {
            console.error("Session verification failed:", error.message);

            await signOut(auth);

            if (active) {
              setUser(null);
            }
          } finally {
            if (active) {
              setLoading(false);
            }
          }
        });

        cleanup = unsubscribe;
      } catch (error) {
        console.error("Authentication initialization failed:", error);

        if (active) {
          setUser(null);
          setLoading(false);
        }
      }
    };

    let cleanup = () => {};

    initializeAuth();

    return () => {
      active = false;
      cleanup();
    };
  }, []);

  const login = async ({ email, password }) => {
    if (!email?.trim() || !password) {
      return {
        success: false,
        message: "Please enter email and password.",
      };
    }

    try {
      await authReady;

      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password,
      );

      const authenticatedUser = await verifyEmployee(credential.user);

      setUser(authenticatedUser);

      return {
        success: true,
        user: authenticatedUser,
      };
    } catch (error) {
      // Clear Firebase session if backend verification fails
      if (auth.currentUser) {
        try {
          await signOut(auth);
        } catch (signOutError) {
          console.error("Logout failed:", signOutError);
        }
      }

      return {
        success: false,
        message: getLoginErrorMessage(error),
      };
    }
  };

  const logout = async () => {
    await signOut(auth);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
