import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { verifySessionToken } from '@/lib/auth';
import { db } from '@/lib/db';

export interface ParsedNvrImport {
  nvrNumber: string;
  ipAddress: string;
  brand?: string;
  model?: string;
  totalChannels?: number | null;
  firmwareVersion?: string;
  username?: string;
  password?: string;
  hdds?: Array<{ size: string; count: number }>;
}

export interface ParsedCameraImport {
  name: string;
  ipAddress: string;
  nvr?: string;
  brand?: string;
  model?: string;
  level?: string;
  drawingNumber?: string;
  location?: string;
  resolution?: string;
  encoding?: string;
  frameRate?: number | null;
  bitrate?: number | null;
  username?: string;
  password?: string;
}

export interface ParsedOtherDeviceImport {
  device: string;
  brand?: string;
  model?: string;
  quantity?: number | null;
  firmware?: string;
  username?: string;
  password?: string;
}

export interface ParsedSiteImport {
  name: string;
  clientName: string;
  projectName?: string;
  mccId?: string;
  siteType?: 'CCTV' | 'Networking' | 'Both' | string;
  amcType?: string;
  entityStatus?: string;
  verificationStatus?: string;
  operationalStatus?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  contactPerson?: string;
  contactPhone?: string;
  notes?: string;
  nvrs: ParsedNvrImport[];
  cameras: ParsedCameraImport[];
  otherDevices: ParsedOtherDeviceImport[];
}

async function getAuthenticatedUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get('crest_session')?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload?.uid) return null;
  let user = await db.user.findUnique({ where: { id: payload.uid } });
  if (!user && payload.email) {
    user = await db.user.findUnique({ where: { email: payload.email } });
  }
  if (!user || user.status === 'inactive' || user.status === 'disabled') return null;
  return user;
}

