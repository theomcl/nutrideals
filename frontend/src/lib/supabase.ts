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
  read_on: string;
  points: Record<'protein' | 'composition' | 'transparency', [number, number] | null>;
  /** value is the label's rate without the added aminos and creatine; min and max are the flavours' labels. */
  protein: { value: number; label: number; min: number; max: number };
  sugars: number | null;
  added: string[] | null;
  sweeteners: string[] | null;
  transparency: Record<'ingredients' | 'whey_type' | 'aminogram' | 'milk_origin' | 'lab_tests', boolean>;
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

/** One row of price_history: a day without a successful read has no row. */
export interface PricePoint {
  /** YYYY-MM-DD */
  day: string;
  price: number;
}
