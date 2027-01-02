import { NextRequest, NextResponse } from 'next/server';
import { queryRows } from '../../../lib/db';

/** Daily prices of one variant over the last year, oldest first. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get('url');
  if (!url) {
    return NextResponse.json({ success: false, error: 'url is missing' }, { status: 400 });
  }

  try {
    const data = await queryRows(
      `SELECT to_char(day, 'YYYY-MM-DD') AS day, price::float AS price
       FROM price_history
       WHERE variant_url = $1 AND day > CURRENT_DATE - 365
       ORDER BY price_history.day`,
      [url]
    );
    return NextResponse.json(
      { success: true, data },
      { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } }
    );
  } catch (error) {
    // The details stay in the server log: they can name the database host and user
    console.error('[API History Error]:', error);
    return NextResponse.json({ success: false, error: 'Historique indisponible' }, { status: 500 });
  }
}
