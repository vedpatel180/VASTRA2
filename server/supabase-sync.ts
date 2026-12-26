import type { Coupon, Order, Product, Review, SupportRequest } from '../src/types.ts';
import { getSupabaseAdmin } from './supabase.ts';

export function describeSupabaseError(err: unknown): { code: string; message: string } {
  if (err && typeof err === 'object') {
    const e = err as { code?: unknown; message?: unknown; details?: unknown };
    const code = typeof e.code === 'string' && e.code ? e.code : 'SUPABASE_ERR';
    const message =
      typeof e.message === 'string' && e.message
        ? e.message
        : typeof e.details === 'string' && e.details
          ? e.details
          : 'Unexpected Supabase response';
    return { code, message };
  }
  return {
    code: 'SUPABASE_ERR',
    message: err instanceof Error ? err.message : String(err),
  };
}

function productToRow(p: Product) {
  return {
    id: p.id,
    slug: p.slug,
    sku: p.sku,
    name: p.name,
    gender: p.gender,
    category: p.category,
    collection: p.collection,
    price_cents: p.priceCents,
    compare_at_cents: p.compareAtCents ?? null,
    currency: 'USD',
    description: p.description,
    fabric: p.fabric,
    care: p.care,
    origin: p.origin,
    fit_note: p.fitNote,
    images: p.images,
    object_position: p.objectPosition ?? '50% 18%',
    tags: p.tags,
    is_new: Boolean(p.isNew),
    is_trending: Boolean(p.isTrending),
    is_featured: Boolean(p.isFeatured),
    is_sale: Boolean(p.isSale),
    active: p.active,
  };
}

/**
 * Best-effort synchronization helpers writing to the live Supabase PostgreSQL database
 * whenever SUPABASE_SERVICE_ROLE_KEY is configured in environment secrets.
 * Errors are logged as non-fatal server warnings so local store persistence remains authoritative.
 */
export async function syncCatalogToSupabase(
  products: Product[],
  coupons: Coupon[],
  reviews: Review[],
): Promise<{ synced: boolean; products: number; coupons: number; reviews: number; error?: string }> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    return { synced: false, products: 0, coupons: 0, reviews: 0, error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.' };
  }

  try {
    if (products.length > 0) {
      const productRows = products.map(productToRow);
      const { error: prodErr } = await sb.from('products').upsert(productRows, { onConflict: 'id' });
      if (prodErr) throw prodErr;

      const variantRows = products.flatMap((p) =>
        p.variants.map((v) => ({
          id: v.id,
          product_id: p.id,
          color_name: v.colorName,
          color_hex: v.colorHex,
          size: v.size,
          stock: v.stock,
          low_stock_threshold: v.lowStockThreshold,
        })),
      );
      if (variantRows.length > 0) {
        const { error: varErr } = await sb.from('product_variants').upsert(variantRows, { onConflict: 'id' });
        if (varErr) throw varErr;
      }
    }

    if (coupons.length > 0) {
      const couponRows = coupons.map((c) => ({
        code: c.code,
        description: c.description,
        discount_type: c.discountType,
        discount_value: c.discountValue,
        min_order_cents: c.minOrderCents,
        max_discount_cents: c.maxDiscountCents ?? null,
        active: c.active,
        usage_count: c.usageCount,
      }));
      const { error: coupErr } = await sb.from('coupons').upsert(couponRows, { onConflict: 'code' });
      if (coupErr) throw coupErr;
    }

    if (reviews.length > 0) {
      const reviewRows = reviews.map((r) => ({
        product_id: r.productId,
        author_name: r.authorName,
        rating: r.rating,
        title: r.title,
        body: r.body,
        status: r.status,
        verified_purchase: r.verifiedPurchase,
      }));
      const { error: revErr } = await sb.from('reviews').insert(reviewRows);
      if (revErr && revErr.code !== '23505') {
        console.warn(`[vastra:supabase] Review seed skipped (${revErr.code}): ${revErr.message}`);
      }
    }

    return { synced: true, products: products.length, coupons: coupons.length, reviews: reviews.length };
  } catch (err) {
    const info = describeSupabaseError(err);
    console.warn(`[vastra:supabase] Catalog sync skipped (${info.code}): ${info.message}`);
    return {
      synced: false,
      products: 0,
      coupons: 0,
      reviews: 0,
      error: 'Unable to sync catalog. Ensure supabase/migrations/0001_vastra_schema.sql has been executed in Supabase.',
    };
  }
}

