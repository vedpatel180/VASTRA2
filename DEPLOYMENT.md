# Deployment Guide

## Prerequisites

- Node.js 20+
- Supabase project (for managed PostgreSQL and RLS)
- Payment gateway keys (Razorpay or Stripe test mode before enabling live payments)

## Steps

1. Set environment variables in your host platform (see `.env.example`).
2. Apply `supabase/migrations/0001_vastra_schema.sql` in the Supabase SQL Editor.
3. Run `npm run test`, `npm run lint`, and `npm run build`.
4. Start the server with `NODE_ENV=production npm run start`.
5. Verify `/api/health`, checkout sandbox flow, mobile viewport, and admin console lock before routing production traffic.

## Policy & Approval Checklist

Before going live with real customers:
- Replace draft text on Shipping, Returns, Privacy Policy, and Terms pages with counsel-approved copy.
- Enable live payment keys and webhook signature verification only after explicit owner sign-off.
- Set strong `SESSION_SECRET` and `ADMIN_PASSCODE` secrets.
