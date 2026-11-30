import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

function getEnvFilePath() {
  return path.join(process.cwd(), '.env');
}

export async function GET() {
  try {
    let port = 9002;
    const envPath = getEnvFilePath();
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      const match = content.match(/^\s*PORT\s*=\s*(\d+)/m);
      if (match && match[1]) {
        port = parseInt(match[1], 10);
      }
    } else if (process.env.PORT) {
      port = parseInt(process.env.PORT, 10);
    }
    return NextResponse.json({ port });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to read server port' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const newPort = parseInt(body.port, 10);

    if (isNaN(newPort) || newPort < 1 || newPort > 65535) {
      return NextResponse.json({ error: 'Port must be a valid number between 1 and 65535.' }, { status: 400 });
    }

    const envPath = getEnvFilePath();
    let lines: string[] = [];
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      lines = content.split(/\r?\n/);
    }

    let portUpdated = false;
    const updatedLines = lines.map(line => {
      if (/^\s*PORT\s*=/i.test(line)) {
        portUpdated = true;
        return `PORT=${newPort}`;
      }
      return line;
    });

    if (!portUpdated) {
      updatedLines.push(`PORT=${newPort}`);
    }

    fs.writeFileSync(envPath, updatedLines.join('\n'), 'utf8');

    return NextResponse.json({
      success: true,
      port: newPort,
      message: `Server port successfully updated to ${newPort} in .env file.`
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to update server port' }, { status: 500 });
  }
}
