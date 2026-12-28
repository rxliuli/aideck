import type { Lang } from './types.js';

export interface CopyDict {
  brandSub: string;
  eyebrow: string;
  heroTitleLead: string;
  heroTitleAccent: string;
  heroSub: string;
  cliCmd: string;
  copyCmd: string;
  copiedCmd: string;
  supportedLabel: string;
  privacyNote: string;
  githubLabel: string;
  githubOpenSourceLink: string;
  sampleShareBtn: string;
  scanningTitle: string;
  scanningSub: string;
  liveScanBadge: string;
  packScanningTag: string;
  skipWaiting: string;
  replayScan: string;
  tapToFlip: string;
  flipBtn: string;
  downloadPng: string;
  shareX: string;
  rosterBtn: string;
  rosterDialogTitle: string;
  rosterLockedLabel: string;
  statDays: string;
  statSessionsSuffix: string;
  statNight: string;
  statNightSub: string;
  statBattle: string;
  statBattleSub: string;
  statTools: string;
  statToolsSub: string;
  secondaryModels: string;
  agentsLabel: string;
  monthRibbonLabel: string;
  backTitleSuffix: string;
  backQuote: string;
  backDays: string;
  backBattle: string;
  backTools: string;
  backAgents: string;
  backFoot: string;
  visitorBanner: string;
  visitorHeadlinePrefix: string;
  visitorCtaTitle: string;
  visitorCtaSub: string;
  visitorCtaBtn: string;
  mobileDesktopTipTitle: string;
  mobileDesktopTipBody: string;
  shareDialogTitle: string;
  shareDialogDesc: string;
  shareTabsLabel: string;
  shareTabPoster: string;
  shareTabLink: string;
  shareOgPreviewNote: string;
  shareDemoBlockedTitle: string;
  shareDemoBlockedBody: string;
  shareHandleLabel: string;
  shareHandlePlaceholder: string;
  shareHandleHint: string;
  shareCreateLink: string;
  shareUpdateLink: string;
  shareCreating: string;
  shareUpdating: string;
  shareOpeningX: string;
  shareLinkReady: string;
  shareLinkUpdated: string;
  shareRateLimited: string;
  shareCopyLink: string;
  shareOpenX: string;
  shareSavePng: string;
  shareCopyPng: string;
  ratioCardTitle: string;
  ratioCardSub: string;
  ratioOgTitle: string;
  ratioOgSub: string;
  daysUnit: string;
  turnsUnit: string;
  sessionsUnit: string;
  demoBadge: string;
  themeSwitchLabel: string;
  themeAuto: string;
  themeLight: string;
  themeDark: string;
  posterThemeLabel: string;
  posterThemeLight: string;
  posterThemeNight: string;
  portraitLiveBadge: string;
  portraitStaticBadge: string;
  portraitToggleToStatic: string;
  portraitToggleToLive: string;
  tapOrSwipeToFlip: string;
  motionPauseBtn: string;
  motionPlayBtn: string;
  loadingLabel: string;
  swipeDotsLabel: string;
  shareOrSaveMobile: string;
}

