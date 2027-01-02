import { Icon } from './Icon';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { playSfx, unlockAudio } from '../game/audio';
import { getDesktop, type DesktopState } from '../desktop';
import {
  DEFAULT_SETTINGS,
  SETTINGS_CATEGORIES,
  type GameSettings,
  type SettingsCategory,
} from '../game/settings';
import { IDENTITY_ROLE_NAME, type PlayerIdentity } from '../game/identity';
import { IdentityDialog } from './IdentityDialog';

const CATEGORY_ICON = {
  audio: 'volume',
  video: 'display',
  gameplay: 'gamepad',
  other: 'grid',
} as const;

function SettingRow({
  title,
  desc,
  children,
  stacked = false,
}: {
  title: string;
  desc?: string;
  children: ReactNode;
  stacked?: boolean;
}) {
  return (
    <div className={`setting-row ${stacked ? 'setting-row--stacked' : ''}`}>
      <div className="setting-row__text">
        <strong>{title}</strong>
        {desc && <small>{desc}</small>}
      </div>
      <div className="setting-row__control">{children}</div>
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle ${checked ? 'is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle__knob" />
      <span className="toggle__state">{checked ? '开启' : '关闭'}</span>
    </button>
  );
}

function VolumeSlider({
  label,
  value,
  onChange,
  disabled = false,
  onTest,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  onTest?: () => void;
}) {
  return (
    <div className={`volume-slider ${disabled ? 'is-disabled' : ''}`}>
      <div className="volume-slider__head">
        <span>{label}</span>
        <b>{disabled ? 0 : value}%</b>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={disabled ? 0 : value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--val': `${disabled ? 0 : value}%` } as CSSProperties}
      />
      {onTest && (
        <button type="button" className="ghost-btn small volume-slider__test" onClick={onTest} disabled={disabled}>
          试听
        </button>
      )}
    </div>
  );
}

export function SettingsScreen({
  settings,
  desktop,
  identity,
  onSaveIdentity,
  onChange,
  onBack,
  onOpenRules,
  onResetDecks,
}: {
  settings: GameSettings;
  desktop?: DesktopState | null;
  identity: PlayerIdentity;
  onSaveIdentity: (nickname: string) => void;
  onChange: (next: GameSettings) => void;
  onBack: () => void;
  onOpenRules: () => void;
  onResetDecks: () => void;
}) {
  const [category, setCategory] = useState<SettingsCategory>('audio');
  const [identityOpen, setIdentityOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmResetDecks, setConfirmResetDecks] = useState(false);
  const [deskBusy, setDeskBusy] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const noticeTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  useEffect(() => {
    const sync = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2400);
  };

  const patch = (partial: Partial<GameSettings>) => {
    onChange({ ...settings, ...partial });
  };

  const testSfx = () => {
    unlockAudio();
    playSfx('confirm');
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      } else {
        flash('当前环境不支持全屏');
      }
    } catch {
      flash('浏览器拒绝了全屏请求');
    }
  };

  const resetSettings = () => {
    onChange({ ...DEFAULT_SETTINGS });
    flash('已恢复全部默认设置');
  };

  const resetDecks = () => {
    if (!confirmResetDecks) {
      setConfirmResetDecks(true);
      return;
    }
    onResetDecks();
    setConfirmResetDecks(false);
    flash('卡组数据已重置为 4 套初始牌组');
  };

  const bridge = getDesktop();

  const toggleDesktopOnline = async (value: boolean) => {
    if (!bridge || deskBusy) return;
    setDeskBusy(true);
    try {
      await bridge.setOnline(value);
      flash(value ? '联机服务已开启' : '联机服务已关闭');
    } finally {
      setDeskBusy(false);
    }
  };

  const copyText = (text: string) => {
    void bridge?.copy(text);
    flash('邀请地址已复制');
  };

  const setTunnelProvider = async (provider: 'cloudflare' | 'tailscale') => {
    if (!bridge) return;
    await bridge.setTunnelProvider(provider);
  };

  return (
    <div className="subscreen settings-screen">
      <header className="sub-top">
        <div className="sub-top__left">
          <button type="button" className="ghost-btn small icon-gap" onClick={onBack}>
            <Icon name="arrow-left" size={13} /> 返回
          </button>
          <div className="builder-title">
            <strong>设置</strong>
            <small>SETTINGS</small>
          </div>
        </div>
        <div className="sub-top__right">
          <button type="button" className="ghost-btn small" onClick={resetSettings}>
            恢复默认设置
          </button>
          <button type="button" className="primary-btn" onClick={onBack}>
            完成
          </button>
        </div>
      </header>

      <main className="settings-main">
        <aside className="settings-nav panel">
          <span className="settings-nav__title">设置分类</span>
          {SETTINGS_CATEGORIES.map((cat) => (
            <button
              type="button"
              key={cat.id}
              className={`settings-tab ${category === cat.id ? 'is-active' : ''}`}
              onClick={() => {
                setCategory(cat.id);
                setConfirmResetDecks(false);
              }}
              aria-pressed={category === cat.id}
            >
              <span className="settings-tab__icon"><Icon name={CATEGORY_ICON[cat.id]} size={14} /></span>
              <span className="settings-tab__text">
                <b>{cat.label}</b>
                <small>{cat.en}</small>
              </span>
            </button>
          ))}
          <div className="settings-nav__foot">
            <button type="button" className="ghost-btn small icon-gap" onClick={onOpenRules}>
              <Icon name="book" size={12} /> 查看规则速览
            </button>
            <small>设置自动保存在本机浏览器。</small>
          </div>
        </aside>

        <section className="settings-panel panel">
          {notice && (
            <div className="builder-notice settings-notice" role="status">
              {notice}
            </div>
          )}

          {category === 'audio' && (
            <div className="settings-section">
              <header className="settings-section__head">
                <span className="eyebrow">AUDIO</span>
                <h2>声音设置</h2>
                <p>调整主音量、背景音乐与音效音量。当前音源为原型阶段合成的提示音与琶音 BGM，正式音源将在后续版本替换。</p>
              </header>

              <SettingRow title="全部静音" desc="一键关闭所有声音，设置会被保留">
                <Toggle checked={settings.muted} onChange={(v) => patch({ muted: v })} label="全部静音" />
              </SettingRow>

              <div className={`settings-volume-group ${settings.muted ? 'is-muted' : ''}`}>
                <VolumeSlider
                  label="主音量"
                  value={settings.masterVolume}
                  disabled={settings.muted}
                  onChange={(v) => patch({ masterVolume: v })}
                />
                <VolumeSlider
                  label="背景音乐 BGM"
                  value={settings.bgmVolume}
                  disabled={settings.muted}
                  onChange={(v) => patch({ bgmVolume: v })}
                />
                <VolumeSlider
                  label="音效 SE"
                  value={settings.sfxVolume}
                  disabled={settings.muted}
                  onChange={(v) => patch({ sfxVolume: v })}
                  onTest={testSfx}
                />
              </div>

              <div className="settings-tip">
                <b>♪ 试听提示</b>
                <span>
                  点击「试听」可测试音效；首次点击页面任意位置后，BGM 才会开始播放（浏览器自动播放限制）。
                </span>
              </div>
            </div>
          )}

          {category === 'video' && (
            <div className="settings-section">
              <header className="settings-section__head">
                <span className="eyebrow">VIDEO</span>
                <h2>画面设置</h2>
                <p>调整舞台动效、灯光装饰与渲染质量；低性能设备可关闭高画质以提升流畅度。</p>
              </header>

              <SettingRow title="暗场舞台" desc="深色舞台 + 霓虹描边主题；卡面保持原色，夜间游玩更护眼">
                <Toggle
                  checked={settings.darkStage}
                  onChange={(v) => patch({ darkStage: v })}
                  label="暗场舞台"
                />
              </SettingRow>

              <SettingRow title="减少动效" desc="关闭舞台旋转、漂浮与按钮过渡动画（适合容易晕动或希望更简洁的界面）">
                <Toggle
                  checked={settings.reducedMotion}
                  onChange={(v) => patch({ reducedMotion: v })}
                  label="减少动效"
                />
              </SettingRow>

              <SettingRow title="舞台灯光与星屑" desc="主界面、大厅的射灯、星屑与音符装饰">
                <Toggle
                  checked={settings.stageLights}
                  onChange={(v) => patch({ stageLights: v })}
                  label="舞台灯光与星屑"
                />
              </SettingRow>

              <SettingRow title="高画质" desc="毛玻璃、发光阴影与卡面流光效果；关闭后切换为性能优先样式">
                <Toggle
                  checked={settings.highQuality}
                  onChange={(v) => patch({ highQuality: v })}
                  label="高画质"
                />
              </SettingRow>

              <SettingRow title="全屏显示" desc={isFullscreen ? '当前正在全屏模式' : '进入浏览器全屏，隐藏地址栏与系统边框'}>
                <button type="button" className="ghost-btn small" onClick={toggleFullscreen}>
                  {isFullscreen ? '退出全屏' : '进入全屏'}
                </button>
              </SettingRow>

              <div className="settings-tip">
                <b>✦ 当前状态</b>
                <span>
                  动效：{settings.reducedMotion ? '减少' : '标准'} · 灯光：{settings.stageLights ? '开启' : '关闭'} ·
                  画质：{settings.highQuality ? '高画质' : '性能优先'} · 主题：{settings.darkStage ? '暗场舞台' : '明亮舞台'}
                </span>
              </div>
            </div>
          )}

          {category === 'gameplay' && (
            <div className="settings-section">
              <header className="settings-section__head">
                <span className="eyebrow">GAMEPLAY</span>
                <h2>游玩设置</h2>
                <p>调整对局中的操作手感；所有选项都可以随时修改。</p>
              </header>

              <SettingRow title="手牌悬停放大" desc="对局中将鼠标悬停在手牌上时放大卡面；关闭后只改变亮度并显示右侧详情">
                <Toggle
                  checked={settings.handHoverZoom}
                  onChange={(v) => patch({ handHoverZoom: v })}
                  label="手牌悬停放大"
                />
              </SettingRow>

              <SettingRow title="结束回合前确认" desc="点击「结束回合」时先弹出确认框，避免误操作">
                <Toggle
                  checked={settings.confirmEndTurn}
                  onChange={(v) => patch({ confirmEndTurn: v })}
                  label="结束回合前确认"
                />
              </SettingRow>

              <div className="settings-tip">
                <b>ⓘ 卡牌详情查看</b>
                <span>
                  构筑页、图鉴、大厅与对局中：点击卡牌角落的「i」按钮、或对卡牌点击鼠标右键 / 长按，即可打开完整卡牌详情。
                  对局中也可以先悬停查看右侧详情面板，再点「查看完整详情」。
                </span>
              </div>
            </div>
          )}

          {category === 'other' && (
            <div className="settings-section">
              <header className="settings-section__head">
                <span className="eyebrow">OTHER</span>
                <h2>其他与数据</h2>
                <p>管理本地存档与查看版本信息。原型阶段的所有数据都保存在当前浏览器的 localStorage 中。</p>
              </header>

              <SettingRow
                title={`${IDENTITY_ROLE_NAME}身份`}
                desc="主界面右上角的本地昵称；会自动预填到联机大厅昵称并保存在本机"
              >
                <div className="identity-setting">
                  <strong>{identity.nickname}</strong>
                  <button type="button" className="ghost-btn small" onClick={() => setIdentityOpen(true)}>
                    编辑身份
                  </button>
                </div>
              </SettingRow>

              <SettingRow title="恢复默认设置" desc="把声音、画面与游玩选项恢复为初始值">
                <button type="button" className="ghost-btn small" onClick={resetSettings}>
                  恢复默认
                </button>
              </SettingRow>

              <SettingRow
                title="重置卡组数据"
                desc="删除自建卡组与大厅出战选择，恢复为 4 位英雄各一套初始牌组（不可撤销）"
              >
                <button
                  type="button"
                  className={`ghost-btn small settings-danger ${confirmResetDecks ? 'is-armed' : ''}`}
                  onClick={resetDecks}
                >
                  {confirmResetDecks ? '再次点击确认重置' : '重置卡组数据'}
                </button>
              </SettingRow>

              {desktop && (
                <div className="settings-desktop">
                  <header className="settings-section__head">
                    <span className="eyebrow">DESKTOP</span>
                    <h2>桌面版 · 联机服务</h2>
                    <p>应用内置中继，不需要另开终端。关闭后隐藏联机入口，好友也无法连入；单机、巡演与热座不受影响。</p>
                  </header>

                  <SettingRow title="本机联机服务" desc="开启：可建房、可被好友连接；关闭：只保留单机与热座">
                    <Toggle
                      checked={desktop.online}
                      label="本机联机服务"
                      onChange={(value) => void toggleDesktopOnline(value)}
                    />
                  </SettingRow>

                  {desktop.online && (
                    <>
                      <SettingRow title="局域网邀请" desc="同一 Wi-Fi 下，好友直接在浏览器打开">
                        <div className="desktop-copy">
                          <code>{desktop.lanUrl ?? '未检测到局域网 IP'}</code>
                          <button
                            type="button"
                            className="ghost-btn small"
                            disabled={!desktop.lanUrl}
                            onClick={() => desktop.lanUrl && copyText(desktop.lanUrl)}
                          >
                            复制
                          </button>
                        </div>
                      </SettingRow>

                      <SettingRow
                        title="公网通道"
                        desc="Cloudflare 快速隧道免账号；Tailscale Funnel 地址固定，好友无需安装"
                      >
                        <div className="tunnel-provider" role="tablist" aria-label="公网通道">
                          <button
                            type="button"
                            role="tab"
                            aria-selected={desktop.tunnelProvider !== 'tailscale'}
                            className={desktop.tunnelProvider !== 'tailscale' ? 'is-active' : ''}
                            onClick={() => void setTunnelProvider('cloudflare')}
                          >
                            Cloudflare
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={desktop.tunnelProvider === 'tailscale'}
                            className={desktop.tunnelProvider === 'tailscale' ? 'is-active' : ''}
                            onClick={() => void setTunnelProvider('tailscale')}
                          >
                            Tailscale
                          </button>
                        </div>
                      </SettingRow>

                      <SettingRow
                        title={
                          desktop.tunnelProvider === 'tailscale'
                            ? 'Tailscale Funnel'
                            : '公网邀请'
                        }
                        desc={
                          desktop.tunnelProvider === 'tailscale'
                            ? desktop.tailscaleInstalled
                              ? `${
                                  desktop.tailscaleDns
                                    ? `已登录 · ${desktop.tailscaleDns}`
                                    : '已检测到 Tailscale'
                                } · 地址固定，好友免安装`
                              : desktop.hasTailscaleInstaller
                                ? '未检测到 Tailscale；已内置安装包，点击安装即可'
                                : '未检测到 Tailscale；请先安装并登录客户端'
                            : desktop.hasCloudflared
                              ? '通过 cloudflared 生成临时公网地址，适合跨地区网友'
                              : '未检测到 cloudflared；安装后可在应用内一键生成'
                        }
                      >
                        {desktop.tunnelProvider === 'tailscale' && !desktop.tailscaleInstalled ? (
                          <div className="desktop-copy">
                            {desktop.hasTailscaleInstaller && (
                              <button
                                type="button"
                                className="primary-btn small"
                                onClick={() => void bridge?.installTailscale()}
                              >
                                安装 Tailscale
                              </button>
                            )}
                            <button
                              type="button"
                              className="ghost-btn small"
                              onClick={() => void bridge?.refreshTailscale()}
                            >
                              重新检测
                            </button>
                          </div>
                        ) : desktop.tunnelUrl ? (
                          <div className="desktop-copy">
                            <code>{desktop.tunnelUrl}</code>
                            <button
                              type="button"
                              className="ghost-btn small"
                              onClick={() => copyText(desktop.tunnelUrl!)}
                            >
                              复制
                            </button>
                            <button
                              type="button"
                              className="ghost-btn small"
                              onClick={() => void bridge?.stopTunnel()}
                            >
                              关闭
                            </button>
                          </div>
                        ) : desktop.tailscaleActionUrl ? (
                          <div className="desktop-copy">
                            <button
                              type="button"
                              className="primary-btn small"
                              onClick={() => void bridge?.openTunnelSetup()}
                            >
                              打开启用页
                            </button>
                            <button
                              type="button"
                              className="ghost-btn small"
                              disabled={desktop.tunnelBusy}
                              onClick={() => void bridge?.startTunnel()}
                            >
                              {desktop.tunnelBusy ? '正在重试…' : '重新开启'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="primary-btn small"
                            disabled={
                              desktop.tunnelBusy ||
                              (desktop.tunnelProvider === 'tailscale'
                                ? !desktop.tailscaleInstalled
                                : !desktop.hasCloudflared)
                            }
                            onClick={() => void bridge?.startTunnel()}
                          >
                            {desktop.tunnelBusy
                              ? '正在开启…'
                              : desktop.tunnelProvider === 'tailscale'
                                ? '开启 Funnel'
                                : '生成公网地址'}
                          </button>
                        )}
                      </SettingRow>

                      <p className="settings-desktop-hint">
                        {desktop.tunnelProvider === 'tailscale' ? (
                          <>
                            需要安装并登录 Tailscale（已内置安装包，安装需管理员权限并联网下载组件）。
                            首次开启若提示未启用，应用会自动打开 Tailscale 启用页：开启 Funnel 与 HTTPS 证书后，回来点「重新开启」即可。
                            好友直接打开 <code>https://…ts.net</code>，无需安装。
                            <button
                              type="button"
                              className="desktop-link"
                              onClick={() => void bridge?.open('https://tailscale.com/download')}
                            >
                              官网
                            </button>
                          </>
                        ) : (
                          <>
                            好友打开邀请地址后，在联机大厅「服务器」填
                            <code>wss://…/ws</code>（公网）或 <code>ws://…/ws</code>（局域网），
                            再输入房间码加入。
                          </>
                        )}
                      </p>
                    </>
                  )}

                  {desktop.error && <p className="settings-desktop-error">{desktop.error}</p>}
                </div>
              )}

              <div className="settings-about">
                <div className="settings-about__logo">✦</div>
                <div>
                  <strong>舞台交织 · Stage Intertwine</strong>
                  <span>V1.19.0 · 共演 + 巡演 + 合演 + 放映馆 + 联机</span>
                  <ul>
                    <li>175 张卡牌（中立 63 / 颜色通用 71 / 角色专属 41）· 5 位偶像英雄</li>
                    <li>规则：无费用 · 攻击 / 守备表示 · 每回合 1 次常规登场 · 气场 8000</li>
                    <li>存档：卡组 `stage-intertwine:decks:v1` · 大厅选择 `stage-intertwine:lobby:v1` · 设置 `stage-intertwine:settings:v1`</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </section>
      </main>

      <IdentityDialog
        open={identityOpen}
        nickname={identity.nickname}
        onClose={() => setIdentityOpen(false)}
        onSave={(nickname) => {
          onSaveIdentity(nickname);
          setIdentityOpen(false);
        }}
      />
    </div>
  );
}
