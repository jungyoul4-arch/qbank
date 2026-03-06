import { useAuthStore } from "../../stores/authStore";

type Props = {
  onMenuClick: () => void;
};

export default function Header({ onMenuClick }: Props) {
  const teacher = useAuthStore((s) => s.teacher);
  const logout = useAuthStore((s) => s.logout);

  return (
    <header className="flex items-center justify-between h-16 px-4 lg:px-6 bg-white border-b border-gray-200">
      {/* Mobile menu button */}
      <button
        onClick={onMenuClick}
        className="p-2 -ml-2 rounded-lg text-gray-600 hover:bg-gray-100 lg:hidden"
        aria-label="메뉴 열기"
      >
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      <div className="lg:hidden" />

      {/* Spacer for desktop */}
      <div className="hidden lg:block" />

      {/* User info */}
      <div className="flex items-center gap-4">
        <div className="text-right">
          <p className="text-sm font-medium text-gray-900">{teacher?.name}</p>
          <p className="text-xs text-gray-500">
            {teacher?.subject} · {teacher?.role === "admin" ? "관리자" : "선생님"}
          </p>
        </div>
        <button
          onClick={logout}
          className="px-3 py-1.5 text-sm text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
        >
          로그아웃
        </button>
      </div>
    </header>
  );
}
