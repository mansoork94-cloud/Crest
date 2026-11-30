# On-Premises PostgreSQL Operation & Maintenance Guide

This guide details how to run, manage, and maintain the on-premises PostgreSQL database for the CREST application.

## Prerequisites
- **Docker & Docker Compose** installed on the local server/VM.
- **Node.js >= 20** installed locally.

## 1. Start On-Premises PostgreSQL Database

Run the following command to start the PostgreSQL database container:

```bash
docker compose up -d postgres
```

To verify that PostgreSQL is healthy:

```bash
docker compose ps
```

## 2. Initialize Database Schema & Migrations

Push the Prisma schema to PostgreSQL:

```bash
npx prisma db push
```

## 3. Seed Initial Admin & Configurations

Seed default admin user (`admin@crest.local` / `admin123`) and default configuration settings:

```bash
npx prisma db seed
```

## 4. Run the Application On-Premises

Start the Next.js production or development server:

```bash
npm run dev
# Or for production:
npm run build
npm start
```

The app is now fully self-hosted with local PostgreSQL database persistence.
