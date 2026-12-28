import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://bcgpssoeyjykrxrvgyjt.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.placeholder';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface ProductVariant {
  id: string;
  product_id: string;
  variant_external_id?: string;
  title: string;
  flavor?: string;
  price: number;
  compare_at_price?: number;
  weight_kg?: number;
  price_per_kg?: number;
  sku?: string;
  available: boolean;
  url?: string;
}

/** Written by backend/core/quality_scorer.py. null means "could not be read", never "no". */
export interface Quality {
  score: number;
  source: 'shop' | 'openfoodfacts';
  read_on: string;
  points: Record<'protein' | 'composition' | 'transparency', [number, number] | null>;
  /** value is the label's rate without the added aminos and creatine; min and max are the flavours' labels. */
  protein: { value: number; label: number; min: number; max: number };
  sugars: number | null;
  added: string[] | null;
  sweeteners: string[] | null;
  transparency: Record<'ingredients' | 'whey_type' | 'aminogram' | 'milk_origin' | 'lab_tests', boolean> | null;
  facts_read: number;
}

export interface Product {
  id: string;
  brand: string;
  title: string;
  url: string;
  image_url?: string;
  category: string;
  min_price: number;
  min_price_per_kg?: number;
  quality?: Quality | null;
  created_at?: string;
  updated_at?: string;
  product_variants?: ProductVariant[];
}
