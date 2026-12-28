import { spawn } from 'node:child_process';
import { AGENT_LABELS, PERSONAS } from '@aideck/shared';
import { runLocalScan } from './scanners/index.js';
import { startLocalPreviewServer } from './server.js';

interface CliArgs {
  year: number;
  json: boolean;
  noOpen: boolean;
  port: number;
  shareUrl?: string;
  help: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const out: CliArgs = {
    year: new Date().getFullYear(),
    json: false,
    noOpen: false,
    port: 0,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') out.json = true;
    else if (a === '--no-open') out.noOpen = true;
    else if (a === '-h' || a === '--help') out.help = true;
    else if (a === '--year' && argv[i + 1]) {
      const y = Number(argv[++i]);
      if (Number.isInteger(y) && y >= 2020 && y <= 2099) out.year = y;
    } else if (a === '--port' && argv[i + 1]) {
      const p = Number(argv[++i]);
      if (Number.isInteger(p) && p >= 0 && p <= 65535) out.port = p;
    } else if (a === '--share-url' && argv[i + 1]) {
      out.shareUrl = argv[++i];
    }
  }
  return out;
}

function openBrowser(url: string): void {
  try {
    if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    // ignore if browser cannot be opened automatically
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(`
aideck — Scan local Coding Agents and unpack your cel-shaded anime SSR card.

Usage:
  npx aideck [options]

Options:
  --year <YYYY>      Target year to summarize (default: current year)
  --json             Print anonymized JSON report to stdout and exit
  --port <port>      Local preview server port (default: random free port)
  --no-open          Do not automatically open the browser
  --share-url <url>  Custom Cloudflare Workers share API origin
  -h, --help         Show this help
`);
    return;
  }

  if (!args.json) {
    console.log(`\n✦ AI DECK ${args.year} — Scanning local Coding Agents (100% offline, read-only)...`);
  }

  const { report, elapsedMs } = await runLocalScan({ year: args.year });

  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const persona = PERSONAS[report.primaryModel];
  console.log(`\n  Scanned in ${elapsedMs}ms · ${report.totalSessions} sessions · ${report.activeDays} active days`);
  console.log(`  ★ Top Model : ${persona.name} (${persona.role.zh}) · SYNC ${report.syncPct}% · ${report.rarity}`);
  if (report.agents.length > 0) {
    console.log(
      `  ✦ Agents    : ${report.agents.map((a) => `${AGENT_LABELS[a.id]} (${a.sessions})`).join(' · ')}`,
    );
  } else {
    console.log(`  ! No ${args.year} local Coding Agent sessions detected — opening preview mode.`);
  }

  const srv = await startLocalPreviewServer({
    report,
    port: args.port,
    shareEndpoint: args.shareUrl,
  });

  console.log(`\n  → Unpack your card at: ${srv.url}`);
  console.log(`  Press Ctrl+C to stop the local server.\n`);

  if (!args.noOpen) {
    openBrowser(srv.url);
  }

  const shutdown = async () => {
    await srv.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('aideck error:', err);
  process.exit(1);
});