export async function syncOrderToSupabase(order: Order, catalogProducts: Product[] = []): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  try {
    // Ensure referenced products exist in Supabase before inserting order_items (avoids FK 23503 error)
    const referencedIds = Array.from(new Set(order.items.map((i) => i.productId)));
    const referencedProducts = referencedIds
      .map((id) => catalogProducts.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p));

    if (referencedProducts.length > 0) {
      const { error: prodErr } = await sb
        .from('products')
        .upsert(referencedProducts.map(productToRow), { onConflict: 'id' });
      if (prodErr) throw prodErr;
    }

    // Reuse existing order ID if order_number already synced earlier (avoids unique order_number 23505 collision)
    let targetOrderId = order.id;
    const { data: existingOrder, error: lookupErr } = await sb
      .from('orders')
      .select('id')
      .eq('order_number', order.orderNumber)
      .maybeSingle();
    if (lookupErr) throw lookupErr;
    if (existingOrder?.id) {
      targetOrderId = existingOrder.id;
    }

    const { error: orderErr } = await sb.from('orders').upsert(
      {
        id: targetOrderId,
        order_number: order.orderNumber,
        idempotency_key: order.idempotencyKey ?? null,
        customer_email: order.customerEmail,
        shipping_address: order.shippingAddress,
        subtotal_cents: order.subtotalCents,
        discount_cents: order.discountCents,
        shipping_cents: order.shippingCents,
        tax_cents: order.taxCents,
        total_cents: order.totalCents,
        coupon_code: order.couponCode ?? null,
        payment_method: order.paymentMethod,
        payment_status: order.paymentStatus,
        order_status: order.orderStatus,
        tracking_number: order.trackingNumber ?? null,
        notes: order.notes ?? '',
      },
      { onConflict: 'id' },
    );
    if (orderErr) throw orderErr;

    const itemRows = order.items.map((item) => ({
      order_id: targetOrderId,
      product_id: item.productId,
      variant_id: item.variantId,
      product_name: item.productName,
      color_name: item.colorName,
      size: item.size,
      image: item.image,
      unit_price_cents: item.unitPriceCents,
      quantity: item.quantity,
    }));
    if (itemRows.length > 0) {
      const { error: delErr } = await sb.from('order_items').delete().eq('order_id', targetOrderId);
      if (delErr) throw delErr;
      const { error: itemsErr } = await sb.from('order_items').insert(itemRows);
      if (itemsErr) throw itemsErr;
    }
  } catch (err) {
    const info = describeSupabaseError(err);
    console.warn(`[vastra:supabase] Order sync skipped (${info.code}): ${info.message}`);
  }
}

export async function syncNewsletterToSupabase(email: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  try {
    const { error } = await sb.from('newsletter_subscribers').upsert({ email }, { onConflict: 'email' });
    if (error) throw error;
  } catch (err) {
    const info = describeSupabaseError(err);
    console.warn(`[vastra:supabase] Newsletter sync skipped (${info.code}): ${info.message}`);
  }
}

export async function syncSupportToSupabase(ticket: SupportRequest): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  try {
    const { error } = await sb.from('support_requests').insert({
      name: ticket.name,
      email: ticket.email,
      subject: ticket.subject,
      message: ticket.message,
      status: ticket.status,
    });
    if (error) throw error;
  } catch (err) {
    const info = describeSupabaseError(err);
    console.warn(`[vastra:supabase] Support sync skipped (${info.code}): ${info.message}`);
  }
}

export async function syncReviewToSupabase(review: Review): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  try {
    const { error } = await sb.from('reviews').insert({
      product_id: review.productId,
      author_name: review.authorName,
      rating: review.rating,
      title: review.title,
      body: review.body,
      status: review.status,
      verified_purchase: review.verifiedPurchase,
    });
    if (error) throw error;
  } catch (err) {
    const info = describeSupabaseError(err);
    console.warn(`[vastra:supabase] Review sync skipped (${info.code}): ${info.message}`);
  }
}

export async function syncBackInStockToSupabase(productId: string, variantId: string, email: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  try {
    const { error } = await sb.from('back_in_stock').upsert(
      { product_id: productId, variant_id: variantId, email },
      { onConflict: 'variant_id,email' },
    );
    if (error) throw error;
  } catch (err) {
    const info = describeSupabaseError(err);
    console.warn(`[vastra:supabase] Back-in-stock sync skipped (${info.code}): ${info.message}`);
  }
}
