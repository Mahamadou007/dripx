import { createClient } from '@supabase/supabase-js';

const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseKey = String(
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || ''
).trim();

export const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
}) : null;

export const supabaseConfigured = Boolean(supabase);

export const MALIAN_CITIES = [
  'Bamako',
  'Kayes',
  'Sikasso',
  'Ségou',
  'Mopti',
  'Koutiala',
  'Gao'
];

export function resolveVendorCity(vendorObj, fallback = 'Mali') {
  if (vendorObj?.city && String(vendorObj.city).trim()) {
    return String(vendorObj.city).trim();
  }
  const addr = String(vendorObj?.address || '').trim();
  if (addr) {
    const matched = MALIAN_CITIES.find((c) => addr.toLowerCase().includes(c.toLowerCase()));
    if (matched) return matched;
  }
  return fallback;
}

export async function createSasPayPayment({
  orderId,
  amount,
  customerPhone,
  customerName,
  customerEmail,
  returnUrl,
  description
}) {
  if (!supabase) {
    return { data: null, error: new Error('Supabase client is not configured.') };
  }
  try {
    const { data, error } = await supabase.functions.invoke('create-saspay-payment', {
      body: {
        orderId,
        amount,
        customerPhone,
        customerName,
        customerEmail,
        returnUrl,
        description
      }
    });
    if (error) {
      return { data: null, error };
    }
    if (data?.error) {
      return { data: null, error: new Error(data.error) };
    }
    return { data, error: null };
  } catch (err) {
    return { data: null, error: err };
  }
}

// Standard Category Slugs for UI filtering
export const defaultCategorySlugs = [
  { slug: 'vestes', name_fr: 'Vestes', name_en: 'Jackets' },
  { slug: 'chemises', name_fr: 'Chemises', name_en: 'Shirts' },
  { slug: 'ensembles', name_fr: 'Ensembles', name_en: 'Co-ords' },
  { slug: 'pantalons', name_fr: 'Pantalons', name_en: 'Trousers' },
  { slug: 'polos', name_fr: 'Polos', name_en: 'Polos' },
  { slug: 'boubous', name_fr: 'Boubous', name_en: 'Boubous' }
];

// Helper: Malian Phone Number Sanitizer Utility
export function formatMalianWhatsAppNumber(phoneStr) {
  if (!phoneStr) return '';
  // Strip all non-numeric characters
  let cleaned = String(phoneStr).replace(/\D/g, '');

  // Handle leading international zeroes (00223 -> 223)
  if (cleaned.startsWith('00223')) cleaned = cleaned.slice(2);

  // If 8-digit local number (e.g. 76101502), prepend 223
  if (cleaned.length === 8) return `223${cleaned}`;

  // If 9-digit with leading zero (e.g. 076101502), strip 0 and prepend 223
  if (cleaned.length === 9 && cleaned.startsWith('0')) return `223${cleaned.slice(1)}`;

  // If already 11 digits starting with 223 (e.g. 22376101502)
  if (cleaned.length === 11 && cleaned.startsWith('223')) return cleaned;

  return cleaned.startsWith('223') ? cleaned : `223${cleaned}`;
}

// Helper: Format XOF Currency
export const formatXOF = (amount) => {
  if (typeof amount !== 'number') amount = Number(amount) || 0;
  return new Intl.NumberFormat('fr-FR').format(amount) + ' XOF';
};

// Helper: Format WhatsApp Link
export const buildWhatsAppLink = (phoneNumber, message) => {
  const formatted = formatMalianWhatsAppNumber(phoneNumber) || '22370000000';
  return `https://wa.me/${formatted}?text=${encodeURIComponent(message)}`;
};

// Storage: Upload Image to Supabase Storage bucket 'product-images'
export async function uploadProductImage(file) {
  if (!supabase || !file) return { url: null, error: 'Supabase storage unavailable' };
  try {
    const fileExt = file.name ? file.name.split('.').pop() : 'jpg';
    const filePath = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;

    const { error: uploadErr } = await supabase.storage
      .from('product-images')
      .upload(filePath, file);

    if (uploadErr) throw uploadErr;

    const { data: urlData } = supabase.storage
      .from('product-images')
      .getPublicUrl(filePath);

    const uploadedImageUrl = urlData.publicUrl;
    return { url: uploadedImageUrl, error: null };
  } catch (err) {
    console.error('Error uploading product image:', err);
    return { url: null, error: err };
  }
}

