# M DRIVE Security Specification & Dirty Dozen Audit

## 1. Data Invariants
1. Public users can read `vehicles`, `vehicle_images`, and active `publications`, and can NEVER read `vehicle_private_financials`, `deal_private_profits`, `expenses`, `customers`, or other users' `leads` / `financing_requests` / `trade_in_requests`.
2. Users registering or signing in on their own can only create a `/users/{uid}` document with `role: 'customer'`, `canViewProfit: false`, and `uid == request.auth.uid` (unless they are verified bootstrapped admin `lasrisyair@gmail.com` or created by an existing admin).
3. Non-admin users updating their `/users/{uid}` profile may only alter `displayName`, `phone`, and `updatedAt`.
4. All creation and update timestamps (`createdAt`, `updatedAt`) MUST equal `request.time`.
5. `vehicle_private_financials` and `deal_private_profits` require `canViewProfit()` (Admin or staff explicitly granted `canViewProfit == true`).
6. Terminal statuses (`closed_won` on leads, `approved`/`declined` on financing, `accepted`/`declined` on trade-in, `completed`/`cancelled` on deals) lock further non-admin edits.
7. Every document ID path variable is validated with `isValidId()` (`^[a-zA-Z0-9_-]+$`, <= 128 chars).

## 2. Dirty Dozen Payloads (Must All Return PERMISSION_DENIED)
1. **Self-Privilege Escalation on Signup**: Customer creates `/users/{uid}` with `role: "admin"`, `canViewProfit: true`.
2. **Profile Role Tampering on Update**: Customer updates `/users/{uid}` changing `canViewProfit` to `true`.
3. **Spoofed Admin Email**: Unverified auth token (`email_verified: false`) with `email: "lasrisyair@gmail.com"` attempts write to `/vehicles/v1`.
4. **Private Purchase Price Read**: Unauthenticated user or customer reads `/vehicle_private_financials/v1`.
5. **Private Deal Profit Read by Non-Profit Staff**: Staff member with `canViewProfit: false` reads `/deal_private_profits/d1`.
6. **Shadow Ghost Field Injection**: Admin or public user sends `isSuperVerified: true` inside `/leads/l1` payload.
7. **Timestamp Forgery**: User submits `/leads/l1` with backdated `createdAt` instead of `serverTimestamp()`.
8. **ID Poisoning**: Attacker writes `/leads/../../../etc/passwd` or a 500-char junk document ID.
9. **Blanket Lead List Scraping**: Authenticated customer runs `list` on `/leads` without filtering `userId == request.auth.uid`.
10. **PII Leak on Customers**: Customer A attempts `get` on `/customers/cust_b` belonging to Customer B.
11. **Terminal Deal Tampering**: Staff user attempts to modify `salePrice` on a `completed` deal `/deals/d1`.
12. **Orphaned Expense Creation**: Staff creates `/expenses/e1` referencing a nonexistent `vehicleId`.
