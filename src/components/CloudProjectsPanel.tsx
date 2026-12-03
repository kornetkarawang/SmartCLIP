import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FolderOpen,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import type { CloudProjectRecord, WorkspaceUser } from '../types/studio';
import { extractTimestampMs } from '../utils/cloudProjects';

interface CloudProjectsPanelProps {
  user: WorkspaceUser | null;
  authLoading: boolean;
  authError: string | null;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (email: string, displayName: string, password: string) => Promise<void>;
  onSignOut: () => void;
  projects: CloudProjectRecord[];
  activeProjectId: string | null;
  activeProjectTitle: string;
  onChangeActiveTitle: (title: string) => void;
  onSaveNewProject: (title: string) => Promise<void>;
  onUpdateActiveProject: (title: string) => Promise<void>;
  onLoadProject: (project: CloudProjectRecord) => void;
  onDeleteProject: (projectId: string) => Promise<void>;
  onExportProjectJson: (project: CloudProjectRecord) => void;
  onImportProjectJson: (file: File) => Promise<void>;
  saving: boolean;
  projectNotice: { ok: boolean; message: string } | null;
}

function formatSavedDate(ts: unknown): string {
  const ms = extractTimestampMs(ts);
  if (!ms) return 'Baru saja';
  return new Date(ms).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const CloudProjectsPanel: React.FC<CloudProjectsPanelProps> = ({
  user,
  authLoading,
  authError,
  onLogin,
  onRegister,
  onSignOut,
  projects,
  activeProjectId,
  activeProjectTitle,
  onChangeActiveTitle,
  onSaveNewProject,
  onUpdateActiveProject,
  onLoadProject,
  onDeleteProject,
  onExportProjectJson,
  onImportProjectJson,
  saving,
  projectNotice,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const importJsonRef = useRef<HTMLInputElement | null>(null);

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authTab === 'login') {
      await onLogin(email, password);
    } else {
      await onRegister(email, displayName, password);
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={importJsonRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onImportProjectJson(file);
          e.target.value = '';
        }}
      />

      {!user ? (
        <div className="space-y-3.5">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <Database className="w-4 h-4 text-[#2f6f75] dark:text-[#5fb3ba]" />
              <span>Workspace Privat per Pengguna</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Masuk atau buat akun untuk menyimpan proyek Smart Crop, subtitle, dan preset ekspor secara terpisah per akun tanpa perlu konfigurasi billing.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setAuthTab('login')}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                authTab === 'login'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              Masuk
            </button>
            <button
              type="button"
              onClick={() => setAuthTab('register')}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                authTab === 'register'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Daftar Akun
            </button>
          </div>

          <form onSubmit={handleSubmitAuth} className="space-y-2.5">
            <div>
              <label
                htmlFor="workspace-auth-email"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Email
              </label>
              <input
                id="workspace-auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="kreator@email.com"
                autoComplete="email"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
              />
            </div>

            {authTab === 'register' && (
              <div>
                <label
                  htmlFor="workspace-auth-name"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Nama Tampilan
                </label>
                <input
                  id="workspace-auth-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Nama Anda"
                  maxLength={80}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="workspace-auth-password"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Kata Sandi
              </label>
              <input
                id="workspace-auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-semibold text-white bg-[#2f6f75] hover:bg-[#265c61] dark:bg-[#3d838a] dark:hover:bg-[#337076] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {authLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : authTab === 'login' ? (
                <LogIn className="w-4 h-4" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              {authTab === 'login' ? 'Masuk ke Workspace' : 'Buat Akun & Masuk'}
            </button>
          </form>

          {authError && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg text-xs bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
            <button
              type="button"
              onClick={() => importJsonRef.current?.click()}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Impor File Proyek (.json)
            </button>

            {projectNotice && (
              <div
                className={`flex items-start gap-2 p-2.5 rounded-lg text-xs ${
                  projectNotice.ok
                    ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                }`}
              >
                {projectNotice.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{projectNotice.message}</span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Signed-in User Bar */}
          <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#2f6f75]/15 text-[#265c61] dark:bg-[#45939a]/20 dark:text-[#86cfd6] flex items-center justify-center text-xs font-semibold shrink-0">
                {(user.displayName || user.email || 'SC').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user.displayName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              title="Keluar dari akun"
              aria-label="Keluar dari akun"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>

          {/* Save / Update Controls */}
          <div className="space-y-2 pt-1 border-t border-slate-200/80 dark:border-slate-800">
            <label
              htmlFor="workspace-project-title"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Nama Proyek
            </label>
            <input
              id="workspace-project-title"
              type="text"
              value={activeProjectTitle}
              onChange={(e) => onChangeActiveTitle(e.target.value)}
              placeholder="Misal: Podcast Ep 12 - TikTok"
              maxLength={120}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2f6f75]/40"
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => onSaveNewProject(activeProjectTitle)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold text-white bg-[#2f6f75] hover:bg-[#265c61] dark:bg-[#3d838a] dark:hover:bg-[#337076] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                Simpan Baru
              </button>

              {projects.some((p) => p.id === activeProjectId) && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onUpdateActiveProject(activeProjectTitle)}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Perbarui
                </button>
              )}
            </div>

            {projectNotice && (
              <div
                className={`flex items-start gap-2 p-2.5 rounded-lg text-xs ${
                  projectNotice.ok
                    ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                }`}
              >
                {projectNotice.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{projectNotice.message}</span>
              </div>
            )}
          </div>

          {/* Saved Projects List */}
          <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Proyek Tersimpan ({projects.length})
              </span>
              <button
                type="button"
                onClick={() => importJsonRef.current?.click()}
                className="flex items-center gap-1 text-[11px] font-medium text-[#2f6f75] dark:text-[#7bc4cb] hover:underline whitespace-nowrap"
              >
                <Upload className="w-3 h-3" />
                Impor .JSON
              </button>
            </div>

            {projects.length === 0 ? (
              <div className="py-5 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                Belum ada proyek tersimpan di akun ini.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {projects.map((proj) => {
                  const isActive = proj.id === activeProjectId;
                  const isConfirming = confirmDeleteId === proj.id;
                  return (
                    <div
                      key={proj.id}
                      className={`p-2.5 rounded-xl border transition-colors ${
                        isActive
                          ? 'border-[#2f6f75] bg-[#2f6f75]/8 dark:border-[#45939a] dark:bg-[#45939a]/12'
                          : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {proj.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {proj.mediaName} · {proj.aspectRatio}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                          {proj.keyframes.length} keyframe · {proj.subtitles.length} kata · {formatSavedDate(proj.updatedAt)}
                        </p>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 mt-2">
                        <button
                          type="button"
                          onClick={() => onLoadProject(proj)}
                          aria-label={`Muat proyek ${proj.title}`}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#2f6f75] dark:hover:border-[#45939a] transition-colors whitespace-nowrap"
                        >
                          <FolderOpen className="w-3 h-3" />
                          Muat
                        </button>

                        <button
                          type="button"
                          onClick={() => onExportProjectJson(proj)}
                          title="Ekspor file cadangan .json"
                          aria-label={`Ekspor proyek ${proj.title}`}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>

                        {isConfirming ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteProject(proj.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-1 rounded-md text-[11px] font-medium bg-rose-600 text-white hover:bg-rose-700 whitespace-nowrap"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-md text-[11px] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 whitespace-nowrap"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(proj.id)}
                            aria-label={`Hapus proyek ${proj.title}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