// Database API Services targeting real Supabase Schema
export async function getCategories() {
  if (!supabase) return { data: defaultCategorySlugs, error: null };
  try {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .order('name');

    if (error) {
      console.error('Supabase Query Error (getCategories):', error);
      return { data: defaultCategorySlugs, error };
    }
    if (!data || data.length === 0) {
      return { data: defaultCategorySlugs, error: null };
    }
    return { data, error: null };
  } catch (err) {
    console.error('Supabase Query Error (getCategories catch):', err);
    return { data: defaultCategorySlugs, error: err };
  }
}

export async function fetchPopularStores(limit = 6) {
  if (!supabase) return { data: [], error: null };
  try {
    let query = supabase
      .from('vendors')
      .select('*')
      .eq('approval_status', 'approved')
      .order('created_at', { ascending: false });

    if (limit) {
      query = query.limit(limit);
    }

    const { data: popularStores, error } = await query;
    if (error) {
      console.error('Supabase Query Error (fetchPopularStores):', error);
      return { data: [], error };
    }
    return { data: popularStores || [], error: null };
  } catch (err) {
    console.error('Supabase Query Error (fetchPopularStores catch):', err);
    return { data: [], error: err };
  }
}

export async function getApprovedVendors() {
  return fetchPopularStores(0);
}

export async function getProducts(options = {}) {
  if (!supabase) {
    const empty = [];
    empty.data = [];
    empty.error = null;
    return empty;
  }

  const { categoryId, categorySlug, vendorId, search, includeUnapproved } = options;

  try {
    // Try the join with explicit FK hint first, then plain table name
    let data = null;
    let error = null;

    // Attempt 1: vendors!vendor_id(...) explicit FK hint
    try {
      let q1 = supabase
        .from('products')
        .select(`
          *,
          vendors!vendor_id (
            id,
            store_name,
            business_name,
            phone,
            whatsapp,
            whatsapp_number,
            address,
            city
          )
        `)
        .order('created_at', { ascending: false });

      if (vendorId) {
        q1 = q1.eq('vendor_id', vendorId);
        if (!includeUnapproved) q1 = q1.eq('is_published', true);
      } else {
        q1 = q1.eq('is_published', true);
      }
      if (categoryId && categoryId !== 'Tout') q1 = q1.eq('category_id', categoryId);

      const res1 = await q1;
      if (!res1.error) {
        data = res1.data;
      } else {
        console.warn('Join attempt 1 (vendors!vendor_id) failed:', res1.error.message);
        error = res1.error;
      }
    } catch (e) {
      console.warn('Join attempt 1 exception:', e);
    }

    // Attempt 2: plain vendors(...) if attempt 1 failed
    if (!data && error) {
      try {
        let q2 = supabase
          .from('products')
          .select(`
            *,
            vendors (
              id,
              store_name,
              business_name,
              phone,
              whatsapp,
              whatsapp_number
            )
          `)
          .order('created_at', { ascending: false });

        if (vendorId) {
          q2 = q2.eq('vendor_id', vendorId);
          if (!includeUnapproved) q2 = q2.eq('is_published', true);
        } else {
          q2 = q2.eq('is_published', true);
        }
        if (categoryId && categoryId !== 'Tout') q2 = q2.eq('category_id', categoryId);

        const res2 = await q2;
        if (!res2.error) {
          data = res2.data;
          error = null;
        } else {
          console.warn('Join attempt 2 (vendors) failed:', res2.error.message);
        }
      } catch (e) {
        console.warn('Join attempt 2 exception:', e);
      }
    }

    // Attempt 3: no join at all (flat query)
    if (!data) {
      let q3 = supabase
        .from('products')
        .select('*')
        .order('created_at', { ascending: false });

      if (vendorId) {
        q3 = q3.eq('vendor_id', vendorId);
        if (!includeUnapproved) q3 = q3.eq('is_published', true);
      } else {
        q3 = q3.eq('is_published', true);
      }
      if (categoryId && categoryId !== 'Tout') q3 = q3.eq('category_id', categoryId);

      const res3 = await q3;
      data = res3.data || [];
    }

    let result = data || [];

    // --- GUARANTEED VENDOR ENRICHMENT ---
    // If any product has vendor_id but vendors is null/empty, batch-fetch and merge
    const productsNeedingVendor = result.filter(p => {
      const v = Array.isArray(p.vendors) ? p.vendors[0] : p.vendors;
      return p.vendor_id && (!v || !v.store_name);
    });

    if (productsNeedingVendor.length > 0) {
      const uniqueVendorIds = [...new Set(productsNeedingVendor.map(p => p.vendor_id))];
      try {
        let { data: vendorRows, error: vEnrichErr } = await supabase
          .from('vendors')
          .select('id, store_name, business_name, phone, whatsapp, whatsapp_number, address, city')
          .in('id', uniqueVendorIds);

        if (vEnrichErr) {
          const fallbackRes = await supabase
            .from('vendors')
            .select('id, store_name, business_name, phone, whatsapp, whatsapp_number, address')
            .in('id', uniqueVendorIds);
          vendorRows = fallbackRes.data;
        }

        if (vendorRows && vendorRows.length > 0) {
          const vendorMap = {};
          vendorRows.forEach(v => { vendorMap[v.id] = v; });

          result = result.map(p => {
            const existing = Array.isArray(p.vendors) ? p.vendors[0] : p.vendors;
            if (p.vendor_id && (!existing || !existing.store_name) && vendorMap[p.vendor_id]) {
              return { ...p, vendors: vendorMap[p.vendor_id] };
            }
            return p;
          });
        }
      } catch (vendorFetchErr) {
        console.warn('Vendor enrichment fetch error:', vendorFetchErr);
      }
    }

    // Normalize: if vendors came back as array, flatten to single object
    result = result.map(p => {
      if (Array.isArray(p.vendors)) {
        return { ...p, vendors: p.vendors[0] || null };
      }
      return p;
    });

    if (search) {
      const q = search.toLowerCase();
      result = result.filter(p =>
        (
          (p.title || '') + ' ' +
          (p.title_fr || '') + ' ' +
          (p.title_en || '') + ' ' +
          (p.description || '') + ' ' +
          (p.description_fr || '') + ' ' +
          (p.description_en || '') + ' ' +
          (p.vendors?.store_name || '') + ' ' +
          (p.vendors?.business_name || '') + ' ' +
          (p.vendors?.city || '') + ' ' +
          (p.vendors?.address || '') + ' ' +
          (p.vendor_name || '') + ' ' +
          (p.shop || '')
        ).toLowerCase().includes(q)
      );
    }

    result.data = result;
    result.error = null;
    return result;
  } catch (err) {
    console.error('Unexpected error in getProducts:', err);
    const empty = [];
    empty.data = [];
    empty.error = err;
    return empty;
  }
}

