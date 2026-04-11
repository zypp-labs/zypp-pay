-- 1. Create Users Table
CREATE TABLE IF NOT EXISTS public.users (
    id TEXT PRIMARY KEY, -- Public Key
    username TEXT UNIQUE NOT NULL,
    zypp_id TEXT UNIQUE NOT NULL,
    profile_picture TEXT,
    last_nonce BIGINT DEFAULT 0,
    confirmed_balance DECIMAL(20, 9) DEFAULT 0,
    locked_funds DECIMAL(20, 9) DEFAULT 0,
    pending_incoming DECIMAL(20, 9) DEFAULT 0,
    last_updated TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Create Transactions Table
CREATE TABLE IF NOT EXISTS public.transactions (
    id TEXT PRIMARY KEY, -- Hash
    sender TEXT REFERENCES public.users(id),
    receiver TEXT REFERENCES public.users(id),
    amount DECIMAL(20, 9) NOT NULL,
    recent_blockhash TEXT,
    nonce BIGINT NOT NULL,
    timestamp BIGINT NOT NULL,
    signature TEXT,
    status TEXT NOT NULL,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Create Sync Queue Table (Internal use for Relayer/Sync Engine)
CREATE TABLE IF NOT EXISTS public.sync_queue (
    id TEXT PRIMARY KEY, -- Tx Hash or Pubkey
    type TEXT NOT NULL, -- TRANSACTION | USER_PROFILE
    retry_count INTEGER DEFAULT 0,
    last_attempt TIMESTAMPTZ,
    status TEXT NOT NULL,
    error TEXT,
    relayer_job_id TEXT,
    data JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

-- Policies (Simplified for now - can be refined later)
CREATE POLICY "Users can see all users" ON public.users FOR SELECT USING (true);
CREATE POLICY "Users can update their own profile" ON public.users FOR UPDATE USING (auth.uid()::text = id);
CREATE POLICY "Users can see their own transactions" ON public.transactions FOR SELECT USING (auth.uid()::text = sender OR auth.uid()::text = receiver);
