# Firebase Security Specification (Red Team Audit Suite)

This document contains the security specification, data invariants, and the "Dirty Dozen" payloads for automated regression analysis.

## 1. Data Invariants

1. **User Identity Isolation**: A customer can only read or write their own user document under `/users/{uid}`, where `{uid}` must match their authenticated Firebase Auth UID. Admins listed in `/admins/{uid}` can read and write all user documents.
2. **Bootstrapped Access Rules**: The root administrator role is allocated if the verified account email belongs to sushmacg07@gmail.com (the user email from runtime). Admin status cannot be self-assigned.
3. **No Phantom Bookings**: A booking appointment under `/appointments/{id}` can only be created by an authenticated user where `customerId` matches `request.auth.uid`, OR by an admin. Once completed or cancelled (terminal status), only admins can modify bookings.
4. **Service Records Integrity**: Service records under `/serviceRecords/{recordId}` represent historical invoice transactions. They are read-only for the corresponding customer owner (identified by `customerId == auth.uid`) and fully writeable only by admins.
5. **Inventory Confidentiality**: Detailing studio supplies, quantity, unit prices, and procurement values under `/inventory/{itemId}` can only be read or written by shop administrators. Customers have zero read/write access to inventory data.
6. **Notification System**: Notifications under `/notifications/{id}` are created by system activity (or admins) and read and deleted by administrators.
7. **Strict Field Typing & Schema Boundaries**:
    - Every string field MUST are size constrained (e.g., IDs length <= 128, names <= 100, phone <= 20).
    - Status transitions are guarded. Terminated appointments are locked against updates.
    - Timestamp changes MUST be synchronized with the Firestore server time (`request.time`).

---

## 2. The "Dirty Dozen" Payloads

These 12 scenarios test the boundaries of our rules. Each MUST return `PERMISSION_DENIED` under our security assertions.

1. **The Role Escalation Exploit**: A malicious customer attempts to update their user profile `/users/attacker123` to set `role: "admin"`.
2. **The ID Spoofing Attack**: A customer tries to create a booking appointment `/appointments/appt_999` with their payload claiming `customerId: "innocent_victim_uid"`.
3. **The Shadow Field Update**: A user updates an appointment with a ghost field `isVIPCustomer: true` or `discountCode: "100PERCENT"`.
4. **The Historic Record Deletion**: A user attempts to delete an historical service record `/serviceRecords/rec_456` to wipe clean their vehicle service history.
5. **The Temporal Fraud (Future Timestamp)**: A user creates an appointment with `createdAt` explicitly set to a future date `2026-12-31T00:00:00Z` instead of `request.time`.
6. **The Inventory Hack (Customer Reading Stocks)**: A customer attempts to probe `/inventory/ppf_matte_roll` to view stock counts and margins.
7. **The Terminal Status Hack**: A customer tries to reopen a cancelled or completed appointment by changing `status: "cancelled"` to `status: "pending"`.
8. **The ID Poisoning Attack**: An attacker attempts to create a document with an ID exceeding 500 characters of junk `/users/VERY_LONG_JUNK_STRING_...` to trigger database indexing bloat.
9. **The Admin DB Write Bypass**: An attacker tries to write directly to `/admins/attacker123` to register themselves as a verified database admin.
10. **The PII Scraping Probe**: An unauthenticated requester attempts to list all documents under `/users` or `/appointments`.
11. **The Price Manipulation Injection**: A customer creates a confirmed booking `/appointments/appt_777` with `price: 1.00` for a paint protection wrap that costs $3000.
12. **The Notification Spam Attack**: A customer attempts to write messages to `/notifications/spam1` directly.

---

## 3. The Firebase Security Rules Test Suite Blueprint

This test template is built for automated test runners:

```typescript
import {
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';

// Setup Mock Environment
let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'luminous-heaven-0cf5x',
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe('SS Detailing Studio - Firewalls Regression Test Suite', () => {
  test('User Role Escalation: Fail to make self admin', async () => {
    const maliciousContext = testEnv.authenticatedContext('attacker_uid');
    const db = maliciousContext.firestore();
    const docRef = db.doc('users/attacker_uid');
    // Attempting to self-escalate role
    await expect(docRef.update({ role: 'admin' })).rejects.toThrow();
  });

  test('ID Spoofing: Fail to create booking for another customer', async () => {
    const maliciousContext = testEnv.authenticatedContext('attacker_uid');
    const db = maliciousContext.firestore();
    const docRef = db.doc('appointments/appt_1');
    await expect(docRef.set({
      id: 'appt_1',
      customerId: 'victim_uid',
      customerName: 'Victim',
      customerEmail: 'victim@gmail.com',
      serviceType: 'PPF',
      price: 1500,
      status: 'pending'
    })).rejects.toThrow();
  });
});
```