// Global in-memory & Realtime subscriber system for instant order updates
const orderSubscribers = new Set();
let realtimeOrdersChannel = null;

export const subscribeToOrders = (callback) => {
  orderSubscribers.add(callback);
  if (supabase && !realtimeOrdersChannel) {
    try {
      realtimeOrdersChannel = supabase
        .channel('public:orders')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'orders' },
          (payload) => {
            orderSubscribers.forEach((cb) => {
              try {
                cb(payload.new || payload);
              } catch (e) {
                console.warn('Realtime callback error:', e);
              }
            });
          }
        )
        .subscribe();
    } catch (e) {
      console.warn('Realtime orders subscription error:', e);
    }
  }
  return () => {
    orderSubscribers.delete(callback);
  };
};

export const notifyOrderSubscribers = (orderData, eventType = 'INSERT') => {
  orderSubscribers.forEach((cb) => {
    try {
      cb({ ...orderData, eventType });
    } catch (e) {
      console.warn('Subscriber notification error:', e);
    }
  });
};

// Global in-memory & Realtime subscriber system for instant vendor approvals
const vendorSubscribers = new Set();
let realtimeVendorsChannel = null;

export const subscribeToVendors = (callback) => {
  vendorSubscribers.add(callback);
  if (supabase && !realtimeVendorsChannel) {
    try {
      realtimeVendorsChannel = supabase
        .channel('public:vendors')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'vendors' },
          (payload) => {
            vendorSubscribers.forEach((cb) => {
              try {
                cb(payload.new || payload);
              } catch (e) {
                console.warn('Realtime vendor callback error:', e);
              }
            });
          }
        )
        .subscribe();
    } catch (e) {
      console.warn('Realtime vendors subscription error:', e);
    }
  }
  return () => {
    vendorSubscribers.delete(callback);
  };
};

