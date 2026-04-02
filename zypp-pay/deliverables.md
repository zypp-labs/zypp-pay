# Zypp Pay Backend System

## 0. Core Philosophy
- Offline-first
- Local truth → Propagation → Eventual settlement
- Every device acts as:
  - wallet
  - validator
  - relay node (when online)

---

## 1. Identity Layer

### Responsibilities
- Generate cryptographic identity
- Map username → public key
- Secure storage

### Logic
- Generate keypair (ed25519)
- Create Zypp ID:
  username + ".zypp"

### Storage
- private_key (secure)
- public_key
- username

### Validation
- username format
- uniqueness (only when online)

---

## 2. Transaction Model

### Schema
{
  "id": "hash",
  "sender": "pubkey",
  "receiver": "pubkey",
  "amount": number,
  "nonce": number,
  "timestamp": number,
  "signature": "sig",
  "witnesses": [],
  "status": "CREATED | PROPAGATING | RELAYED | SETTLED | FAILED"
}

### Logic
- hash(tx_body)
- sign(hash, private_key)

---

## 3. Nonce Engine

### Purpose
Prevent double spend

### Logic
- nonce = last_nonce + 1

### Validation
- reject if nonce <= last_nonce

### Storage
- last_nonce
- pending_nonces

---

## 4. Transaction Lifecycle

CREATED → SHARED → PROPAGATING → RELAYED → SETTLED | FAILED

---

## 5. Local Database

### Tables

accounts
- id
- public_key
- username

transactions
- id
- sender
- receiver
- amount
- nonce
- status
- timestamp

witnesses
- tx_id
- witness_pubkey
- signature

sync_queue
- tx_id
- retry_count

---

## 6. QR Protocol

### Payload
{
  "type": "receive",
  "pubkey": "...",
  "zypp_id": "...",
  "metadata": {}
}

### Logic
- encode → QR
- scan → decode → validate

---

## 7. Transaction Creation Flow

1. scan QR / enter Zypp ID  
2. resolve public key  
3. input amount  
4. create tx  
5. sign  
6. store locally  
7. mark CREATED  

---

## 8. Signature Verification

- recompute hash
- verify signature

Reject if:
- invalid
- malformed

---

## 9. Proof of Propagation (PoP)

### Witness
Each device:
- verifies tx
- signs tx_hash
- appends witness

{
  "pubkey": "...",
  "signature": "...",
  "timestamp": ...
}

---

## 10. Propagation Logic

- exchange txs between devices
- verify + store
- append witness

### Deduplication
- ignore if hash exists

---

## 11. Propagation Score

### Inputs
- witness_count
- unique_devices
- time_spread

### Example
score =
  (unique_witnesses * 2) +
  log(time_elapsed + 1)

---

## 12. Device Communication

### Channels
- QR
- Bluetooth LE
- WiFi Direct (optional)

### BLE Flow
- discover
- handshake
- exchange txs

---

## 13. Relay Layer

### Trigger
- internet available

### Logic
- fetch pending txs
- submit
- retry if failed

---

## 14. Relay Server

### Endpoints

POST /tx
- validate:
  - signature
  - nonce

GET /status/:id
- return tx status

---

## 15. Settlement

### Validate
- signature
- nonce
- balance

### Result
- SETTLED
- FAILED

---

## 16. Conflict Resolution

### Rule
- first valid nonce wins

### Others
- FAILED

---

## 17. Balance Engine

### Types
- confirmed_balance
- pending_outgoing
- pending_incoming

### Formula
available =
  confirmed - pending_outgoing

---

## 18. Sync Engine

### When online
- fetch updates
- resolve states

### Rule
- server is final

---

## 19. Security

### Protections
- signature verification
- nonce enforcement
- replay protection (hash)
- sybil resistance (basic limits)

---

## 20. Merchant Acceptance

### Logic
IF score ≥ threshold
  accept
ELSE
  wait

### Factors
- amount
- propagation score

---

## 21. Background Jobs

- retry relay
- sync
- cleanup

---

## 22. Error Handling

Cases:
- invalid signature
- insufficient balance
- nonce conflict
- relay failure

---

## 23. Observability

### Logs
- tx creation
- propagation
- relay

### Metrics
- success rate
- latency
- failures

---

## 24. Constraints

- must work offline
- local validation required
- eventual consistency

---

## 25. Non-Negotiables

- nonce system
- signature verification
- local storage
- relay retry
- conflict resolution