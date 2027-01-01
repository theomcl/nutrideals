"""
Database Module for NutriDeals
SQLAlchemy ORM models, database connection pool, and robust upsert functions for Supabase.
"""

import uuid
from collections import Counter
from datetime import date, datetime, timedelta
from typing import List
from sqlalchemy import (
    create_engine,
    Column,
    String,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    UniqueConstraint,
    JSON,
    text
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import declarative_base, sessionmaker, relationship, Session

try:
    from scrapers.base_scraper import ScrapedProduct, ProductVariant as PydanticVariant
    from core.config import DATABASE_URL
except ImportError:
    from backend.scrapers.base_scraper import ScrapedProduct, ProductVariant as PydanticVariant
    from backend.core.config import DATABASE_URL

# SQLAlchemy Engine & Session Factory
engine = create_engine(
    DATABASE_URL,
    pool_size=10,
    max_overflow=20,
    pool_pre_ping=True,
    pool_recycle=300
)

# How long a brand that stops answering keeps its last known products
STALE_AFTER = timedelta(days=7)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class ProductDB(Base):
    """
    SQLAlchemy Model for products table.
    """
    __tablename__ = "products"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    brand = Column(String(100), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    url = Column(String, nullable=False, unique=True, index=True)
    image_url = Column(String, nullable=True)
    category = Column(String(50), default="whey", index=True)
    min_price = Column(Numeric(10, 2), default=0.00)
    min_price_per_kg = Column(Numeric(10, 2), nullable=True, index=True)
    quality = Column(JSON(none_as_null=True).with_variant(JSONB(none_as_null=True), "postgresql"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)

    variants = relationship("ProductVariantDB", back_populates="product", cascade="all, delete-orphan")


class ProductVariantDB(Base):
    """
    SQLAlchemy Model for product_variants table.
    """
    __tablename__ = "product_variants"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    product_id = Column(UUID(as_uuid=True), ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    variant_external_id = Column(String(100), nullable=True)
    title = Column(String(255), nullable=False)
    flavor = Column(String(100), nullable=True)
    price = Column(Numeric(10, 2), nullable=False)
    compare_at_price = Column(Numeric(10, 2), nullable=True)
    weight_kg = Column(Numeric(10, 3), nullable=True)
    price_per_kg = Column(Numeric(10, 2), nullable=True, index=True)
    sku = Column(String(100), nullable=True)
    available = Column(Boolean, default=True)
    url = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)

    product = relationship("ProductDB", back_populates="variants")

    __table_args__ = (
        UniqueConstraint("product_id", "title", name="uq_product_variant"),
    )


class PriceHistoryDB(Base):
    """
    Price, crossed-out price and stock per variant and per day. Keyed by the variant URL, without foreign key,
    so the history survives when a product leaves the catalogue and comes back.
    """
    __tablename__ = "price_history"

    variant_url = Column(String, primary_key=True)
    day = Column(Date, primary_key=True)
    price = Column(Numeric(10, 2), nullable=False)
    compare_at_price = Column(Numeric(10, 2), nullable=True)
    available = Column(Boolean, nullable=True)  # NULL: day recorded before this column existed


def init_db():
    """
    Initializes database tables in Supabase PostgreSQL if they do not exist.
    """
    print("[Database] Initializing Supabase schema tables...")
    Base.metadata.create_all(bind=engine)
    # Ensure compare_at_price & quality columns exist
    with engine.connect() as conn:
        conn.execute(text("ALTER TABLE product_variants ADD COLUMN IF NOT EXISTS compare_at_price NUMERIC(10, 2);"))
        conn.execute(text("ALTER TABLE products ADD COLUMN IF NOT EXISTS quality JSONB;"))
        conn.execute(text("ALTER TABLE price_history ADD COLUMN IF NOT EXISTS compare_at_price NUMERIC(10, 2);"))
        conn.execute(text("ALTER TABLE price_history ADD COLUMN IF NOT EXISTS available BOOLEAN;"))
        # Supabase exposes every public table without RLS to the anonymous key
        conn.execute(text("ALTER TABLE price_history ENABLE ROW LEVEL SECURITY;"))
        conn.commit()
    print("[Database] Schema tables initialized successfully.")


def save_scraped_products(session: Session, scraped_products: List[ScrapedProduct], brands: List[str]) -> List[str]:
    """
    Brings the catalogue in line with the scrape, in a single transaction: if anything
    fails, the previous catalogue stays as it was.
    A brand that lost more than half of its products is treated as a failed scrape: its
    missing products are kept until STALE_AFTER. Returns one alert per such brand.
    """
    alerts = []

    try:
        before = Counter(brand for (brand,) in session.query(ProductDB.brand))

        for sp in scraped_products:
            # Check if product exists by URL
            existing_prod = session.query(ProductDB).filter(ProductDB.url == sp.url).first()

            if existing_prod:
                # Update existing product metadata
                existing_prod.brand = sp.brand
                existing_prod.title = sp.title
                existing_prod.image_url = sp.image_url
                existing_prod.category = sp.category
                existing_prod.min_price = sp.min_price
                existing_prod.min_price_per_kg = sp.min_price_per_kg
                # A label we failed to read today keeps its last score, whose date is displayed
                if sp.quality:
                    existing_prod.quality = sp.quality
                existing_prod.updated_at = datetime.utcnow()
                prod_obj = existing_prod
            else:
                # Create new product
                prod_obj = ProductDB(
                    brand=sp.brand,
                    title=sp.title,
                    url=sp.url,
                    image_url=sp.image_url,
                    category=sp.category,
                    min_price=sp.min_price,
                    min_price_per_kg=sp.min_price_per_kg,
                    quality=sp.quality,
                )
                session.add(prod_obj)
                session.flush()  # Generate prod_obj.id

            # Sync Variants
            existing_variants = {v.title: v for v in prod_obj.variants}

            for v in sp.variants:
                if v.title in existing_variants:
                    # Update variant
                    var_obj = existing_variants[v.title]
                    var_obj.variant_external_id = v.id
                    var_obj.flavor = v.flavor
                    var_obj.price = v.price
                    var_obj.compare_at_price = v.compare_at_price
                    var_obj.weight_kg = v.weight_kg
                    var_obj.price_per_kg = v.price_per_kg
                    var_obj.sku = v.sku
                    var_obj.available = v.available
                    var_obj.url = v.url
                    var_obj.updated_at = datetime.utcnow()
                else:
                    # Insert new variant
                    var_obj = ProductVariantDB(
                        product_id=prod_obj.id,
                        variant_external_id=v.id,
                        title=v.title,
                        flavor=v.flavor,
                        price=v.price,
                        compare_at_price=v.compare_at_price,
                        weight_kg=v.weight_kg,
                        price_per_kg=v.price_per_kg,
                        sku=v.sku,
                        available=v.available,
                        url=v.url,
                    )
                    session.add(var_obj)

            for title in existing_variants.keys() - {v.title for v in sp.variants}:
                session.delete(existing_variants[title])

        # Remove what the shops no longer sell
        found = Counter(sp.brand for sp in scraped_products)
        seen_urls = [sp.url for sp in scraped_products]
        for brand in brands:
            gone = session.query(ProductDB).filter(ProductDB.brand == brand, ProductDB.url.notin_(seen_urls))
            if found[brand] < before[brand] / 2:
                alerts.append(f"{brand} : {found[brand]} produit(s) trouvé(s), {before[brand]} en base")
                gone = gone.filter(ProductDB.updated_at < datetime.utcnow() - STALE_AFTER)
            for product in gone:
                session.delete(product)

        # A second run on the same day replaces the prices of the first one
        prices = {v.url: v for sp in scraped_products for v in sp.variants if v.url and v.price > 0}
        today = date.today()
        session.query(PriceHistoryDB).filter(
            PriceHistoryDB.day == today, PriceHistoryDB.variant_url.in_(prices)
        ).delete(synchronize_session=False)
        session.add_all(
            PriceHistoryDB(
                variant_url=url, day=today, price=v.price, compare_at_price=v.compare_at_price, available=v.available
            )
            for url, v in prices.items()
        )

        session.commit()
        print(f"[Database] Saved {len(scraped_products)} products and {len(prices)} prices of the day.")
        return alerts

    except Exception as e:
        session.rollback()
        print(f"[Database] Error persisting products: {e}")
        raise e