export const notifyVendorSubscribers = (vendorData, eventType = 'UPDATE') => {
  vendorSubscribers.forEach((cb) => {
    try {
      cb({ ...vendorData, eventType });
    } catch (e) {
      console.warn('Vendor subscriber notification error:', e);
    }
  });
};

// Global in-memory & Realtime subscriber system for instant product updates
const productSubscribers = new Set();
let realtimeProductsChannel = null;

export const subscribeToProducts = (callback) => {
  productSubscribers.add(callback);
  if (supabase && !realtimeProductsChannel) {
    try {
      realtimeProductsChannel = supabase
        .channel('public:products')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'products' },
          (payload) => {
            productSubscribers.forEach((cb) => {
              try {
                cb(payload.new || payload);
              } catch (e) {
                console.warn('Realtime product callback error:', e);
              }
            });
          }
        )
        .subscribe();
    } catch (e) {
      console.warn('Realtime products subscription error:', e);
    }
  }
  return () => {
    productSubscribers.delete(callback);
  };
};

export const notifyProductSubscribers = (productData, eventType = 'INSERT') => {
  productSubscribers.forEach((cb) => {
    try {
      cb({ ...productData, eventType });
    } catch (e) {
      console.warn('Product subscriber notification error:', e);
    }
  });
};

export async function createOrder({ product, size, buyer, phone, address, note, userId }) {
  const priceXof = Number(product.price_xof || product.price || 0);
  const vendorId = product.vendor_id || product.vendor?.id || product.vendors?.id || null;
  const formattedBuyerPhone = formatMalianWhatsAppNumber(phone) || phone;
  const storeName = product.vendors?.store_name || product.vendors?.business_name || product.vendor?.store_name || product.vendor?.business_name || product.shop || "l'atelier";
  const rawVendorPhone = product.vendors?.phone || product.vendors?.whatsapp_number || product.vendors?.whatsapp || product.vendor?.phone || product.vendor?.whatsapp || product.vendor?.whatsapp_number || "70000000";
  const formattedVendorPhone = formatMalianWhatsAppNumber(rawVendorPhone) || "22370000000";

  const localOrder = {
    id: `ord-${Date.now()}`,
    vendor_id: vendorId,
    vendor_name: storeName,
    vendor: product.vendor || product.vendors || { store_name: storeName, phone: formattedVendorPhone, whatsapp: formattedVendorPhone },
    buyer_id: userId || null,
    buyer_name: buyer,
    buyer_phone: formattedBuyerPhone,
    shipping_address: address,
    delivery_address: address,
    notes: note || '',
    note: note || '',
    total_xof: priceXof,
    status: 'pending',
    created_at: new Date().toISOString(),
    items: [{
      product_id: product.id,
      product_title_snapshot: product.title || product.title_fr || product.title_en || product.name || 'Article DripX+',
      unit_price_xof: priceXof,
      size: size || 'Unique',
      quantity: 1
    }]
  };

  notifyOrderSubscribers(localOrder, 'INSERT');

  if (!supabase) {
    return { data: localOrder, error: null };
  }

  try {
    // 1. Ensure profile exists in public.profiles before referencing buyer_id
    if (userId) {
      try {
        const { data: profileCheck, error: pCheckErr } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', userId)
          .maybeSingle();

        if (!profileCheck && !pCheckErr) {
          await supabase.from('profiles').insert([{
            id: userId,
            full_name: buyer || 'Utilisateur',
            phone: formattedBuyerPhone || '',
            role: 'buyer'
          }]);
        }
      } catch (e) {
        console.warn('Profile sync in createOrder notice:', e);
      }
    }

    // 2. Insert into public.orders containing buyer_id, vendor_id, buyer_name, buyer_phone, shipping_address, notes, total_xof, status
    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .insert([{
        buyer_id: userId || null,
        vendor_id: vendorId,
        buyer_name: buyer,
        buyer_phone: formattedBuyerPhone,
        shipping_address: address,
        notes: note || '',
        total_xof: priceXof,
        status: 'pending'
      }])
      .select()
      .single();

    if (orderErr) {
      console.error('Supabase Query Error (createOrder insert orders):', orderErr);
      return { data: localOrder, error: orderErr };
    }

    if (order?.id) {
      // 3. Insert line items into public.order_items
      const { error: itemError } = await supabase.from('order_items').insert([{
        order_id: order.id,
        product_id: product.id,
        product_title_snapshot: product.title || product.title_fr || product.title_en || product.name || 'Article DripX+',
        unit_price_xof: priceXof,
        size: size || 'Unique'
      }]);

      if (itemError) {
        console.error('Supabase Query Error (createOrder insert order_items):', itemError);
      }
    }

    const merged = { ...localOrder, ...order };
    notifyOrderSubscribers(merged, 'INSERT');
    return { data: merged, error: null };
  } catch (err) {
    console.error('Supabase Query Error (createOrder catch):', err);
    return { data: localOrder, error: err };
  }
}

