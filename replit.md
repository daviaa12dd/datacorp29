# Nexus Compliance Platform

## Overview
The Nexus Compliance Platform is a multi-tenant system designed for efficient querying of judicial processes via the Bigdatacorp API. Its core purpose is to significantly reduce operational costs (up to 60%) through intelligent caching, ensure robust data security using Row Level Security (RLS), and automate legal risk analysis for approving leads and resellers. The platform aims to provide a streamlined, secure, and cost-effective solution for compliance checks, with a business vision to offer a comprehensive, secure, and automated solution for legal compliance in various sectors, tapping into the growing market for RegTech solutions.

## Recent Changes (November 17, 2025)
- **GitHub Import Setup**: Successfully imported and configured the project from GitHub
  - Installed all npm packages (524 packages)
  - PostgreSQL database provisioned by Replit (DATABASE_URL configured)
  - Database schema synced using `npm run db:push`
  - Created comprehensive `.gitignore` file with Node.js best practices
- **Workflow Configuration**: 
  - Set up development workflow on port 5000 with webview output
  - Frontend configured with `allowedHosts: true` for Replit proxy compatibility
  - Backend running on localhost, frontend on 0.0.0.0:5000 (correct configuration)
  - Application successfully running in demo mode
- **Deployment Configuration**: 
  - Configured for Replit Autoscale (stateless deployment)
  - Build command: `npm run build`
  - Run command: `npm start`
  - Ready to publish when needed
- **Application Status**: 
  - ✅ Application running successfully on port 5000
  - ✅ Frontend accessible and responsive
  - ✅ All LSP errors resolved - no TypeScript issues
  - ✅ Backend API endpoints functional
  - ✅ Forms automation running and processing submissions automatically
  - ✅ All required secrets configured (Bigdatacorp API, Supabase Master, Encryption Key)
- **Forms Automation Enhancement** (Latest Fix):
  - ✅ Fixed critical bug where automated consultations weren't appearing in history
  - ✅ Implemented `forceNewRecord` option in compliance checks
  - ✅ Automated submissions now create new history entries even on cache hits
  - ✅ Maintains cost savings (R$ 0.00 API cost when reusing cache)
  - ✅ Each automated submission tracked with unique check ID
  - ✅ Person name extraction from `contact_name` field working correctly

## User Preferences
I want iterative development, with explanations provided in a simple language. Before making any major changes, ask me for confirmation.

## System Architecture

### UI/UX Decisions
The frontend is built with React 18, TypeScript, Vite, TailwindCSS, and shadcn/ui, focusing on a modern, responsive user experience with reusable components for Dashboard and History pages.

### Technical Implementations
- **Frontend**: React 18 + TypeScript + Vite + TailwindCSS + shadcn/ui.
- **Backend**: Node.js + Express + TypeScript.
- **Database**: PostgreSQL (Neon/Supabase MESTRE) managed with Drizzle ORM, chosen for its production-readiness, auto-scaling, RLS, and monitoring capabilities in a multi-tenant environment.
- **Deployment**: Replit Autoscale for cost-effective, stateless deployment.
- **Data Protection**: CPF data is never stored in plain text. SHA-256 hashing is used for cache lookups, and AES-256 encryption is applied for CPF data during auditing. RLS is implemented for strict tenant isolation.
- **Global Multi-Tenant Cache System**: Designed for maximum cost savings (up to 100% with global reuse), global cache lookups across all tenants, complete auditability, strict tenant isolation in dashboards, and race condition handling for concurrent CPF queries.
- **Risk Analysis Algorithm**: Automatically calculates a risk score (0.00 - 10.00) based on judicial factors, leading to automated classification (approved, rejected, manual_review).
- **Bigdatacorp Client**: Features retry mechanisms and rate limiting (2 requests/second) for reliable API interaction.
- **Forms Automation**: Integrates with client Supabase `form_submissions` table to automatically process approved submissions, perform compliance checks, and track status.
- **Authentication**: Implemented using Supabase Auth, with user and tenant management, including a login page and protected routes, with a graceful fallback to a demo mode for development environments.

### Feature Specifications
- **API Endpoints**: Provides endpoints for compliance checks, aggregated statistics, historical queries, health checks, and forms automation.
- **Database Schema**: Key tables include `tenants_registry` for multi-tenant management, `datacorp_checks` for cached CPF queries, `compliance_audit_log` for tracking user actions, and `form_submissions_compliance_tracking` for automation.
- **Automated Classification Rules**: Defines clear rules for assigning statuses based on risk scores and specific legal criteria.

## External Dependencies
- **Bigdatacorp API**: For querying judicial processes.
- **PostgreSQL (Neon/Supabase)**: The primary database solution, with Supabase MESTRE specifically for production multi-tenant environments.
- **Drizzle ORM**: For object-relational mapping with PostgreSQL.
- **Supabase Auth**: For authentication and user management.

## Required Secrets Configuration

### Currently Configured
- ✅ `DATABASE_URL` - PostgreSQL connection (automatically provisioned by Replit)
  - Database is ready and schema is synced

### Required for Full Functionality
To enable all features, configure the following secrets in the Replit Secrets panel:

**Bigdatacorp API** (Required for CPF queries):
- `TOKEN_ID` - Bigdatacorp API token ID
- `CHAVE_TOKEN` - Bigdatacorp API token key

**Supabase Master** (Required for global cache and authentication):
- `SUPABASE_MASTER_URL` - Backend Supabase project URL
- `SUPABASE_MASTER_SERVICE_ROLE_KEY` - Backend service role key
- `VITE_SUPABASE_MASTER_URL` - Frontend Supabase project URL
- `VITE_SUPABASE_MASTER_ANON_KEY` - Frontend anonymous key

**Encryption** (Required for data security):
- `ENCRYPTION_KEY` - 32-character encryption key for AES-256

**Optional - Forms Automation**:
- `REACT_APP_SUPABASE_URL` - Client Supabase URL for form automation
- `REACT_APP_SUPABASE_ANON_KEY` - Client Supabase anonymous key

See [SECRETS_SETUP.md](SECRETS_SETUP.md) for detailed configuration instructions.

## Quick Start

1. **Install dependencies** (already done):
   ```bash
   npm install
   ```

2. **Initialize database** (already done):
   ```bash
   npm run db:push
   ```

3. **Run development server**:
   ```bash
   npm run dev
   ```
   The app will be available at `https://your-repl-url.replit.dev`

4. **Configure secrets**: Add required secrets for full functionality (see above)

## Deployment

The project is configured for **Replit Autoscale** deployment:
- **Build command**: `npm run build`
- **Run command**: `npm start`
- Click the "Deploy" button in Replit to publish

## Project Structure

- `client/` - React frontend application
  - `src/components/` - Reusable UI components
  - `src/App.tsx` - Main application component
- `server/` - Express backend API
  - `lib/` - Business logic and integrations
  - `routes.ts` - API route definitions
  - `index.ts` - Server entry point
- `shared/` - Shared TypeScript types and database schema
- `attached_assets/` - Static assets and uploaded files