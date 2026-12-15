-- DripX+ Supabase Database Schema
-- Place de marché nationale de vêtements pour hommes au Mali

-- 1. Create Enums
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('admin', 'vendor', 'buyer');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE approval_status AS ENUM ('pending', 'approved', 'rejected', 'suspended');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE stock_status AS ENUM ('in_stock', 'low_stock', 'out_of_stock', 'on_order');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE order_status AS ENUM ('new', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. Profiles Table
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    phone TEXT,
    role user_role DEFAULT 'buyer'::user_role NOT NULL,
    avatar_url TEXT,
    preferred_locale TEXT DEFAULT 'fr',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Vendors Table
CREATE TABLE IF NOT EXISTS public.vendors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    store_name TEXT NOT NULL,
    slug TEXT UNIQUE,
    phone TEXT NOT NULL,
    whatsapp_number TEXT NOT NULL,
    city TEXT DEFAULT 'Bamako' NOT NULL,
    address TEXT NOT NULL,
    description_fr TEXT,
    description_en TEXT,
    logo_url TEXT,
    cover_url TEXT,
    approval_status approval_status DEFAULT 'pending'::approval_status NOT NULL,
    reviewed_by UUID REFERENCES public.profiles(id),
    reviewed_at TIMESTAMPTZ,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Categories Table
CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT UNIQUE NOT NULL,
    name_fr TEXT NOT NULL,
    name_en TEXT NOT NULL,
    sort_order INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Products Table
CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vendor_id UUID REFERENCES public.vendors(id) ON DELETE CASCADE NOT NULL,
    category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    title_fr TEXT NOT NULL,
    title_en TEXT,
    description_fr TEXT,
    description_en TEXT,
    price_xof INTEGER NOT NULL CHECK (price_xof >= 0),
    sizes TEXT[] DEFAULT ARRAY['M', 'L', 'XL'],
    stock_status stock_status DEFAULT 'in_stock'::stock_status NOT NULL,
    quantity INTEGER DEFAULT 1 CHECK (quantity >= 0),
    image_url TEXT,
    is_published BOOLEAN DEFAULT TRUE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Product Images Table
CREATE TABLE IF NOT EXISTS public.product_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID REFERENCES public.products(id) ON DELETE CASCADE NOT NULL,
    storage_path TEXT NOT NULL,
    alt_fr TEXT,
    alt_en TEXT,
    position INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Orders Table
CREATE TABLE IF NOT EXISTS public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number TEXT UNIQUE NOT NULL,
    vendor_id UUID REFERENCES public.vendors(id) ON DELETE CASCADE NOT NULL,
    buyer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    buyer_name TEXT NOT NULL,
    buyer_phone TEXT NOT NULL,
    delivery_address TEXT,
    note TEXT,
    status order_status DEFAULT 'new'::order_status NOT NULL,
    payment_status TEXT DEFAULT 'pending' NOT NULL,
    saspay_tx_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Order Items Table
CREATE TABLE IF NOT EXISTS public.order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE NOT NULL,
    product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
    product_title_snapshot TEXT NOT NULL,
    unit_price_xof INTEGER NOT NULL CHECK (unit_price_xof >= 0),
    size TEXT NOT NULL,
    quantity INTEGER DEFAULT 1 CHECK (quantity > 0)
);

-- 9. Automatic Profile Trigger on Signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, phone, role)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data->>'phone', ''),
        'buyer'::user_role
    )
    ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        phone = COALESCE(EXCLUDED.phone, public.profiles.phone);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 10. Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- Helper functions to inspect claims/roles
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin'::user_role
    );
$$ LANGUAGE sql SECURITY DEFINER;

-- Profiles Policies
CREATE POLICY "Public profiles are readable by everyone" ON public.profiles
    FOR SELECT USING (true);

CREATE POLICY "Users can update their own profile" ON public.profiles
    FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert their own profile" ON public.profiles
    FOR INSERT WITH CHECK (auth.uid() = id);

-- Categories Policies
CREATE POLICY "Categories are readable by everyone" ON public.categories
    FOR SELECT USING (true);

CREATE POLICY "Admins can manage categories" ON public.categories
    FOR ALL USING (public.is_admin());

-- Vendors Policies
CREATE POLICY "Approved vendors are publicly visible" ON public.vendors
    FOR SELECT USING (approval_status = 'approved'::approval_status OR owner_id = auth.uid() OR public.is_admin());

CREATE POLICY "Authenticated users can apply as vendor" ON public.vendors
    FOR INSERT WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Vendors can update their own profile" ON public.vendors
    FOR UPDATE USING (owner_id = auth.uid() OR public.is_admin());

-- Products Policies
CREATE POLICY "Published products of approved vendors are publicly visible" ON public.products
    FOR SELECT USING (
        is_published = true OR 
        vendor_id IN (SELECT id FROM public.vendors WHERE owner_id = auth.uid()) OR 
        public.is_admin()
    );

CREATE POLICY "Vendors can insert their own products" ON public.products
    FOR INSERT WITH CHECK (
        vendor_id IN (SELECT id FROM public.vendors WHERE owner_id = auth.uid() AND approval_status = 'approved'::approval_status) OR
        public.is_admin()
    );

CREATE POLICY "Vendors can update their own products" ON public.products
    FOR UPDATE USING (
        vendor_id IN (SELECT id FROM public.vendors WHERE owner_id = auth.uid()) OR
        public.is_admin()
    );

CREATE POLICY "Vendors can delete their own products" ON public.products
    FOR DELETE USING (
        vendor_id IN (SELECT id FROM public.vendors WHERE owner_id = auth.uid()) OR
        public.is_admin()
    );

-- Orders Policies
CREATE POLICY "Buyers, vendors and admins can view relevant orders" ON public.orders
    FOR SELECT USING (
        buyer_id = auth.uid() OR
        vendor_id IN (SELECT id FROM public.vendors WHERE owner_id = auth.uid()) OR
        public.is_admin()
    );

CREATE POLICY "Anyone can create an order request" ON public.orders
    FOR INSERT WITH CHECK (true);

CREATE POLICY "Vendors and admins can update order status" ON public.orders
    FOR UPDATE USING (
        vendor_id IN (SELECT id FROM public.vendors WHERE owner_id = auth.uid()) OR
        public.is_admin()
    );

-- Order Items Policies
CREATE POLICY "Relevant parties can view order items" ON public.order_items
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.orders o
            WHERE o.id = order_items.order_id
            AND (o.buyer_id = auth.uid() OR o.vendor_id IN (SELECT id FROM public.vendors WHERE owner_id = auth.uid()) OR public.is_admin())
        )
    );

CREATE POLICY "Anyone can insert order items when creating order" ON public.order_items
    FOR INSERT WITH CHECK (true);

-- 11. Initial Seed Data
INSERT INTO public.categories (slug, name_fr, name_en, sort_order)
VALUES 
    ('vestes', 'Vestes', 'Jackets', 1),
    ('chemises', 'Chemises', 'Shirts', 2),
    ('ensembles', 'Ensembles', 'Co-ords', 3),
    ('pantalons', 'Pantalons', 'Trousers', 4),
    ('polos', 'Polos', 'Polos', 5),
    ('boubous', 'Boubous', 'Boubous', 6)
ON CONFLICT (slug) DO NOTHING;