export async function getVendorByOwner(ownerId) {
  if (!supabase || !ownerId) return { data: null, error: null };
  try {
    let { data, error } = await supabase
      .from('vendors')
      .select('id, owner_id, store_name, business_name, phone, whatsapp, address, city, approval_status, slug, created_at')
      .eq('owner_id', ownerId)
      .maybeSingle();

    if (error) {
      const fallback = await supabase
        .from('vendors')
        .select('id, owner_id, store_name, business_name, phone, whatsapp, address, approval_status, slug, created_at')
        .eq('owner_id', ownerId)
        .maybeSingle();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      console.error('Supabase Query Error (getVendorByOwner):', error);
    }
    return { data, error };
  } catch (err) {
    console.error('Supabase Query Error (getVendorByOwner catch):', err);
    return { data: null, error: err };
  }
}

export async function getVendorOrders(vendorId) {
  if (!supabase || !vendorId) {
    return { data: [], error: null };
  }
  try {
    let { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        vendors ( id, store_name, business_name, phone, whatsapp, address, city ),
        buyer:profiles!buyer_id ( full_name, phone ),
        items:order_items ( id, product_title_snapshot, unit_price_xof, size, quantity )
      `)
      .eq('vendor_id', vendorId)
      .order('created_at', { ascending: false });

    if (error) {
      const fallback = await supabase
        .from('orders')
        .select(`
          *,
          vendors ( id, store_name, business_name, phone, whatsapp ),
          buyer:profiles!buyer_id ( full_name, phone ),
          items:order_items ( id, product_title_snapshot, unit_price_xof, size, quantity )
        `)
        .eq('vendor_id', vendorId)
        .order('created_at', { ascending: false });
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      console.error('Supabase Query Error (getVendorOrders):', error);
      return { data: [], error };
    }
    return { data: data || [], error: null };
  } catch (err) {
    console.error('Supabase Query Error (getVendorOrders catch):', err);
    return { data: [], error: err };
  }
}

export async function getUserOrders(userId) {
  if (!supabase || !userId) return { data: [], error: null };
  try {
    let { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        vendors ( id, store_name, business_name, phone, whatsapp, address, city ),
        items:order_items ( id, product_title_snapshot, unit_price_xof, size, quantity )
      `)
      .eq('buyer_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      const fallback = await supabase
        .from('orders')
        .select(`
          *,
          vendors ( id, store_name, business_name, phone, whatsapp ),
          items:order_items ( id, product_title_snapshot, unit_price_xof, size, quantity )
        `)
        .eq('buyer_id', userId)
        .order('created_at', { ascending: false });
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      console.error('Supabase Query Error (getUserOrders):', error);
      return { data: [], error };
    }
    return { data: data || [], error: null };
  } catch (e) {
    console.error('Supabase Query Error (getUserOrders catch):', e);
    return { data: [], error: e };
  }
}

export async function getPendingVendors() {
  if (!supabase) {
    return { data: [], error: null };
  }

  try {
    const { data, error } = await supabase
      .from('vendors')
      .select(`
        id,
        business_name,
        store_name,
        phone,
        whatsapp,
        approval_status,
        created_at,
        owner_id,
        profiles:owner_id ( full_name, preferred_locale )
      `)
      .eq('approval_status', 'pending')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase Query Error (getPendingVendors):', error);
      return { data: [], error };
    }
    return { data: data || [], error: null };
  } catch (e) {
    console.error('Supabase Query Error (getPendingVendors catch):', e);
    return { data: [], error: e };
  }
}