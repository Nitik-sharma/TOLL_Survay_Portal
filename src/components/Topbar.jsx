import { Bell, Menu, LogOut, UserCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { NavLink } from "react-router-dom";

const roleLabels = {
  admin: "Administrator",
  surveyor: "Surveyor",
  operation_head: "Operation Head",
  director: "CEO / Director",
};

export default function Topbar({ onMenuClick }) {
  const { user, logout } = useAuth();

  return (
    <header className="h-20 bg-white border-b border-gray-200 flex items-center justify-between px-4 sm:px-7 sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 hover:bg-gray-100 rounded-lg"
        >
          <Menu size={23} />
        </button>

        <div>
          <h1 className="font-bold text-[#263238] text-lg">
            Survey Management Portal
          </h1>
          <p className="text-xs text-gray-500 hidden sm:block">
            Pre-Bid Toll Plaza Physical Survey
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-5">
        <button
          type="button"
          title="Notifications"
          className="p-2 text-gray-500 hover:bg-gray-100 rounded-full"
        >
          <Bell size={20} />
        </button>

        <div className="hidden sm:flex items-center gap-2">
          <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-[#195480]">
            <NavLink to={"/dashboard/profile"}>
              {" "}
              <UserCircle size={23} />
            </NavLink>
          </div>

          <div>
            <p className="text-sm font-semibold text-gray-800">{user?.name}</p>
            <p className="text-xs text-gray-500">{roleLabels[user?.role]}</p>
          </div>
        </div>

        <button
          onClick={logout}
          className="flex items-center gap-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg px-3 py-2"
          title="Logout"
        >
          <LogOut size={18} />
          <span className="hidden sm:block">Logout</span>
        </button>
      </div>
    </header>
  );
}