export const COPY: Record<Lang, CopyDict> = {
  zh: {
    brandSub: '2026',
    eyebrow: '✦ 仅扫描本地 Coding Agent · 不上传代码',
    heroTitleLead: '抽一张你的',
    heroTitleAccent: '2026 本命 AI 卡',
    heroSub:
      '在终端运行一行命令，纯本地扫描你的 Coding Agent 历史日志，按底层模型家族统计并现场开包，生成可下载和分享到 X 的赛璐璐动漫 SSR 卡。',
    cliCmd: 'npx -y aideck',
    copyCmd: '复制命令',
    copiedCmd: '已复制命令：npx -y aideck',
    supportedLabel: '支持自动扫描的本地 Coding Agent（macOS / Windows / Linux）：',
    privacyNote: '100% 本地只读扫描 · 不上传任何代码、路径或对话原文',
    githubLabel: '在 GitHub 查看源码',
    githubOpenSourceLink: 'GitHub 开源可审计',
    sampleShareBtn: '看示例卡片',
    scanningTitle: '正在拆封你的 2026 Coding AI 卡包...',
    scanningSub: '所有日志仅在本地内存聚合计数，绝不读取或外传代码正文',
    liveScanBadge: '实时扫描',
    packScanningTag: '本地只读扫描中',
    skipWaiting: '扫描即将完成...',
    replayScan: '重播开包',
    tapToFlip: '轻点卡片翻面查看背面档案',
    flipBtn: '翻面',
    downloadPng: '保存 3:4 SSR 海报',
    shareX: '分享到 X',
    rosterBtn: '6 角色图鉴',
    rosterDialogTitle: '模型拟人图鉴 · 6 大模型家族',
    rosterLockedLabel: '尚未解锁 · 0 次会话',
    statDays: '年度羁绊天数',
    statSessionsSuffix: '次本地会话',
    statNight: '高频出勤时段',
    statNightSub: '深夜时段占比',
    statBattle: '最长拉扯名场面',
    statBattleSub: '单次最长对话轮次',
    statTools: '累计工具调用',
    statToolsSub: '读文件、改代码与跑命令',
    secondaryModels: '副手模型占比',
    agentsLabel: '出战 Coding Agent 工具',
    monthRibbonLabel: '2026 移情别恋色带 (1–12月)',
    backTitleSuffix: '背面档案',
    backQuote: '年度台词',
    backDays: '并肩写码',
    backBattle: '最长拉扯',
    backTools: '工具调用',
    backAgents: '主力工具',
    backFoot: '100% 本地扫描 · 仅含脱敏统计',
    visitorBanner: '正在浏览一份 2026 年度 Coding AI 分享卡',
    visitorHeadlinePrefix: '的 2026 写码本命是',
    visitorCtaTitle: '想知道你的 2026 本命 AI 是谁吗？',
    visitorCtaSub: '在自己电脑终端运行一行命令，3 秒本地扫完开包，零代码上传：',
    visitorCtaBtn: '复制抽我的卡',
    mobileDesktopTipTitle: '💻 如何在手机上玩？',
    mobileDesktopTipBody:
      '复制上方命令回到电脑终端运行（自动扫本地 Coding Agent），生成专属短链后手机即可随时打开和保存高清海报。',
    shareDialogTitle: '保存动漫海报 / 分享到 X',
    shareDialogDesc: '生成短链仅保存约 1.5 KB 脱敏统计与上方 16:9 预览图，不含任何代码或路径。',
    shareTabsLabel: '分享方式',
    shareTabPoster: '保存海报',
    shareTabLink: '生成分享链接',
    shareOgPreviewNote: '上方即 Telegram / X / Discord 链接卡片将展示的 16:9 实际预览图。',
    shareDemoBlockedTitle: '预览模式不支持生成分享短链',
    shareDemoBlockedBody: '在电脑终端运行下方命令扫描你的本地 Coding Agent，即可生成专属分享链接与合成预览卡：',
    shareHandleLabel: '展示昵称 / @handle（可选）',
    shareHandlePlaceholder: '留空则匿名展示，例如 rxliuli',
    shareHandleHint: '仅显示在海报与分享页标题上，不扫描也不绑定 GitHub。',
    shareCreateLink: '生成专属分享短链',
    shareUpdateLink: '更新分享短链（覆写原链接）',
    shareCreating: '正在生成短链...',
    shareUpdating: '正在更新短链...',
    shareOpeningX: '正在准备链接并跳转 X...',
    shareLinkReady: '分享短链已就绪',
    shareLinkUpdated: '已原地更新原分享短链',
    shareRateLimited: '分享过于频繁，请 1 分钟后再试',
    shareCopyLink: '复制短链',
    shareOpenX: '一键分享到 X',
    shareSavePng: '下载高清 PNG',
    shareCopyPng: '复制图片发推',
    ratioCardTitle: '★ 3:4 SSR 角色卡',
    ratioCardSub: '900×1200 · 适合直接配图发推',
    ratioOgTitle: '✦ 16:9 横版对比图',
    ratioOgSub: '1200×630 · 适合横屏展示与卡片预览',
    daysUnit: '天',
    turnsUnit: '轮',
    sessionsUnit: '次',
    demoBadge: '预览模式',
    themeSwitchLabel: '主题切换',
    themeAuto: '自动',
    themeLight: '浅色',
    themeDark: '深色',
    posterThemeLabel: '海报卡片风格',
    posterThemeLight: '晴空浅色卡',
    posterThemeNight: '星夜暗色卡',
    portraitLiveBadge: '动态 LIVE',
    portraitStaticBadge: '静态立绘',
    portraitToggleToStatic: '切换为静态立绘（暂停动态立绘）',
    portraitToggleToLive: '切换为动态立绘（播放动态立绘）',
    tapOrSwipeToFlip: '轻点翻面 · 左右滑切换角色',
    motionPauseBtn: '暂停背景动效',
    motionPlayBtn: '播放背景动效',
    loadingLabel: '正在召唤你的 2026 Coding AI...',
    swipeDotsLabel: '角色切换指示',
    shareOrSaveMobile: '保存海报 / 分享',
  },
  en: {
    brandSub: '2026',
    eyebrow: '✦ Local Coding Agents Only · Zero Code Upload',
    heroTitleLead: 'Pull Your',
    heroTitleAccent: '2026 Coding AI Card',
    heroSub:
      'Run one CLI command locally to scan your coding agent logs, group by model family (Claude, Gemini, GPT, Grok, DeepSeek, Qwen), and unpack your cel-shaded SSR anime card.',
    cliCmd: 'npx -y aideck',
    copyCmd: 'Copy CLI',
    copiedCmd: 'Copied: npx -y aideck',
    supportedLabel: 'Supported Local Coding Agents (macOS / Windows / Linux):',
    privacyNote: '100% local read-only scan · zero prompts, code, or paths uploaded',
    githubLabel: 'View source on GitHub',
    githubOpenSourceLink: 'Open-source on GitHub',
    sampleShareBtn: 'View Sample Card',
    scanningTitle: 'Unpacking your 2026 Coding AI booster pack...',
    scanningSub: 'Aggregated purely in local memory—zero prompts or paths leave your disk',
    liveScanBadge: 'LIVE SCAN',
    packScanningTag: 'SCANNING LOCAL',
    skipWaiting: 'Finishing scan...',
    replayScan: 'Replay Pack',
    tapToFlip: 'Tap card to flip for backside stats',
    flipBtn: 'Flip',
    downloadPng: 'Save 3:4 SSR PNG',
    shareX: 'Share on X',
    rosterBtn: '6-Model Roster',
    rosterDialogTitle: '6-Model Character Roster',
    rosterLockedLabel: 'Locked · 0 sessions',
    statDays: 'Days Coded Together',
    statSessionsSuffix: 'local sessions',
    statNight: 'Peak Coding Hour',
    statNightSub: 'Late-night share',
    statBattle: 'Longest Debug Battle',
    statBattleSub: 'Max turns in one session',
    statTools: 'Total Tool Calls',
    statToolsSub: 'File edits, reads & commands',
    secondaryModels: 'Co-Pilot Models',
    agentsLabel: 'Coding Agent Clients Used',
    monthRibbonLabel: '2026 Model Loyalty Ribbon (Jan–Dec)',
    backTitleSuffix: 'Backside Dossier',
    backQuote: 'Signature Line',
    backDays: 'Active Days',
    backBattle: 'Longest Battle',
    backTools: 'Tool Calls',
    backAgents: 'Top Clients',
    backFoot: '100% local scan · anonymized summary only',
    visitorBanner: 'Viewing a shared 2026 Coding AI Card',
    visitorHeadlinePrefix: '’s 2026 Coding AI is',
    visitorCtaTitle: 'Who is your 2026 Coding AI?',
    visitorCtaSub: 'Run one command in your terminal—3-second local scan, zero code uploaded:',
    visitorCtaBtn: 'Copy CLI',
    mobileDesktopTipTitle: '💻 On mobile?',
    mobileDesktopTipBody:
      'Copy the command above and run it on your computer terminal to scan your local coding agents, then share the link back to your phone.',
    shareDialogTitle: 'Save Anime Poster / Share on X',
    shareDialogDesc: 'Sharing stores only ~1.5 KB anonymized counts plus the 16:9 preview poster above—zero code or paths.',
    shareTabsLabel: 'Share mode',
    shareTabPoster: 'Save Poster',
    shareTabLink: 'Share Link',
    shareOgPreviewNote: 'This exact 16:9 card is used as the link preview on X, Telegram, and Discord.',
    shareDemoBlockedTitle: 'Demo cards cannot create share links',
    shareDemoBlockedBody: 'Run the command below in your terminal to scan your local Coding Agents and generate your real share link:',
    shareHandleLabel: 'Display Name / @handle (optional)',
    shareHandlePlaceholder: 'Leave blank to stay anonymous, e.g. rxliuli',
    shareHandleHint: 'Shown on your poster and share title only. Never scraped from GitHub.',
    shareCreateLink: 'Create Share Link',
    shareUpdateLink: 'Update Share Link (Overwrite)',
    shareCreating: 'Creating link...',
    shareUpdating: 'Updating link...',
    shareOpeningX: 'Preparing link for X...',
    shareLinkReady: 'Share Link Ready',
    shareLinkUpdated: 'Share link updated in place',
    shareRateLimited: 'Too many requests — please wait a minute and try again',
    shareCopyLink: 'Copy Link',
    shareOpenX: 'One-Click Share to X',
    shareSavePng: 'Download HD PNG',
    shareCopyPng: 'Copy PNG to Paste',
    ratioCardTitle: '★ 3:4 SSR Card',
    ratioCardSub: '900×1200 · Best for image tweets',
    ratioOgTitle: '✦ 16:9 Wide Card',
    ratioOgSub: '1200×630 · Best for landscape preview',
    daysUnit: 'days',
    turnsUnit: 'turns',
    sessionsUnit: 'sessions',
    demoBadge: 'Demo Preview',
    themeSwitchLabel: 'Color theme',
    themeAuto: 'Auto',
    themeLight: 'Light',
    themeDark: 'Dark',
    posterThemeLabel: 'Card Poster Theme',
    posterThemeLight: 'Light Card',
    posterThemeNight: 'Night Card',
    portraitLiveBadge: 'LIVE',
    portraitStaticBadge: 'STATIC',
    portraitToggleToStatic: 'Switch to static portrait (pause live motion)',
    portraitToggleToLive: 'Switch to live portrait (play live motion)',
    tapOrSwipeToFlip: 'Tap to flip · Swipe left/right to switch',
    motionPauseBtn: 'Pause ambient motion',
    motionPlayBtn: 'Play ambient motion',
    loadingLabel: 'Summoning your 2026 Coding AI...',
    swipeDotsLabel: 'Character indicator',
    shareOrSaveMobile: 'Save & Share',
  },
  jp: {
    brandSub: '2026',
    eyebrow: '✦ ローカル Coding Agent 専用・コード送信なし',
    heroTitleLead: 'あなたの',
    heroTitleAccent: '2026年 推しAIカード',
    heroSub:
      'ターミナルで1コマンド実行するだけ。ローカルの Coding Agent ログを集計し、モデル別のセル画風 SSR カードを開封して PNG 保存や X シェアができます。',
    cliCmd: 'npx -y aideck',
    copyCmd: 'コピー',
    copiedCmd: 'コピーしました: npx -y aideck',
    supportedLabel: '対応ローカル Coding Agent (macOS / Windows / Linux):',
    privacyNote: '100% ローカル読取専用・コードや会話ログは一切送信されません',
    githubLabel: 'GitHub でソースを見る',
    githubOpenSourceLink: 'GitHub で公開中',
    sampleShareBtn: 'サンプルを見る',
    scanningTitle: '2026年 Coding AI パックを開封中...',
    scanningSub: 'すべてローカルで集計。コードや会話本文は一切外部へ送信されません',
    liveScanBadge: 'リアルタイム',
    packScanningTag: 'ローカルスキャン中',
    skipWaiting: 'スキャン完了待ち...',
    replayScan: '開封を再生',
    tapToFlip: 'カードをタップして裏面データを見る',
    flipBtn: '裏面へ',
    downloadPng: '3:4 SSR PNG 保存',
    shareX: 'X でシェア',
    rosterBtn: '6キャラ図鑑',
    rosterDialogTitle: 'モデル擬人化図鑑 · 6大モデル',
    rosterLockedLabel: '未解放 · 0回',
    statDays: '一緒に書いた日数',
    statSessionsSuffix: '回のローカル会話',
    statNight: '出勤ピーク時間帯',
    statNightSub: '深夜帯の割合',
    statBattle: '最長デバッグ応酬',
    statBattleSub: '1セッション最長ターン',
    statTools: 'ツール実行回数',
    statToolsSub: 'ファイル編集・コマンド実行',
    secondaryModels: 'サブ相棒モデル',
    agentsLabel: '使用した Coding Agent',
    monthRibbonLabel: '2026 推しモデル変遷 (1–12月)',
    backTitleSuffix: '裏面プロフィール',
    backQuote: 'ひとこと',
    backDays: '稼働日数',
    backBattle: '最長応酬',
    backTools: 'ツール実行',
    backAgents: '主なツール',
    backFoot: '100% ローカル集計・匿名サマリーのみ',
    visitorBanner: 'シェアされた 2026年 Coding AI カードを閲覧中',
    visitorHeadlinePrefix: 'の 2026年 推しAIは',
    visitorCtaTitle: 'あなたの 2026年 推しAIは誰？',
    visitorCtaSub: 'PC のターミナルで1行実行するだけ（ローカル読取専用・送信なし）：',
    visitorCtaBtn: 'コマンドをコピー',
    mobileDesktopTipTitle: '💻 スマホでご覧の方へ',
    mobileDesktopTipBody:
      '上のコマンドをコピーして PC のターミナルで実行すると、あなたのローカル Coding Agent を集計して専用シェアリンクを作成できます。',
    shareDialogTitle: 'ポスター保存 / X でシェア',
    shareDialogDesc: 'リンク作成時は約1.5KBの匿名統計と上の16:9プレビュー画像のみ保存。コードやパスは含まれません。',
    shareTabsLabel: 'シェア方法',
    shareTabPoster: 'ポスター保存',
    shareTabLink: 'シェアリンク',
    shareOgPreviewNote: '上の 16:9 カードが X・Telegram・Discord のリンクプレビューとしてそのまま表示されます。',
    shareDemoBlockedTitle: 'デモカードではシェアリンクを作成できません',
    shareDemoBlockedBody: 'PC のターミナルで下のコマンドを実行してローカル集計すると、あなた専用のシェアリンクを作成できます：',
    shareHandleLabel: '表示名 / @handle（任意）',
    shareHandlePlaceholder: '空欄なら匿名表示（例: rxliuli）',
    shareHandleHint: 'ポスターとシェアページのタイトルにのみ表示されます。GitHub からは自動取得しません。',
    shareCreateLink: '専用シェアリンクを作成',
    shareUpdateLink: 'シェアリンクを更新（上書き）',
    shareCreating: 'リンク作成中...',
    shareUpdating: 'リンク更新中...',
    shareOpeningX: 'X 投稿用リンクを準備中...',
    shareLinkReady: 'シェアリンク作成完了',
    shareLinkUpdated: '元のシェアリンクを上書き更新しました',
    shareRateLimited: '送信が多すぎます。1分ほど待ってから再試行してください',
    shareCopyLink: 'リンクをコピー',
    shareOpenX: 'ワンクリックで X にシェア',
    shareSavePng: '高画質 PNG 保存',
    shareCopyPng: '画像をコピー',
    ratioCardTitle: '★ 3:4 SSR カード',
    ratioCardSub: '900×1200・画像ポストに最適',
    ratioOgTitle: '✦ 16:9 ワイドカード',
    ratioOgSub: '1200×630・横長プレビュー向け',
    daysUnit: '日',
    turnsUnit: 'ターン',
    sessionsUnit: '回',
    demoBadge: 'デモ表示',
    themeSwitchLabel: 'テーマ切替',
    themeAuto: '自動',
    themeLight: 'ライト',
    themeDark: 'ダーク',
    posterThemeLabel: 'ポスターカードテーマ',
    posterThemeLight: 'ライトカード',
    posterThemeNight: 'ナイトカード',
    portraitLiveBadge: 'LIVE',
    portraitStaticBadge: '静止画',
    portraitToggleToStatic: '静止イラストに切り替え（アニメ停止）',
    portraitToggleToLive: 'ライブイラストに切り替え（アニメ再生）',
    tapOrSwipeToFlip: 'タップで裏面・左右スワイプでキャラ切替',
    motionPauseBtn: '背景アニメを停止',
    motionPlayBtn: '背景アニメを再生',
    loadingLabel: '2026年 推しAIを召喚中...',
    swipeDotsLabel: 'キャラ切替インジケーター',
    shareOrSaveMobile: '保存・シェア',
  },
};

export function detectBrowserLang(
  nav?: { languages?: readonly string[]; language?: string } | null,
): Lang {
  const source = nav ?? (typeof navigator !== 'undefined' ? navigator : null);
  if (!source) return 'en';

  const candidates: string[] = [];
  if (Array.isArray(source.languages)) {
    candidates.push(...source.languages);
  }
  if (typeof source.language === 'string' && source.language) {
    candidates.push(source.language);
  }

  for (const entry of candidates) {
    const l = entry.trim().toLowerCase();
    if (!l) continue;
    if (l.startsWith('ja')) return 'jp';
    if (l.startsWith('zh')) return 'zh';
    if (l.startsWith('en')) return 'en';
  }
  return 'en';
}