function normKey(s: any): string {
  return String(s ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function strVal(v: any): string {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

function numVal(v: any): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function pick(row: Record<string, any>, keys: string[]): string {
  const normalizedMap: Record<string, any> = {};
  for (const [k, v] of Object.entries(row)) {
    normalizedMap[normKey(k)] = v;
  }
  for (const k of keys) {
    const val = normalizedMap[normKey(k)];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function parseHdds(raw: string): Array<{ size: string; count: number }> {
  if (!raw) return [];
  return raw
    .split(/[,;]+/)
    .map((part) => {
      const m = part.trim().match(/^(.+?)\s*[x×*]\s*(\d+)$/i);
      if (m) return { size: m[1].trim(), count: Number(m[2]) || 1 };
      return { size: part.trim(), count: 1 };
    })
    .filter((h) => h.size);
}

function normalizeSiteType(raw: string): 'CCTV' | 'Networking' | 'Both' {
  const v = raw.toLowerCase();
  if (v.includes('both')) return 'Both';
  if (v.includes('net')) return 'Networking';
  return 'CCTV';
}

function parseExcelWorkbook(buffer: Buffer, fileName: string): ParsedSiteImport[] {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheetNames = wb.SheetNames || [];
  if (sheetNames.length === 0) return [];

  const getRows = (name: string) =>
    XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[name], { defval: '' });

  const findSheet = (candidates: string[]) =>
    sheetNames.find((s) => candidates.some((c) => normKey(s).includes(c)));

  const sitesSheet = findSheet(['sites', 'sitedetail', 'siteinfo']) || sheetNames[0];
  const nvrSheet = findSheet(['nvr']);
  const camSheet = findSheet(['camera', 'cam']);
  const devSheet = findSheet(['otherdevice', 'device']);

  const siteMap = new Map<string, ParsedSiteImport>();
  const ensureSite = (name: string, seedRow?: Record<string, any>): ParsedSiteImport => {
    const key = name.trim().toLowerCase();
    const existing = siteMap.get(key);
    if (existing) return existing;
    const row = seedRow || {};
    const site: ParsedSiteImport = {
      name: name.trim(),
      clientName: pick(row, ['clientName', 'client', 'customer', 'company']),
      projectName: pick(row, ['projectName', 'project']),
      mccId: pick(row, ['mccId', 'mcc', 'mccNumber']),
      siteType: normalizeSiteType(pick(row, ['siteType', 'type', 'systemType']) || 'CCTV'),
      amcType: pick(row, ['amcType', 'amc']),
      entityStatus: pick(row, ['entityStatus', 'entity']),
      verificationStatus: pick(row, ['verificationStatus', 'verified']) || 'Unverified',
      operationalStatus: pick(row, ['operationalStatus', 'status']) || 'Open',
      address: pick(row, ['address', 'location', 'siteAddress']),
      latitude: numVal(pick(row, ['latitude', 'lat'])),
      longitude: numVal(pick(row, ['longitude', 'lng', 'lon'])),
      contactPerson: pick(row, ['contactPerson', 'contactName', 'contact']),
      contactPhone: pick(row, ['contactPhone', 'phone', 'mobile', 'tel']),
      notes: pick(row, ['notes', 'remarks', 'description']),
      nvrs: [],
      cameras: [],
      otherDevices: [],
    };
    siteMap.set(key, site);
    return site;
  };

  const fallbackName = fileName.replace(/\.[^.]+$/, '').trim() || 'Imported Site';

  for (const row of getRows(sitesSheet)) {
    const siteName = pick(row, ['siteName', 'name', 'site', 'locationName']) || fallbackName;
    if (!siteName) continue;
    const site = ensureSite(siteName, row);

    // Also support single-sheet inline NVR columns (e.g., NVR IP / NVR Username / NVR Password)
    const inlineNvrIp = pick(row, ['nvrIp', 'nvrIpAddress', 'ipAddress', 'ip']);
    const inlineNvrUser = pick(row, ['nvrUsername', 'nvrUser', 'username']);
    const inlineNvrPass = pick(row, ['nvrPassword', 'nvrPass', 'password']);
    const inlineNvrNum = pick(row, ['nvrNumber', 'nvrName', 'nvr']);
    if (inlineNvrIp || inlineNvrNum || inlineNvrUser || inlineNvrPass) {
      site.nvrs.push({
        nvrNumber: inlineNvrNum || `NVR-${site.nvrs.length + 1}`,
        ipAddress: inlineNvrIp || '0.0.0.0',
        brand: pick(row, ['nvrBrand', 'brand']),
        model: pick(row, ['nvrModel', 'model']),
        totalChannels: numVal(pick(row, ['totalChannels', 'channels'])),
        firmwareVersion: pick(row, ['firmwareVersion', 'firmware']),
        username: inlineNvrUser,
        password: inlineNvrPass,
        hdds: parseHdds(pick(row, ['hdds', 'hdd'])),
      });
    }
  }

  const resolveTargetSite = (row: Record<string, any>): ParsedSiteImport => {
    const rowSite = pick(row, ['siteName', 'site', 'siteDetail']);
    if (rowSite) return ensureSite(rowSite, row);
    const first = Array.from(siteMap.values())[0];
    if (first) return first;
    return ensureSite(fallbackName);
  };

  if (nvrSheet && nvrSheet !== sitesSheet) {
    for (const row of getRows(nvrSheet)) {
      const ip = pick(row, ['ipAddress', 'ip', 'nvrIp']);
      const num = pick(row, ['nvrNumber', 'nvrName', 'name', 'nvr']);
      if (!ip && !num) continue;
      const site = resolveTargetSite(row);
      site.nvrs.push({
        nvrNumber: num || `NVR-${site.nvrs.length + 1}`,
        ipAddress: ip || '0.0.0.0',
        brand: pick(row, ['brand']),
        model: pick(row, ['model']),
        totalChannels: numVal(pick(row, ['totalChannels', 'channels'])),
        firmwareVersion: pick(row, ['firmwareVersion', 'firmware']),
        username: pick(row, ['username', 'user']),
        password: pick(row, ['password', 'pass']),
        hdds: parseHdds(pick(row, ['hdds', 'hdd'])),
      });
    }
  }

  if (camSheet && camSheet !== sitesSheet) {
    for (const row of getRows(camSheet)) {
      const name = pick(row, ['name', 'cameraName', 'cam']);
      const ip = pick(row, ['ipAddress', 'ip']);
      if (!name && !ip) continue;
      const site = resolveTargetSite(row);
      site.cameras.push({
        name: name || `CAM-${site.cameras.length + 1}`,
        ipAddress: ip || '0.0.0.0',
        nvr: pick(row, ['nvr', 'nvrNumber']),
        brand: pick(row, ['brand']),
        model: pick(row, ['model']),
        level: pick(row, ['level', 'floor']),
        drawingNumber: pick(row, ['drawingNumber', 'drawingNo']),
        location: pick(row, ['location', 'area']),
        resolution: pick(row, ['resolution']),
        encoding: pick(row, ['encoding', 'codec']),
        frameRate: numVal(pick(row, ['frameRate', 'fps'])),
        bitrate: numVal(pick(row, ['bitrate'])),
        username: pick(row, ['username', 'user']),
        password: pick(row, ['password', 'pass']),
      });
    }
  }

  if (devSheet && devSheet !== sitesSheet) {
    for (const row of getRows(devSheet)) {
      const device = pick(row, ['device', 'name', 'deviceName', 'type']);
      if (!device) continue;
      const site = resolveTargetSite(row);
      site.otherDevices.push({
        device,
        brand: pick(row, ['brand']),
        model: pick(row, ['model']),
        quantity: numVal(pick(row, ['quantity', 'qty'])),
        firmware: pick(row, ['firmware', 'firmwareVersion']),
        username: pick(row, ['username', 'user']),
        password: pick(row, ['password', 'pass']),
      });
    }
  }

  return Array.from(siteMap.values());
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractHtmlTables(html: string): string[][][] {
  const tables: string[][][] = [];
  const tableMatches = html.match(/<table[\s\S]*?<\/table>/gi) || [];
  for (const t of tableMatches) {
    const rows: string[][] = [];
    const trMatches = t.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    for (const tr of trMatches) {
      const cells: string[] = [];
      const tdMatches = tr.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) || [];
      for (const td of tdMatches) {
        cells.push(stripHtml(td));
      }
      if (cells.some((c) => c.length > 0)) rows.push(cells);
    }
    if (rows.length > 0) tables.push(rows);
  }
  return tables;
}

async function parseWordDocument(buffer: Buffer, fileName: string): Promise<ParsedSiteImport[]> {
  const [{ value: html }, { value: rawText }] = await Promise.all([
    mammoth.convertToHtml({ buffer }),
    mammoth.extractRawText({ buffer }),
  ]);

  const fallbackName = fileName.replace(/\.[^.]+$/, '').trim() || 'Imported Word Site';
  const site: ParsedSiteImport = {
    name: fallbackName,
    clientName: '',
    siteType: 'CCTV',
    verificationStatus: 'Unverified',
    operationalStatus: 'Open',
    nvrs: [],
    cameras: [],
    otherDevices: [],
  };

  // 1. Parse key:value lines from raw text
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const m = line.match(/^([^:]{2,40}):\s*(.+)$/);
    if (!m) continue;
    const k = normKey(m[1]);
    const v = m[2].trim();
    if (!v) continue;
    if (k === 'sitename' || k === 'site') site.name = v;
    else if (k === 'client' || k === 'clientname' || k === 'customer') site.clientName = v;
    else if (k === 'project' || k === 'projectname') site.projectName = v;
    else if (k === 'mccid' || k === 'mcc') site.mccId = v;
    else if (k === 'sitetype' || k === 'type') site.siteType = normalizeSiteType(v);
    else if (k === 'amctype' || k === 'amc') site.amcType = v;
    else if (k === 'address' || k === 'location') site.address = v;
    else if (k === 'contactperson' || k === 'contact') site.contactPerson = v;
    else if (k === 'contactphone' || k === 'phone' || k === 'mobile') site.contactPhone = v;
    else if (k === 'notes' || k === 'remarks') site.notes = v;
    else if (k === 'nvrip' || k === 'nvripaddress') {
      if (site.nvrs.length === 0) site.nvrs.push({ nvrNumber: 'NVR-1', ipAddress: v });
      else site.nvrs[0].ipAddress = v;
    } else if (k === 'nvrusername' || k === 'nvruser') {
      if (site.nvrs.length === 0) site.nvrs.push({ nvrNumber: 'NVR-1', ipAddress: '0.0.0.0', username: v });
      else site.nvrs[0].username = v;
    } else if (k === 'nvrpassword' || k === 'nvrpass') {
      if (site.nvrs.length === 0) site.nvrs.push({ nvrNumber: 'NVR-1', ipAddress: '0.0.0.0', password: v });
      else site.nvrs[0].password = v;
    }
  }

  // 2. Parse Word tables
  const tables = extractHtmlTables(html);
  for (const rows of tables) {
    if (rows.length < 2) continue;
    const headerNorms = rows[0].map(normKey);

    // Check if 2-column Key-Value site table
    const looksLikeKv =
      rows[0].length === 2 &&
      !headerNorms.some((h) => h.includes('ip') || h.includes('password') || h.includes('camera'));
    if (looksLikeKv) {
      for (const [rawK, rawV] of rows) {
        const k = normKey(rawK);
        const v = strVal(rawV);
        if (!v) continue;
        if (k === 'sitename' || k === 'site') site.name = v;
        else if (k === 'client' || k === 'clientname') site.clientName = v;
        else if (k === 'project' || k === 'projectname') site.projectName = v;
        else if (k === 'mccid' || k === 'mcc') site.mccId = v;
        else if (k === 'sitetype') site.siteType = normalizeSiteType(v);
        else if (k === 'amctype' || k === 'amc') site.amcType = v;
        else if (k === 'address') site.address = v;
        else if (k === 'contactperson' || k === 'contact') site.contactPerson = v;
        else if (k === 'contactphone' || k === 'phone' || k === 'mobile') site.contactPhone = v;
        else if (k === 'notes' || k === 'remarks') site.notes = v;
      }
      continue;
    }

    const toObjects = () =>
      rows.slice(1).map((cells) => {
        const obj: Record<string, string> = {};
        rows[0].forEach((h, idx) => {
          obj[h || `col${idx}`] = cells[idx] || '';
        });
        return obj;
      });

    const isNvrTable = headerNorms.some((h) => h.includes('nvr') || h.includes('channel') || h.includes('hdd'));
    const isCamTable = headerNorms.some((h) => h.includes('camera') || h.includes('cam') || h.includes('resolution'));
    const isDevTable = headerNorms.some((h) => h.includes('device') || h.includes('switch') || h.includes('firmware'));

    if (isNvrTable && !isCamTable) {
      for (const obj of toObjects()) {
        const ip = pick(obj, ['ipAddress', 'ip', 'nvrIp']);
        const num = pick(obj, ['nvrNumber', 'nvr', 'name']);
        if (!ip && !num) continue;
        site.nvrs.push({
          nvrNumber: num || `NVR-${site.nvrs.length + 1}`,
          ipAddress: ip || '0.0.0.0',
          brand: pick(obj, ['brand']),
          model: pick(obj, ['model']),
          totalChannels: numVal(pick(obj, ['totalChannels', 'channels'])),
          firmwareVersion: pick(obj, ['firmwareVersion', 'firmware']),
          username: pick(obj, ['username', 'user']),
          password: pick(obj, ['password', 'pass']),
          hdds: parseHdds(pick(obj, ['hdds', 'hdd'])),
        });
      }
    } else if (isCamTable) {
      for (const obj of toObjects()) {
        const name = pick(obj, ['name', 'cameraName', 'cam']);
        const ip = pick(obj, ['ipAddress', 'ip']);
        if (!name && !ip) continue;
        site.cameras.push({
          name: name || `CAM-${site.cameras.length + 1}`,
          ipAddress: ip || '0.0.0.0',
          nvr: pick(obj, ['nvr', 'nvrNumber']),
          brand: pick(obj, ['brand']),
          model: pick(obj, ['model']),
          level: pick(obj, ['level', 'floor']),
          drawingNumber: pick(obj, ['drawingNumber', 'drawingNo']),
          location: pick(obj, ['location', 'area']),
          resolution: pick(obj, ['resolution']),
          encoding: pick(obj, ['encoding', 'codec']),
          frameRate: numVal(pick(obj, ['frameRate', 'fps'])),
          bitrate: numVal(pick(obj, ['bitrate'])),
          username: pick(obj, ['username', 'user']),
          password: pick(obj, ['password', 'pass']),
        });
      }
    } else if (isDevTable) {
      for (const obj of toObjects()) {
        const device = pick(obj, ['device', 'name', 'deviceName']);
        if (!device) continue;
        site.otherDevices.push({
          device,
          brand: pick(obj, ['brand']),
          model: pick(obj, ['model']),
          quantity: numVal(pick(obj, ['quantity', 'qty'])),
          firmware: pick(obj, ['firmware', 'firmwareVersion']),
          username: pick(obj, ['username', 'user']),
          password: pick(obj, ['password', 'pass']),
        });
      }
    }
  }

  return [site];
}

export async function GET(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  if (searchParams.get('template') === 'xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          'Site Name': 'Example Tower Site',
          'Client Name': 'Example Client LLC',
          'Project Name': 'CCTV Upgrade',
          'MCC ID': 'MCC-1042',
          'Site Type': 'CCTV',
          'AMC Type': 'Comprehensive',
          'Address': 'Abu Dhabi, UAE',
          'Contact Person': 'Ahmed Ali',
          'Contact Phone': '+971501234567',
          'Notes': 'Main gate security room',
        },
      ]),
      'Sites'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          'Site Name': 'Example Tower Site',
          'NVR Number': 'NVR-1',
          'IP Address': '192.168.1.10',
          'Brand': 'Hikvision',
          'Model': 'DS-7732NI-K4',
          'Channels': 32,
          'Firmware': 'V4.71',
          'HDDs': '4TB x 2',
          'Username': 'admin',
          'Password': 'ChangeMe@123',
        },
      ]),
      'NVRs'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          'Site Name': 'Example Tower Site',
          'Camera Name': 'CAM-01 Entrance',
          'IP Address': '192.168.1.101',
          'NVR': 'NVR-1',
          'Brand': 'Hikvision',
          'Model': 'DS-2CD2143G2-I',
          'Level': 'Ground',
          'Drawing No': 'DWG-01',
          'Location': 'Main Lobby',
          'Resolution': '4MP',
          'Encoding': 'H.265',
          'FPS': 25,
          'Bitrate': 4096,
          'Username': 'admin',
          'Password': 'ChangeMe@123',
        },
      ]),
      'Cameras'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          'Site Name': 'Example Tower Site',
          'Device': '24-Port PoE Switch',
          'Brand': 'Cisco',
          'Model': 'CBS250-24P',
          'Qty': 1,
          'Firmware': '3.3.0',
          'Username': 'admin',
          'Password': 'ChangeMe@123',
        },
      ]),
      'Other Devices'
    );
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="crest-site-details-template.xlsx"',
      },
    });
  }
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file') as File | null;
      if (!file) {
        return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
      }
      const lower = file.name.toLowerCase();
      const buffer = Buffer.from(await file.arrayBuffer());

      let sites: ParsedSiteImport[] = [];
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) {
        sites = parseExcelWorkbook(buffer, file.name);
      } else if (lower.endsWith('.docx')) {
        sites = await parseWordDocument(buffer, file.name);
      } else if (lower.endsWith('.doc')) {
        return NextResponse.json(
          { error: 'Legacy .doc format is not supported. Please save as .docx or .xlsx.' },
          { status: 400 }
        );
      } else {
        return NextResponse.json(
          { error: 'Unsupported file type. Please upload .xlsx, .xls, .csv, or .docx.' },
          { status: 400 }
        );
      }

      return NextResponse.json({ sites });
    }

    const body = await request.json();
    if (body?.action !== 'commit' || !Array.isArray(body?.sites)) {
      return NextResponse.json({ error: 'Invalid import payload' }, { status: 400 });
    }

    const targetSiteDetailId = strVal(body.targetSiteDetailId);
    if (targetSiteDetailId) {
      const existingSite = await db.siteDetail.findUnique({
        where: { id: targetSiteDetailId },
        include: { cameras: true, nvrs: true, otherDevices: true },
      });
      if (!existingSite) {
        return NextResponse.json({ error: 'Target site detail not found' }, { status: 404 });
      }

      const combinedNvrs = (body.sites as ParsedSiteImport[]).flatMap((s) => s.nvrs || []);
      const combinedCams = (body.sites as ParsedSiteImport[]).flatMap((s) => s.cameras || []);
      const combinedDevs = (body.sites as ParsedSiteImport[]).flatMap((s) => s.otherDevices || []);
      const firstSite = (body.sites as ParsedSiteImport[])[0];

      for (const nvr of combinedNvrs) {
        await db.nVR.create({
          data: {
            siteDetailId: existingSite.id,
            nvrNumber: nvr.nvrNumber || 'NVR-1',
            ipAddress: nvr.ipAddress || '0.0.0.0',
            brand: nvr.brand || null,
            model: nvr.model || null,
            totalChannels: nvr.totalChannels ?? null,
            firmwareVersion: nvr.firmwareVersion || null,
            username: nvr.username || null,
            password: nvr.password || null,
            hdds: nvr.hdds && nvr.hdds.length > 0 ? JSON.stringify(nvr.hdds) : null,
          },
        });
      }

      for (const cam of combinedCams) {
        await db.camera.create({
          data: {
            siteDetailId: existingSite.id,
            name: cam.name || 'Camera',
            ipAddress: cam.ipAddress || '0.0.0.0',
            nvr: cam.nvr || null,
            brand: cam.brand || null,
            model: cam.model || null,
            level: cam.level || null,
            drawingNumber: cam.drawingNumber || null,
            location: cam.location || null,
            resolution: cam.resolution || null,
            encoding: cam.encoding || null,
            frameRate: cam.frameRate ?? null,
            bitrate: cam.bitrate ?? null,
            username: cam.username || null,
            password: cam.password || null,
          },
        });
      }

      for (const dev of combinedDevs) {
        await db.otherDevice.create({
          data: {
            siteDetailId: existingSite.id,
            device: dev.device || 'Device',
            brand: dev.brand || null,
            model: dev.model || null,
            quantity: dev.quantity ?? null,
            firmware: dev.firmware || null,
            username: dev.username || null,
            password: dev.password || null,
          },
        });
      }

      await db.siteDetail.update({
        where: { id: existingSite.id },
        data: {
          address: existingSite.address || firstSite?.address || null,
          mccId: existingSite.mccId || firstSite?.mccId || null,
          contactPerson: existingSite.contactPerson || firstSite?.contactPerson || null,
          contactPhone: existingSite.contactPhone || firstSite?.contactPhone || null,
          notes: existingSite.notes || firstSite?.notes || null,
          totalCameras: existingSite.cameras.length + combinedCams.length,
          totalNvrs: existingSite.nvrs.length + combinedNvrs.length,
        },
      });

      return NextResponse.json({
        success: true,
        createdCount: 1,
        importedNvrs: combinedNvrs.length,
        importedCameras: combinedCams.length,
        importedDevices: combinedDevs.length,
      });
    }

    const allClients = await db.client.findMany();
    const defaultClientId = strVal(body.defaultClientId);
    const defaultClientName = strVal(body.defaultClientName);

    let createdCount = 0;
    for (const rawSite of body.sites as ParsedSiteImport[]) {
      const siteName = strVal(rawSite.name);
      if (!siteName) continue;

      const matchedClient =
        allClients.find(
          (c) => c.name.trim().toLowerCase() === strVal(rawSite.clientName).toLowerCase()
        ) ||
        allClients.find((c) => c.id === defaultClientId) ||
        allClients[0];

      const clientId = matchedClient?.id || defaultClientId || 'imported-client';
      const clientName =
        strVal(rawSite.clientName) || matchedClient?.name || defaultClientName || 'Imported Client';

      const createdSite = await db.siteDetail.create({
        data: {
          name: siteName,
          clientId,
          clientName,
          projectName: rawSite.projectName || null,
          mccId: rawSite.mccId || null,
          siteType: rawSite.siteType || 'CCTV',
          amcType: rawSite.amcType || null,
          entityStatus: rawSite.entityStatus || null,
          verificationStatus: rawSite.verificationStatus || 'Unverified',
          operationalStatus: rawSite.operationalStatus || 'Open',
          address: rawSite.address || null,
          latitude: rawSite.latitude ?? null,
          longitude: rawSite.longitude ?? null,
          contactPerson: rawSite.contactPerson || null,
          contactPhone: rawSite.contactPhone || null,
          notes: rawSite.notes || null,
          totalCameras: rawSite.cameras?.length || 0,
          totalNvrs: rawSite.nvrs?.length || 0,
        },
      });

      for (const nvr of rawSite.nvrs || []) {
        await db.nVR.create({
          data: {
            siteDetailId: createdSite.id,
            nvrNumber: nvr.nvrNumber || 'NVR-1',
            ipAddress: nvr.ipAddress || '0.0.0.0',
            brand: nvr.brand || null,
            model: nvr.model || null,
            totalChannels: nvr.totalChannels ?? null,
            firmwareVersion: nvr.firmwareVersion || null,
            username: nvr.username || null,
            password: nvr.password || null,
            hdds: nvr.hdds && nvr.hdds.length > 0 ? JSON.stringify(nvr.hdds) : null,
          },
        });
      }

      for (const cam of rawSite.cameras || []) {
        await db.camera.create({
          data: {
            siteDetailId: createdSite.id,
            name: cam.name || 'Camera',
            ipAddress: cam.ipAddress || '0.0.0.0',
            nvr: cam.nvr || null,
            brand: cam.brand || null,
            model: cam.model || null,
            level: cam.level || null,
            drawingNumber: cam.drawingNumber || null,
            location: cam.location || null,
            resolution: cam.resolution || null,
            encoding: cam.encoding || null,
            frameRate: cam.frameRate ?? null,
            bitrate: cam.bitrate ?? null,
            username: cam.username || null,
            password: cam.password || null,
          },
        });
      }

      for (const dev of rawSite.otherDevices || []) {
        await db.otherDevice.create({
          data: {
            siteDetailId: createdSite.id,
            device: dev.device || 'Device',
            brand: dev.brand || null,
            model: dev.model || null,
            quantity: dev.quantity ?? null,
            firmware: dev.firmware || null,
            username: dev.username || null,
            password: dev.password || null,
          },
        });
      }

      createdCount++;
    }

    return NextResponse.json({ success: true, createdCount });
  } catch (error: any) {
    console.error('[SiteDetails Import] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to import site details' },
      { status: 500 }
    );
  }
}
