import { useMemo, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { getGitHubPagesFiles, GitHubFileSpec } from '../utils/githubFiles';

interface GitHubFilesDrawerProps {
  open: boolean;
  onClose: () => void;
}

function triggerFileDownload(file: GitHubFileSpec): void {
  const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function GitHubFilesDrawer({ open, onClose }: GitHubFilesDrawerProps) {
  const files = useMemo(() => getGitHubPagesFiles(), []);
  const [selectedName, setSelectedName] = useState<GitHubFileSpec['filename']>('index.html');
  const [copiedName, setCopiedName] = useState<string | null>(null);

  if (!open) return null;

  const activeFile = files.find((f) => f.filename === selectedName) ?? files[0];

  const handleCopy = async (file: GitHubFileSpec) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedName(file.filename);
      window.setTimeout(() => setCopiedName(null), 1600);
    } catch {
      setCopiedName(null);
    }
  };

  const handleDownloadAll = () => {
    files.forEach((file, idx) => {
      window.setTimeout(() => triggerFileDownload(file), idx * 180);
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="github-files-title"
    >
      <button
        type="button"
        aria-label="Đóng hộp thoại 3 file GitHub"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/75"
      />

      <div className="hud-surface-strong relative z-10 flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/12 px-5 py-4">
          <div className="min-w-0">
            <h2 id="github-files-title" className="text-base font-semibold text-white">
              3 File Cho Trang GitHub Pages
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Tải 3 file bên dưới lên thư mục gốc repository và bật Settings → Pages để chạy trực tiếp.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/14 bg-white/5 text-zinc-300 transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
          <div className="flex items-center gap-1 rounded-lg bg-white/6 p-1" role="tablist" aria-label="Chọn file mã nguồn">
            {files.map((file) => {
              const isSelected = file.filename === activeFile.filename;
              return (
                <button
                  key={file.filename}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedName(file.filename)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                    isSelected
                      ? 'bg-white text-zinc-950'
                      : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {file.filename}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy(activeFile)}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/14 bg-white/6 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
            >
              {copiedName === activeFile.filename ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Đã sao chép</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Sao chép</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => triggerFileDownload(activeFile)}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/14 bg-white/6 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Tải {activeFile.filename}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadAll}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Tải cả 3 file</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 bg-white/[0.03] px-5 py-2 text-xs text-zinc-400">
          <span>{activeFile.description}</span>
          <span className="font-mono tabular-nums text-zinc-500">
            {activeFile.content.split('\n').length} dòng · {(activeFile.content.length / 1024).toFixed(1)} KB
          </span>
        </div>

        <pre className="code-scroll flex-1 overflow-auto bg-[#050507] p-5 font-mono text-xs leading-relaxed text-zinc-200 select-text">
          <code>{activeFile.content}</code>
        </pre>
      </div>
    </div>
  );
}
