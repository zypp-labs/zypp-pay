-- Supabase Migration: Transaction Metrics Table
-- Purpose: Store aggregated transaction latency metrics for baseline tracking
-- Only stores overall phase timings (signing, relay, polling, total)
-- Checkpoint-level details remain in local SQLite

CREATE TABLE IF NOT EXISTS transaction_metrics (
  id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  transaction_id TEXT NOT NULL UNIQUE,
  signing_ms INTEGER,
  relay_ms INTEGER,
  polling_ms INTEGER,
  total_ms INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('CONFIRMED', 'FAILED', 'TIMEOUT')),
  retry_count INTEGER DEFAULT 0,
  device_info TEXT DEFAULT 'unknown',
  network_type TEXT DEFAULT 'Unknown',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for quick queries by status and creation date
CREATE INDEX idx_transaction_metrics_status_created 
  ON transaction_metrics(status, created_at DESC);

-- Index for querying recent metrics
CREATE INDEX idx_transaction_metrics_created 
  ON transaction_metrics(created_at DESC);

-- Index for finding a specific transaction
CREATE INDEX idx_transaction_metrics_tx_id 
  ON transaction_metrics(transaction_id);

-- Enable row-level security (optional)
ALTER TABLE transaction_metrics ENABLE ROW LEVEL SECURITY;

-- Public read access for app
CREATE POLICY "Allow select for authenticated users" 
  ON transaction_metrics FOR SELECT 
  USING (auth.role() = 'authenticated_user');

-- Public insert for app
CREATE POLICY "Allow insert for authenticated users" 
  ON transaction_metrics FOR INSERT 
  WITH CHECK (auth.role() = 'authenticated_user');
