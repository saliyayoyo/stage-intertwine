import { useEffect, useState } from 'react';
import {
  DEFAULT_NICKNAME,
  IDENTITY_MAX_LENGTH,
  IDENTITY_ROLE_EN,
  IDENTITY_ROLE_NAME,
  normalizeNickname,
} from '../game/identity';
import { Icon } from './Icon';

/**
 * 身份编辑弹窗：主界面右上角的企划人名片与设置页共用。
 * 保存后昵称会显示在主界面，并自动预填到联机大厅 / 房间的昵称字段。
 */
export function IdentityDialog({
  open,
  nickname,
  onClose,
  onSave,
}: {
  open: boolean;
  nickname: string;
  onClose: () => void;
  onSave: (nickname: string) => void;
}) {
  const [draft, setDraft] = useState(nickname);

  useEffect(() => {
    if (open) setDraft(nickname);
  }, [open, nickname]);

  if (!open) return null;

  const preview = normalizeNickname(draft);
  const save = () => {
    onSave(preview);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`编辑${IDENTITY_ROLE_NAME}身份`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal identity-modal">
        <header className="modal__head">
          <div>
            <span className="eyebrow">{IDENTITY_ROLE_EN} IDENTITY · 本地身份</span>
            <h2>编辑{IDENTITY_ROLE_NAME}名片</h2>
          </div>
          <button type="button" className="ghost-btn small" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </header>

        <div className="identity-preview" aria-hidden="true">
          <span className="home-producer__avatar">
            <Icon name="user" size={18} />
          </span>
          <div>
            <small>{IDENTITY_ROLE_EN}</small>
            <strong>{preview}</strong>
          </div>
        </div>

        <label className="identity-field">
          <span>昵称（{IDENTITY_MAX_LENGTH} 字以内）</span>
          <input
            value={draft}
            maxLength={IDENTITY_MAX_LENGTH}
            placeholder={DEFAULT_NICKNAME}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                save();
              }
              if (e.key === 'Escape') onClose();
            }}
          />
        </label>
        <p className="identity-hint">
          保存后会显示在主界面右上角，并自动预填到联机大厅的昵称输入框；下次进入联机大厅无需再填写。
          留空会恢复为默认昵称「{DEFAULT_NICKNAME}」。
        </p>

        <footer className="modal__foot identity-modal__foot">
          <button type="button" className="ghost-btn small" onClick={() => setDraft(DEFAULT_NICKNAME)}>
            恢复默认昵称
          </button>
          <div className="identity-modal__actions">
            <button type="button" className="ghost-btn" onClick={onClose}>
              取消
            </button>
            <button type="button" className="primary-btn" onClick={save}>
              保存身份
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
