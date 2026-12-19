import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

function getSeedDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL?.trim().replace(/^['"]+|['"]+$/g, '').trim();
  if (!raw) return undefined;
  if (raw.startsWith('mysql://') || raw.startsWith('mysqls://')) {
    try {
      const parsed = new URL(raw);
      if (!parsed.searchParams.has('connection_limit')) parsed.searchParams.set('connection_limit', '3');
      if (!parsed.searchParams.has('pool_timeout')) parsed.searchParams.set('pool_timeout', '30');
      if (!parsed.searchParams.has('connect_timeout')) parsed.searchParams.set('connect_timeout', '10');
      return parsed.toString();
    } catch {
      return raw;
    }
  }
  return raw;
}

const seedDbUrl = getSeedDatabaseUrl();
const prisma = new PrismaClient(seedDbUrl ? { datasources: { db: { url: seedDbUrl } } } : undefined);

async function main() {
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash('admin123', salt);

  // 1. Admin Users
  for (const email of ['admin@crest.local', 'admin@crest.com']) {
    const admin = await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        passwordHash,
        firstName: 'Admin',
        lastName: 'User',
        displayName: 'System Admin',
        role: 'admin',
        status: 'active',
        dutyStatus: 'on-duty',
        jobTitle: 'Project Manager',
      },
    });
    console.log('Seeded User:', admin.email);
  }

  // 2. Point Weights
  await prisma.pointWeights.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      isEnabled: true,
      projectWork: 1.0,
      troubleshooting: 1.0,
      ppmVisit: 1.0,
      inspection: 1.0,
      generalTask: 1.0,
      siteVisit: 1.0,
      appUpdate: 1.0,
      projectLead: 1.0,
    },
  });

  // 3. Camera Brands & Models
  const cameraBrands = [
    { name: 'Hikvision', models: JSON.stringify(['DS-2CD2143G0-I', 'DS-2CD2043G0-I', 'DS-2CD2343G0-I']) },
    { name: 'Dahua', models: JSON.stringify(['IPC-HFW2431S-S-S2', 'IPC-HDW2431T-AS-S2']) },
    { name: 'Axis', models: JSON.stringify(['P3245-LV', 'M3065-V']) },
    { name: 'Uniview', models: JSON.stringify(['IPC2122SR3-PF40-C', 'IPC3612ER3-PF28-C']) },
  ];
  for (const b of cameraBrands) {
    const existing = await prisma.cameraBrand.findFirst({ where: { name: b.name } });
    if (!existing) {
      await prisma.cameraBrand.create({ data: b });
    }
  }

  // 4. NVR Brands & Models
  const nvrBrands = [
    { name: 'Hikvision', models: JSON.stringify(['DS-7608NI-K2/8P', 'DS-7716NI-K4/16P']) },
    { name: 'Dahua', models: JSON.stringify(['NVR4216-16P-4KS2', 'NVR5216-16P-4KS2']) },
    { name: 'Uniview', models: JSON.stringify(['NVR302-16S-P16', 'NVR304-32E-P16']) },
  ];
  for (const b of nvrBrands) {
    const existing = await prisma.nVRBrand.findFirst({ where: { name: b.name } });
    if (!existing) {
      await prisma.nVRBrand.create({ data: b });
    }
  }

  // 5. Other Device Brands
  const otherDeviceBrands = [
    { name: 'Cisco', deviceType: 'Switch', models: JSON.stringify(['CBS350-24T-4G', 'CBS250-48T-4G']) },
    { name: 'TP-Link', deviceType: 'Switch', models: JSON.stringify(['TL-SG1024D', 'TL-SG1016PE']) },
    { name: 'Ubiquiti', deviceType: 'Access Point', models: JSON.stringify(['U6-Lite', 'U6-Pro']) },
  ];
  for (const b of otherDeviceBrands) {
    const existing = await prisma.otherDeviceBrand.findFirst({ where: { name: b.name } });
    if (!existing) {
      await prisma.otherDeviceBrand.create({ data: b });
    }
  }

  // 6. Task Templates
  const taskTemplates = [
    { name: 'Camera Mounting & Cable Pulling', defaultMinutesPerQty: 45, workScopeTemplateName: 'CCTV Installation' },
    { name: 'NVR Configuration & IP Assignment', defaultMinutesPerQty: 60, workScopeTemplateName: 'CCTV Installation' },
    { name: 'Network Switch Patching', defaultMinutesPerQty: 30, workScopeTemplateName: 'Networking Setup' },
  ];
  for (const t of taskTemplates) {
    const existing = await prisma.taskTemplate.findFirst({ where: { name: t.name } });
    if (!existing) {
      await prisma.taskTemplate.create({ data: t });
    }
  }

  // 7. WorkScope Templates
  const workScopeTemplates = [
    { name: 'CCTV Installation', description: 'Complete installation of IP cameras, NVRs, and cabling.' },
    { name: 'Networking Setup', description: 'Rack mounting, switch configuration, and VLAN setup.' },
    { name: 'PPM Maintenance', description: 'Planned preventive maintenance check for surveillance systems.' },
  ];
  for (const w of workScopeTemplates) {
    const existing = await prisma.workScopeTemplate.findFirst({ where: { name: w.name } });
    if (!existing) {
      await prisma.workScopeTemplate.create({ data: w });
    }
  }

  // 8. General Tools
  const tools = [
    { assetType: 'Fluke Network Cable Tester', brand: 'Fluke', modelNumber: 'DSX-5000', quantity: 2, toolType: 'general' },
    { assetType: 'Bosch Cordless Drill Machine', brand: 'Bosch', modelNumber: 'GSB 18V-50', quantity: 5, toolType: 'general' },
  ];
  for (const tool of tools) {
    const existing = await prisma.generalTool.findFirst({ where: { assetType: tool.assetType } });
    if (!existing) {
      await prisma.generalTool.create({ data: tool });
    }
  }

  console.log('Successfully seeded database with all tables!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
